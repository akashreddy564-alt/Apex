"""Tests for places.py. The Wikidata tests run against a real local HTTP server."""

import json
import os
import sys
import tempfile
import threading
import unittest
import urllib.parse
from http.server import BaseHTTPRequestHandler, HTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import places  # noqa: E402
from places import clean, feature, kind  # noqa: E402


class Gnis(unittest.TestCase):
    def test_gnis_row_becomes_a_feature(self):
        row = {"feature_id": "1", "feature_name": "Minnehaha Falls", "feature_class": "Falls",
               "state_name": "Georgia", "prim_lat_dec": "34.75", "prim_long_dec": "-83.48"}
        self.assertEqual(feature(row), {"id": "gnis/1", "name": "Minnehaha Falls", "kind": "waterfall",
                                        "state": "GA", "lon": -83.48, "lat": 34.75})

    def test_gnis_skips_unplaced_and_other_classes(self):
        base = {"feature_id": "1", "feature_name": "X", "state_name": "Georgia"}
        self.assertIsNone(feature({**base, "feature_class": "Falls", "prim_lat_dec": "0", "prim_long_dec": "0"}))
        self.assertIsNone(feature({**base, "feature_class": "Church", "prim_lat_dec": "34", "prim_long_dec": "-83"}))

    def test_gnis_keeps_states_and_dc_only(self):
        base = {"feature_id": "1", "feature_name": "X", "feature_class": "Summit",
                "prim_lat_dec": "38.9", "prim_long_dec": "-77"}
        self.assertEqual(feature({**base, "state_name": "District of Columbia"})["state"], "DC")
        self.assertIsNone(feature({**base, "state_name": "Puerto Rico"}))


class Naming(unittest.TestCase):
    def test_kind_prefers_the_specific_type_and_drops_attractions(self):
        self.assertEqual(kind({"park", "waterfall"}), "waterfall")
        self.assertIsNone(kind({"park", "zoo"}))

    def test_kind_maps_mountain_to_peak_and_orders_the_rest(self):
        self.assertEqual(kind({"mountain", "park"}), "peak")
        self.assertEqual(kind({"protected_area"}), "park")
        self.assertEqual(kind({"lake", "trail"}), "trail")
        self.assertIsNone(kind(set()))

    def test_title_loses_its_bracket(self):
        self.assertEqual(clean("Twin Falls (Washington)"), "Twin Falls")
        self.assertEqual(clean("Grant Park, Atlanta"), "Grant Park")


def binding(qid, title, lon, lat, sl, t):
    q = lambda v: {"value": v}  # noqa: E731
    return {"item": q("http://www.wikidata.org/entity/" + qid), "title": q(title),
            "coord": q("Point(%s %s)" % (lon, lat)), "sl": q(str(sl)),
            "t": q("http://www.wikidata.org/entity/" + t)}


def ok(*bindings):
    return (200, {}, json.dumps({"results": {"bindings": list(bindings)}}))


class Server:
    """Serves scripted responses, one per request, and records each query."""

    def __init__(self, script):
        self.script, self.queries = list(script), []
        outer = self

        class H(BaseHTTPRequestHandler):
            def do_POST(self):
                n = int(self.headers.get("Content-Length", 0))
                outer.queries.append(self.rfile.read(n).decode())
                status, headers, body = outer.script.pop(0)
                data = body.encode()
                self.send_response(status)
                for k, v in headers.items():
                    self.send_header(k, v)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def log_message(self, *a):
                pass

        self.httpd = HTTPServer(("127.0.0.1", 0), H)
        self.url = "http://127.0.0.1:%d/sparql" % self.httpd.server_port
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()


class Notable(unittest.TestCase):
    def setUp(self):
        self.cache = tempfile.mkdtemp()
        places.PAUSE = 0
        places.MAX_RETRY_AFTER = 0
        self.servers = []

    def tearDown(self):
        for s in self.servers:
            s.close()

    def serve(self, script):
        s = Server(script)
        self.servers.append(s)
        places.ENDPOINT = s.url
        return s

    def test_one_item_with_two_coordinates_and_types_appears_once_and_exclusions_win(self):
        self.serve([ok(
            binding("Q1", "Twin Falls (Washington)", -121.7, 47.4, 12, "Q34038"),
            binding("Q1", "Twin Falls (Washington)", -121.7, 47.4, 12, "Q22698"),
            binding("Q1", "Twin Falls (Washington)", -121.8, 47.5, 12, "Q34038"),
            binding("Q2", "Fun Zoo", -121.0, 47.0, 30, "Q22698"),
            binding("Q2", "Fun Zoo", -121.0, 47.0, 30, "Q43501"),
        )])
        places.fetch_tile((-122, 47, 2), self.cache)
        items = places.collect([(-122, 47, 2)], self.cache)
        self.assertEqual(items, [{"qid": "Q1", "name": "Twin Falls", "kind": "waterfall",
                                  "lon": -121.7, "lat": 47.4, "languages": 12}])

    def test_a_timed_out_tile_is_split_in_four_and_resumes_from_cache(self):
        timeout = (500, {}, "java.util.concurrent.TimeoutException")
        s = self.serve([timeout, ok(binding("Q1", "A Lake", -121.5, 47.5, 3, "Q23397")),
                        ok(), ok(), ok()])
        places.fetch_tile((-122, 47, 2), self.cache)
        self.assertEqual(len(s.queries), 5)
        self.assertEqual([i["qid"] for i in places.collect([(-122, 47, 2)], self.cache)], ["Q1"])
        places.fetch_tile((-122, 47, 2), self.cache)  # nothing left to fetch
        self.assertEqual(len(s.queries), 5)

    def test_an_error_body_or_truncated_json_is_never_cached(self):
        s = self.serve([(500, {}, "boom"), (200, {}, '{"results": {"bindings": [{"it'),
                        (500, {}, "boom")])
        with self.assertRaises(SystemExit):
            places.fetch_tile((-122, 47, 2), self.cache)
        self.assertEqual(os.listdir(self.cache), [])
        self.assertEqual(len(s.queries), 3)

    def test_three_429s_in_a_row_stop_with_a_resume_hint(self):
        limited = (429, {"Retry-After": "0"}, "slow down")
        self.serve([limited, limited, limited])
        with self.assertRaises(SystemExit) as cm:
            places.fetch_tile((-122, 47, 2), self.cache)
        self.assertIn("resume", str(cm.exception.code).lower())
        self.assertEqual(os.listdir(self.cache), [])

    def test_a_429_then_success_is_fine(self):
        self.serve([(429, {"Retry-After": "0"}, ""), ok(binding("Q1", "A Lake", -121.5, 47.5, 3, "Q23397"))])
        places.fetch_tile((-122, 47, 2), self.cache)
        self.assertEqual(len(places.collect([(-122, 47, 2)], self.cache)), 1)

    def test_the_query_names_the_box_and_every_type(self):
        s = self.serve([ok()])
        places.fetch_tile((-122, 47, 2), self.cache)
        q = urllib.parse.unquote(s.queries[0])
        self.assertIn("Point(-122 47)", q)
        self.assertIn("Point(-120 49)", q)
        for qid in places.TYPES:
            self.assertIn(qid, q)


class Tiles(unittest.TestCase):
    def test_tiles_cover_denver_athens_anchorage_hawaii_and_skip_open_ocean(self):
        tiles = places.tiles()
        def covered(lon, lat):
            return any(w <= lon < w + z and s <= lat < s + z for w, s, z in tiles)
        for lon, lat in [(-104.99, 39.74), (-83.38, 33.96), (-149.9, 61.2), (-155.5, 19.6), (-84.0, 34.5)]:
            self.assertTrue(covered(lon, lat), (lon, lat))
        self.assertFalse(covered(-140, 30))
        self.assertEqual(len(tiles), len(set(tiles)))


if __name__ == "__main__":
    unittest.main()
