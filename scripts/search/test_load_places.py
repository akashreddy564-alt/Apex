"""Tests for the loaders in scripts/catalog, mostly load_places.py against a throwaway
copy of the local database.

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

CATALOG = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "catalog")
DB = "load_places_test"


def place(qid, lat, name="Place", languages=3, state="ZZ"):
    return {"qid": qid, "name": name, "kind": "peak", "lon": -30, "lat": lat, "languages": languages, "state": state}


def point(pid, lat, state="ZZ", kind="lake"):
    return {"id": pid, "name": "", "kind": kind, "state": state, "lon": -30, "lat": lat}


NOTABLE = [place("a", 0.0, "Near Place"), place("b", 0.45), place("c", 9.9, state="YY"), place("d", 0.1)]
FEATURES = [point("gnis/1", 0), point("gnis/2", -0.1), point("gnis/3", -0.2), point("gnis/4", -0.3)]
FALLS = [point("osm/1", 0.1, kind="waterfall"), point("osm/2", 9.9, "YY", "waterfall"),
         point("osm/3", 0.8, kind="waterfall")]


def graded(gid, lat, grade=4):
    return {"id": gid, "grade": grade, "line": [[-30, lat], [-30.01, lat]]}


GRADED = [graded("osm/11", 0), graded("osm/12", 1, 5), graded("osm/13", 2)]


def run(script, url, *args):
    return subprocess.run([sys.executable, "-I", os.path.join(CATALOG, script), *args],
                          env={**os.environ, "APEX_DB_URL": url}, capture_output=True, text=True)


class ConnectionString(unittest.TestCase):
    """psycopg quotes a connection string it can't read, password and all."""

    def test_a_bad_one_is_never_printed(self):
        with tempfile.TemporaryDirectory() as d:
            files = []
            for name, row in (("n", NOTABLE[0]), ("f", FEATURES[0]), ("w", FALLS[0]), ("g", GRADED[0])):
                files.append(os.path.join(d, name))
                with open(files[-1], "w", encoding="utf-8") as f:
                    f.write(json.dumps(row) + "\n")
            for url in ("postgresq://postgres:hunter2secret@db.invalid/postgres",
                        "postgresql://postgres:hunter2secret%zz@db.invalid/postgres",
                        "postgresql://postgres:100%hunter2secret@db.invalid/postgres",
                        "postgresql://postgres:hunter2secret@db.invalid:port/postgres",
                        "postgresql://postgres:a/hunter2secret@db.invalid/postgres",
                        "postgresql://postgres:hunter2secret@127.0.0.1:1/postgres",
                        "host=127.0.0.1 password='hunter2secret",
                        "hunter2secret"):
                for script, args in (("load_places.py", files), ("load_catalog.py", files[:1])):
                    with self.subTest(script=script, url=url):
                        r = run(script, url, *args)
                        self.assertNotEqual(r.returncode, 0)
                        self.assertNotIn("hunter2secret", r.stdout + r.stderr)
                        self.assertNotIn("Traceback", r.stderr)
                        self.assertIn("APEX_DB_URL", r.stderr)


class Rescore(unittest.TestCase):
    def test_each_state_lifts_the_time_limit_in_its_own_transaction(self):
        """A setting made in an earlier transaction can be lost on the way through a pooler."""
        sys.path.insert(0, CATALOG)
        import load_catalog
        sent = []

        class Conn:
            def execute(self, sql, args=None):
                sent.append(sql.split(" = ")[0] if "timeout" in sql else "score" if args else "look")
                return self

            def fetchone(self):
                return (1,)

            def commit(self):
                sent.append("commit")

        load_catalog.rescore(Conn(), ["GA", "IA"])
        each = ["set local statement_timeout", "score", "commit"]
        self.assertEqual(sent, ["look", "commit", *each, *each])


class DroppedConnection(unittest.TestCase):
    """psycopg's message for a lost connection can name the server."""

    def test_losing_it_in_the_rollback_says_so_and_nothing_more(self):
        sys.path.insert(0, CATALOG)
        import load_places

        class Conn:
            closed = False

            def execute(self, sql, args=None):
                raise psycopg.errors.QueryCanceled("canceling statement")

            def rollback(self):
                raise psycopg.OperationalError("postgresql://postgres:hunter2secret@db.invalid lost")

            def close(self):
                self.closed = True

        conn = Conn()
        with self.assertRaises(SystemExit) as stop:
            load_places.score(conn, "GA")
        self.assertIn("The connection was lost while scoring GA.", str(stop.exception))
        self.assertNotIn("hunter2secret", str(stop.exception))
        self.assertTrue(stop.exception.__suppress_context__)  # no "During handling of..." with the message in it
        self.assertTrue(conn.closed)  # or leaving "with" would try, and log, another rollback


class LoadPlaces(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Databases are dropped and made here, so only ever on this machine.
        if not os.environ.get("PGHOST", "").startswith("/"):
            raise RuntimeError("Set PGHOST to the local database's socket folder.")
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
        self.db.execute("truncate apex_private.notable_places, apex_private.feature_points, apex_private.graded_lines, apex_private.trail_search")
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)

    def load(self, notable=NOTABLE, features=FEATURES, falls=FALLS, grades=GRADED):
        paths = []
        for name, rows in (("notable", notable), ("features", features), ("falls", falls), ("grades", grades)):
            path = os.path.join(self.dir.name, name)
            if rows is None:
                if os.path.exists(path):
                    os.remove(path)
            else:
                with open(path, "w", encoding="utf-8") as f:
                    f.writelines(json.dumps(r) + "\n" for r in rows)
            paths.append(path)
        return run("load_places.py", f"dbname={DB}", *paths)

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

    def grades(self):
        return dict(self.db.execute("select id, grade from apex_private.graded_lines").fetchall())

    def everything(self):
        lines = self.db.execute("select id, st_astext(line::geometry) from apex_private.graded_lines order by id").fetchall()
        return self.places(), self.points(), self.grades(), lines

    def test_graded_lines_load_and_change(self):
        self.ok()
        self.assertEqual(self.grades(), {"osm/11": 4, "osm/12": 5, "osm/13": 4})
        line = "select st_astext(line::geometry) from apex_private.graded_lines where id = 'osm/12'"
        self.assertEqual(self.db.execute(line).fetchone()[0], "LINESTRING(-30 1,-30.01 1)")
        self.ok(grades=[GRADED[0], graded("osm/12", 5, 6)])
        self.assertEqual(self.grades(), {"osm/11": 4, "osm/12": 6})
        self.assertEqual(self.db.execute(line).fetchone()[0], "LINESTRING(-30 5,-30.01 5)")

    def test_states_come_from_the_files(self):
        self.ok()
        self.assertEqual(self.places(), {"a": "ZZ", "b": "ZZ", "c": "YY", "d": "ZZ"})
        got = self.points()
        self.assertEqual((got["osm/1"], got["osm/2"], got["osm/3"]), ("ZZ", "YY", "ZZ"))

    def test_twice_is_the_same(self):
        self.ok()
        first = self.everything()
        scores = self.db.execute("select * from apex_private.trail_search order by trail_id").fetchall()
        self.assertGreater(len(scores), 0)
        self.ok()
        self.assertEqual(self.everything(), first)
        self.assertEqual(self.db.execute("select * from apex_private.trail_search order by trail_id").fetchall(), scores)

    def test_a_state_that_fails_is_named_and_the_others_are_scored(self):
        for state in ("AA", "BB", "CC"):
            self.db.execute("insert into public.trails (name, region, state, distance_km, trailhead) "
                            "values ('Loader Test', 'Here', %s, 2, st_point(-30, 0, 4326))", (state,))
        self.addCleanup(self.db.execute, "delete from public.trails where name = 'Loader Test'")
        self.db.execute("create function public.fail_bb() returns trigger language plpgsql as "
                        "$$ begin raise exception 'TopologyException: made up'; end $$")
        self.addCleanup(self.db.execute, "drop function public.fail_bb() cascade")
        self.db.execute("create trigger fail_bb before insert on apex_private.trail_search "
                        "for each row when (new.state = 'BB') execute function public.fail_bb()")
        r = self.load()
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("BB: TopologyException: made up", r.stderr)
        self.assertIn("Not scored: BB.", r.stderr)
        self.assertNotIn("Traceback", r.stderr)
        self.assertNotIn("dbname", r.stdout + r.stderr)
        self.assertIn("well known:", r.stdout)
        scored = {s for (s,) in self.db.execute("select distinct state from apex_private.trail_search").fetchall()}
        self.assertEqual(scored & {"AA", "BB", "CC"}, {"AA", "CC"})
        self.assertEqual(self.grades().keys(), {"osm/11", "osm/12", "osm/13"})

    def test_a_connection_lost_while_scoring_says_so_and_nothing_more(self):
        self.db.execute("insert into public.trails (name, region, state, distance_km, trailhead) "
                        "values ('Loader Test', 'Here', 'BB', 2, st_point(-30, 0, 4326))")
        self.addCleanup(self.db.execute, "delete from public.trails where name = 'Loader Test'")
        self.db.execute("create function public.drop_bb() returns trigger language plpgsql as "
                        "$$ begin perform pg_terminate_backend(pg_backend_pid()); return new; end $$")
        self.addCleanup(self.db.execute, "drop function public.drop_bb() cascade")
        self.db.execute("create trigger drop_bb before insert on apex_private.trail_search "
                        "for each row when (new.state = 'BB') execute function public.drop_bb()")
        r = self.load()
        self.assertNotEqual(r.returncode, 0)
        self.assertEqual(r.stderr.strip(), "The connection was lost while scoring BB. Places are loaded; "
                                           "run the same command again to score every state.")

    def test_rows_gone_from_the_files_go(self):
        self.ok()
        self.ok(notable=NOTABLE[:3], features=FEATURES[:3], falls=FALLS[:2])
        self.assertEqual(set(self.places()), {"a", "b", "c"})
        self.assertEqual(set(self.points()), {"gnis/1", "gnis/2", "gnis/3", "osm/1", "osm/2"})

    def refused(self, **files):
        self.ok()
        before = self.everything()
        r = self.load(**files)
        self.assertNotEqual(r.returncode, 0)
        self.assertEqual(self.everything(), before)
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

    def test_refuses_a_short_or_missing_grades_file(self):
        self.refused(grades=GRADED[:1])
        self.refused(grades=None)
        self.refused(grades=[])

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
        self.refused(grades=GRADED[:2] + [graded("bad", 0, 9)])
        self.refused(grades=GRADED[:2] + [graded("bad", 0, 3)])
        self.refused(grades=GRADED[:2] + [{**graded("bad", 0), "line": [[-30, 0]]}])


if __name__ == "__main__":
    unittest.main()
