"""Tests for places.py. The Wikidata tests run against a real local HTTP server."""

import json
import os
import sys
import tempfile
import threading
import re
import time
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

    def test_gnis_wraps_longitudes_past_the_date_line_and_skips_nonsense(self):
        base = {"feature_id": "7", "feature_name": "Kidney Hill", "feature_class": "Summit",
                "state_name": "Alaska"}
        self.assertEqual(feature({**base, "prim_lat_dec": "51.94777", "prim_long_dec": "-182.63438"})["lon"], 177.36562)
        self.assertEqual(feature({**base, "prim_lat_dec": "51.9", "prim_long_dec": "183"})["lon"], -177.0)
        self.assertIsNone(feature({**base, "prim_lat_dec": "51.9", "prim_long_dec": "-600"}))
        self.assertIsNone(feature({**base, "prim_lat_dec": "95", "prim_long_dec": "-150"}))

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
                    if k != "X-Cut":
                        self.send_header(k, v)
                # X-Cut promises more bytes than are sent: a reply cut off mid-body.
                self.send_header("Content-Length", str(len(data) + (50 if "X-Cut" in headers else 0)))
                self.end_headers()
                self.wfile.write(data)

            do_GET = do_POST

            def log_message(self, *a):
                pass

        self.httpd = HTTPServer(("127.0.0.1", 0), H)
        self.url = "http://127.0.0.1:%d/sparql" % self.httpd.server_port
        threading.Thread(target=self.httpd.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()


class Notable(unittest.TestCase):
    def setUp(self):
        self.cache = tempfile.mkdtemp()
        self.saved = (places.PAUSE, places.MAX_RETRY_AFTER, places.ENDPOINT, places.API)
        places.PAUSE = 0
        places.MAX_RETRY_AFTER = 0
        self.log, places.log = places.log, lambda message: None
        places._rate_limited = 0
        places._last_request = 0.0
        self.servers = []

    def tearDown(self):
        places.PAUSE, places.MAX_RETRY_AFTER, places.ENDPOINT, places.API = self.saved
        places.log = self.log
        for s in self.servers:
            s.close()

    def serve(self, script):
        s = Server(script)
        self.servers.append(s)
        places.ENDPOINT = s.url
        places.API = s.url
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

    def test_a_timed_out_tile_is_split_in_four_quadrants_and_resumes_from_cache(self):
        timeout = (500, {}, "java.util.concurrent.TimeoutException")
        s = self.serve([timeout, ok(binding("Q1", "A Lake", -121.5, 47.5, 3, "Q23397")),
                        ok(), ok(), ok()])
        self.assertEqual(places.fetch_tile((-122, 47, 2), self.cache), [])
        self.assertEqual(len(s.queries), 5)
        boxes = set()
        for q in s.queries[1:]:
            q = urllib.parse.unquote(q)
            sw = re.search(r"SouthWest \"Point\(([-\d.]+) ([-\d.]+)\)", q).groups()
            ne = re.search(r"NorthEast \"Point\(([-\d.]+) ([-\d.]+)\)", q).groups()
            boxes.add(tuple(float(v) for v in sw + ne))
        self.assertEqual(boxes, {(-122, 47, -121, 48), (-121, 47, -120, 48),
                                 (-122, 48, -121, 49), (-121, 48, -120, 49)})
        self.assertEqual([i["qid"] for i in places.collect([(-122, 47, 2)], self.cache)], ["Q1"])
        places.fetch_tile((-122, 47, 2), self.cache)  # nothing left to fetch
        self.assertEqual(len(s.queries), 5)

    def test_truncated_json_splits_the_tile_and_is_never_cached_as_empty(self):
        s = self.serve([(200, {}, '{"results": {"bindings": [{"it')] + [ok()] * 4)
        places.fetch_tile((-122, 47, 2), self.cache)
        self.assertEqual(len(s.queries), 5)
        self.assertEqual(places.collect([(-122, 47, 2)], self.cache), [])
        self.assertEqual(_cached(self.cache, "tile_-122_47_2.json"), {"split": True})

    def test_a_reply_cut_off_mid_body_splits_the_tile(self):
        s = self.serve([(200, {"X-Cut": "1"}, json.dumps({"results": {"bindings": []}}))] + [ok()] * 4)
        places.fetch_tile((-122, 47, 2), self.cache)
        self.assertEqual(len(s.queries), 5)

    def test_a_tile_that_times_out_at_the_floor_is_reported_not_cached(self):
        timeout = (504, {}, "")
        # 2 -> 1 -> 0.5 -> 0.25 degrees: every box times out, the 0.25 ones are failures.
        s = self.serve([timeout] * (1 + 4 + 16 + 64))
        failed = places.fetch_tile((-122, 47, 2), self.cache)
        self.assertEqual(len(failed), 64)
        self.assertTrue(all(z == 0.25 for _, _, z in failed))
        self.assertFalse(any(os.path.exists(places._path(t, self.cache)) for t in failed))

    def test_error_bodies_are_never_cached(self):
        s = self.serve([(500, {}, "boom")] * 3)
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

    def test_a_429_then_success_is_fine_and_the_header_is_case_insensitive(self):
        self.serve([(429, {"retry-after": "0"}, ""), ok(binding("Q1", "A Lake", -121.5, 47.5, 3, "Q23397"))])
        places.fetch_tile((-122, 47, 2), self.cache)
        self.assertEqual(len(places.collect([(-122, 47, 2)], self.cache)), 1)

    def test_retry_after_that_is_not_a_number_falls_back_to_30_seconds(self):
        self.assertEqual(places._retry_after({"retry-after": "Wed, 21 Oct 2026 07:28:00 GMT"}), 30)
        self.assertEqual(places._retry_after({}), 30)
        self.assertEqual(places._retry_after({"retry-after": "12"}), 12)

    def test_a_retry_after_longer_than_the_limit_stops_with_a_resume_hint(self):
        self.serve([(429, {"Retry-After": "5"}, "")])  # the limit is 0 in these tests
        with self.assertRaises(SystemExit) as cm:
            places.fetch_tile((-122, 47, 2), self.cache)
        self.assertIn("resume", str(cm.exception.code).lower())

    def test_the_query_names_the_box_and_every_type(self):
        s = self.serve([ok()])
        places.fetch_tile((-122, 47, 2), self.cache)
        q = urllib.parse.unquote(s.queries[0])
        self.assertIn("Point(-122 47)", q)
        self.assertIn("Point(-120 49)", q)
        for qid in places.TYPES:
            self.assertIn(qid, q)

    def test_pacing_counts_from_the_end_of_the_previous_request(self):
        self.serve([ok(), ok()])
        places.PAUSE = 0.3
        places.fetch_tile((-122, 47, 2), self.cache)
        start = time.monotonic()
        places.fetch_tile((-120, 47, 2), self.cache)
        self.assertGreaterEqual(time.monotonic() - start, 0.29)

    def test_labels_pass_when_each_label_has_its_word(self):
        entities = {q: {"labels": {"en": {"value": "A " + word + " thing"}}} for q, (_, word) in places.TYPES.items()}
        self.serve([(200, {}, json.dumps({"entities": entities}))])
        places.check_labels()

    def test_a_label_mismatch_exits_naming_the_id(self):
        entities = {q: {"labels": {"en": {"value": word}}} for q, (_, word) in places.TYPES.items()}
        entities["Q34038"] = {"labels": {"en": {"value": "pond"}}}
        self.serve([(200, {}, json.dumps({"entities": entities}))])
        with self.assertRaises(SystemExit) as cm:
            places.check_labels()
        self.assertIn("Q34038", str(cm.exception.code))

    def test_labels_retry_a_bad_reply_and_wait_out_a_429(self):
        entities = {q: {"labels": {"en": {"value": word}}} for q, (_, word) in places.TYPES.items()}
        s = self.serve([(500, {}, "oops"), (429, {"Retry-After": "0"}, ""),
                        (200, {}, json.dumps({"entities": entities}))])
        places.check_labels()
        self.assertEqual(len(s.queries), 3)


def _cached(cache, name):
    with open(os.path.join(cache, name), encoding="utf-8") as f:
        return json.load(f)


class Tiles(unittest.TestCase):
    def test_tiles_come_from_where_the_features_are(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "features.ndjson")
            with open(path, "w", encoding="utf-8") as f:
                for lon, lat in [(-110.94, 31.34), (-112.8, 31.9), (173.0, 52.0), (-104.99, 39.74),
                                 (-104.5, 39.1), (-106.0, 38.0)]:
                    f.write(json.dumps({"id": "x", "name": "x", "kind": "lake", "state": "AZ",
                                        "lon": lon, "lat": lat}) + "\n")
            tiles = places.tiles_from_features(path)
        # Organ Pipe, Nogales, Denver (the three Denver-area points share the cached tile), Aleutians.
        self.assertEqual(tiles, [(-114, 30, 2), (-112, 30, 2), (-106, 38, 2), (172, 52, 2)])


class Waterfalls(unittest.TestCase):
    def node(self, id, name=None, **tags):
        tags = {"waterway": "waterfall", **tags}
        if name is not None:
            tags["name"] = name
        return {"type": "node", "id": id, "lat": 35.5, "lon": -83.25, "tags": tags}

    def run_files(self, *docs):
        with tempfile.TemporaryDirectory() as d:
            paths = []
            for i, doc in enumerate(docs):
                p = os.path.join(d, "in%d.json" % i)
                with open(p, "w", encoding="utf-8") as f:
                    json.dump(doc, f)
                paths.append(p)
            out = os.path.join(d, "out.ndjson")
            places.run_waterfalls(paths, out)
            with open(out, encoding="utf-8") as f:
                return [json.loads(line) for line in f]

    def test_named_and_unnamed_nodes_become_feature_rows(self):
        rows = self.run_files({"elements": [self.node(1, "Rainbow Falls"), self.node(2)]})
        self.assertEqual(rows, [
            {"id": "osm/1", "name": "Rainbow Falls", "kind": "waterfall", "state": None, "lon": -83.25, "lat": 35.5},
            {"id": "osm/2", "name": "", "kind": "waterfall", "state": None, "lon": -83.25, "lat": 35.5}])

    def test_a_node_in_two_files_appears_once(self):
        doc = {"elements": [self.node(1, "Rainbow Falls")]}
        self.assertEqual(len(self.run_files(doc, {"elements": [self.node(1, "Rainbow Falls"), self.node(3)]})), 2)

    def test_man_made_lookalikes_are_skipped(self):
        rows = self.run_files({"elements": [
            self.node(1, "Pebble Beach Golf Course Falls"), self.node(2, "Old WATER WHEEL"),
            self.node(3, "Town Fountain"), self.node(4, "Dam spillway", man_made="dyke"),
            self.node(5, None, amenity="fountain"), self.node(6, "Real Falls")]})
        self.assertEqual([r["id"] for r in rows], ["osm/6"])

    def test_broken_elements_are_skipped(self):
        good = self.node(1, "Real Falls")
        bad = [None, 7, "node", [good], {k: v for k, v in good.items() if k != "id"}, {**good, "id": None},
               {**good, "tags": ["name"]}, {**good, "tags": {"name": 5}}, {**good, "lat": True}, {**good, "lon": "-83"},
               {**good, "lat": 95}, {**good, "lat": float("nan")}]
        bad = [{**e, "id": 100 + i} if isinstance(e, dict) and e.get("id") else e for i, e in enumerate(bad)]
        self.assertEqual([r["id"] for r in self.run_files({"elements": bad + [good]})], ["osm/1"])

    def test_a_partial_answer_is_rejected(self):
        with self.assertRaises(SystemExit) as cm:
            self.run_files({"remark": "runtime error: Query timed out", "elements": [self.node(1)]})
        self.assertIn("remark", str(cm.exception.code))


def way(wid, scale="alpine_hiking", points=((-105.6, 40.25), (-105.61, 40.26)), **extra):
    return {"type": "way", "id": wid, "tags": {"highway": "path", "sac_scale": scale},
            "geometry": [{"lat": lat, "lon": lon} for lon, lat in points], **extra}


class Grades(unittest.TestCase):
    def run_files(self, *files):
        with tempfile.TemporaryDirectory() as d:
            paths = []
            for i, data in enumerate(files):
                paths.append(os.path.join(d, f"in{i}.json"))
                with open(paths[-1], "w", encoding="utf-8") as f:
                    json.dump(data, f)
            out = os.path.join(d, "out.ndjson")
            places.run_grades(paths, out)
            with open(out, encoding="utf-8") as f:
                return [json.loads(line) for line in f]

    def test_each_scale_gets_its_grade_and_the_line_is_lon_lat(self):
        rows = self.run_files({"elements": [
            way(2), way(3, "demanding_alpine_hiking"), way(4, "difficult_alpine_hiking")]})
        self.assertEqual([(r["id"], r["grade"]) for r in rows], [("osm/2", 4), ("osm/3", 5), ("osm/4", 6)])
        self.assertEqual(rows[0], {"id": "osm/2", "grade": 4, "line": [[-105.6, 40.25], [-105.61, 40.26]]})

    def test_a_way_in_two_files_appears_once(self):
        rows = self.run_files({"elements": [way(1), way(2)]}, {"elements": [way(2), way(3)]})
        self.assertEqual([r["id"] for r in rows], ["osm/1", "osm/2", "osm/3"])

    def test_milder_unknown_and_missing_scales_are_skipped(self):
        self.assertEqual(self.run_files({"elements": [
            way(1, "hiking"), way(2, "mountain_hiking"), way(7, "demanding_mountain_hiking"), way(3, "alpine_hiking;hiking"), way(4, ["alpine_hiking"]),
            {**way(5), "tags": None}, {**way(6), "type": "relation"}]}), [])

    def test_bad_geometry_is_skipped(self):
        good = {"lat": 40, "lon": -105}
        bad = [None, [], [good], [good, good], [good, None], [good, {"lat": 41}], [good, {"lat": "41", "lon": -105}],
               [good, {"lat": 95, "lon": -105}], [good, {"lat": True, "lon": -105}], 7, "line", {"lat": 1, "lon": 2}, [good, {"lat": 41, "lon": -190}], [good, {"lat": float("nan"), "lon": -105}]]
        elements = [{**way(i), "geometry": g} for i, g in enumerate(bad)]
        elements.append({k: v for k, v in way(90).items() if k != "geometry"})
        self.assertEqual([r["id"] for r in self.run_files({"elements": elements + [way(99)]})], ["osm/99"])

    def test_broken_elements_are_skipped(self):
        no_id = {k: v for k, v in way(1).items() if k != "id"}
        self.assertEqual([r["id"] for r in self.run_files({"elements": [
            None, 7, "way", [way(1)], no_id, {**way(1), "id": None}, {**way(2), "tags": ["sac_scale"]}, way(99)]})], ["osm/99"])

    def test_a_partial_answer_is_rejected(self):
        with self.assertRaises(SystemExit) as e:
            self.run_files({"elements": [way(1)], "remark": "runtime error: timed out"})
        self.assertIn("partial", str(e.exception))


class Locate(unittest.TestCase):
    HEAD = "feature_id|feature_name|feature_class|state_name|prim_lat_dec|prim_long_dec"

    def run_locate(self, gnis, *inputs, limit_m=10_000):
        """Runs locate over the inputs (lists of rows); returns the rows written for each."""
        with tempfile.TemporaryDirectory() as d:
            src, out = os.path.join(d, "gnis.txt"), os.path.join(d, "out")
            with open(src, "w", encoding="utf-8-sig") as f:
                f.write("\n".join([self.HEAD, *gnis]) + "\n")
            paths = []
            for i, rows in enumerate(inputs):
                paths.append(os.path.join(d, f"in{i}.ndjson"))
                with open(paths[-1], "w", encoding="utf-8") as f:
                    f.writelines(json.dumps(r) + "\n" for r in rows)
            places.run_locate(src, paths, out, limit_m)
            got = []
            for path in paths:
                with open(os.path.join(out, os.path.basename(path)), encoding="utf-8") as f:
                    got.append([json.loads(line) for line in f])
            return got

    def at(self, lon, lat, gnis, limit_m=10_000):
        """The state a place at this point gets, or None when it is dropped."""
        [[*rows]] = self.run_locate(gnis, [{"qid": "Q1", "lon": lon, "lat": lat}], limit_m=limit_m)
        return rows[0]["state"] if rows else None

    def test_a_row_takes_the_state_of_the_nearest_point_of_any_class(self):
        gnis = ["1|Key West|Populated Place|Florida|24.55|-81.78", "2|Far Lake|Lake|Georgia|24.60|-81.78"]
        self.assertEqual(self.at(-81.80, 24.56, gnis), "FL")

    def test_the_rest_of_the_row_and_the_order_stay(self):
        gnis = ["1|Town|Populated Place|Georgia|34|-84"]
        a = {"id": "osm/1", "name": "Café Falls", "kind": "waterfall", "state": None, "lon": -84.01, "lat": 34}
        b = {"id": "osm/2", "name": "", "kind": "waterfall", "state": "XX", "lon": -84, "lat": 34.01}
        self.assertEqual(self.run_locate(gnis, [a, b], [b]),
                         [[{**a, "state": "GA"}, {**b, "state": "GA"}], [{**b, "state": "GA"}]])

    def test_a_row_past_the_limit_is_dropped(self):
        gnis = ["1|Town|Populated Place|Washington|48|-120"]
        self.assertEqual(self.at(-120, 48.0898, gnis), "WA")  # 9,985 m
        self.assertIsNone(self.at(-120, 48.0901, gnis))  # 10,019 m

    def test_the_limit_in_use_is_20_km(self):
        gnis = ["1|Town|Populated Place|Washington|48|-120"]
        self.assertEqual(self.at(-120, 48.17, gnis, places.LIMIT_M), "WA")  # 18.9 km
        self.assertIsNone(self.at(-120, 48.19, gnis, places.LIMIT_M))  # 21.1 km

    def test_degrees_of_longitude_shrink_in_the_north(self):
        # At 70 N, 0.25 degrees of longitude is 9.5 km: several grid cells away, still inside.
        gnis = ["1|Camp|Locale|Alaska|70|-150"]
        self.assertEqual(self.at(-150.25, 70, gnis), "AK")
        self.assertIsNone(self.at(-150.28, 70, gnis))

    def test_it_looks_across_the_date_line(self):
        gnis = ["1|Semisopochnoi|Island|Alaska|51.95|-180.02"]  # GNIS's way of writing 179.98
        self.assertEqual(self.at(-179.98, 51.95, gnis), "AK")

    def test_points_outside_the_states_and_unplaced_ones_do_not_count(self):
        gnis = ["1|Peak|Summit|British Columbia|49.4|-123", "2|Town|Populated Place|Puerto Rico|49.4|-123",
                "3|Nowhere|Populated Place|Washington|0|0", "4|Blank|Populated Place|Washington||"]
        self.assertIsNone(self.at(-123, 49.4, gnis))

    def test_it_will_not_overwrite_its_input(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "in.ndjson")
            open(path, "w").close()
            with self.assertRaises(SystemExit):
                places.run_locate(path, [path], d)



if __name__ == "__main__":
    unittest.main()
