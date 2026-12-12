"""Tests for scripts/catalog/load_places.py against a throwaway copy of the local database.

Usage: PGHOST=<socket dir> PGPORT=54329 PGUSER=postgres python scripts/search/test_load_places.py

Needs scripts/search/local_db.sql and migration 050 in the database "apex", with
nobody connected to it. PGHOST must be a socket folder, so this can't reach a server
elsewhere, and APEX_DB_URL is ignored.
"""

import json
import os
import subprocess
import sys
import tempfile
import unittest

import psycopg

LOADER = os.path.join(os.path.dirname(__file__), "..", "catalog", "load_places.py")
DB = "load_places_test"


def place(qid, lat, name="Place", languages=3, state="ZZ"):
    return {"qid": qid, "name": name, "kind": "peak", "lon": -30, "lat": lat, "languages": languages, "state": state}


def point(pid, lat, state="ZZ", kind="lake"):
    return {"id": pid, "name": "", "kind": kind, "state": state, "lon": -30, "lat": lat}


NOTABLE = [place("a", 0.0, "Near Place"), place("b", 0.45), place("c", 9.9, state="YY"), place("d", 0.1)]
FEATURES = [point("gnis/1", 0), point("gnis/2", -0.1), point("gnis/3", -0.2), point("gnis/4", -0.3)]
FALLS = [point("osm/1", 0.1, kind="waterfall"), point("osm/2", 9.9, "YY", "waterfall"),
         point("osm/3", 0.8, kind="waterfall")]


class LoadPlaces(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.admin = psycopg.connect("dbname=postgres", autocommit=True)
        cls.admin.execute(f"drop database if exists {DB}")
        cls.admin.execute(f"create database {DB} template apex")
        cls.db = psycopg.connect(f"dbname={DB}", autocommit=True)
        cls.db.execute("delete from public.trails where state is distinct from 'AZ'")

    @classmethod
    def tearDownClass(cls):
        cls.db.close()
        cls.admin.execute(f"drop database {DB}")
        cls.admin.close()

    def setUp(self):
        self.db.execute("truncate apex_private.notable_places, apex_private.feature_points, apex_private.trail_search")
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)

    def load(self, notable=NOTABLE, features=FEATURES, falls=FALLS):
        paths = []
        for name, rows in (("notable", notable), ("features", features), ("falls", falls)):
            path = os.path.join(self.dir.name, name)
            if rows is None:
                if os.path.exists(path):
                    os.remove(path)
            else:
                with open(path, "w", encoding="utf-8") as f:
                    f.writelines(json.dumps(r) + "\n" for r in rows)
            paths.append(path)
        env = {**os.environ, "APEX_DB_URL": f"dbname={DB}"}
        return subprocess.run([sys.executable, "-I", LOADER, *paths], env=env, capture_output=True, text=True)

    def ok(self, **files):
        r = self.load(**files)
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout

    def rows(self, table, key):
        return dict(self.db.execute(f"select {key}, state from apex_private.{table}").fetchall())

    def places(self):
        return self.rows("notable_places", "qid")

    def points(self):
        return self.rows("feature_points", "id")

    def test_states_come_from_the_files(self):
        self.ok()
        self.assertEqual(self.places(), {"a": "ZZ", "b": "ZZ", "c": "YY", "d": "ZZ"})
        got = self.points()
        self.assertEqual((got["osm/1"], got["osm/2"], got["osm/3"]), ("ZZ", "YY", "ZZ"))

    def test_twice_is_the_same(self):
        self.ok()
        both = (self.places(), self.points())
        scores = self.db.execute("select * from apex_private.trail_search order by trail_id").fetchall()
        self.assertGreater(len(scores), 0)
        self.ok()
        self.assertEqual((self.places(), self.points()), both)
        self.assertEqual(self.db.execute("select * from apex_private.trail_search order by trail_id").fetchall(), scores)

    def test_rows_gone_from_the_files_go(self):
        self.ok()
        self.ok(notable=NOTABLE[:3], features=FEATURES[:3], falls=FALLS[:2])
        self.assertEqual(set(self.places()), {"a", "b", "c"})
        self.assertEqual(set(self.points()), {"gnis/1", "gnis/2", "gnis/3", "osm/1", "osm/2"})

    def refused(self, **files):
        self.ok()
        before = (self.places(), self.points())
        r = self.load(**files)
        self.assertNotEqual(r.returncode, 0)
        self.assertEqual((self.places(), self.points()), before)
        self.assertNotIn("dbname", r.stdout + r.stderr)

    def test_refuses_a_missing_file(self):
        self.refused(falls=None)

    def test_refuses_a_short_places_file(self):
        self.refused(notable=NOTABLE[:1])

    def test_refuses_a_short_features_file(self):
        self.refused(features=FEATURES[:1])

    def test_refuses_a_short_waterfalls_file(self):
        # Waterfalls are a small part of their table, so they are counted on their own.
        self.refused(falls=FALLS[:1])

    def test_refuses_rows_without_a_state_and_names_the_step(self):
        no_key = [{k: v for k, v in r.items() if k != "state"} for r in NOTABLE]
        self.refused(notable=no_key)
        self.refused(falls=FALLS[:2] + [point("osm/3", 0.8, None, "waterfall")])
        self.assertIn("places.py locate", self.load(notable=no_key).stderr)

    def test_refuses_an_empty_file_on_the_first_load(self):
        self.assertNotEqual(self.load(falls=[]).returncode, 0)
        self.assertEqual(self.points(), {})

    def test_a_bad_row_changes_nothing(self):
        self.refused(notable=NOTABLE[:3] + [{**place("bad", 0), "languages": "many"}])


if __name__ == "__main__":
    if not os.environ.get("PGHOST", "").startswith("/"):
        sys.exit("Set PGHOST to the local database's socket folder.")
    unittest.main()
