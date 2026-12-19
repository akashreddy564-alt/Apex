"""Load place data (places.py) into Supabase and score every catalog trail.

Usage: APEX_DB_URL=postgresql://... python -I load_places.py <notable.ndjson> <features.ndjson> <waterfalls.ndjson> <graded.ndjson>

The notable and waterfalls files are the ones places.py locate wrote: every row
has its state. The graded file comes from places.py grades.

APEX_DB_URL is the project's direct or session pooler connection string
(Supabase dashboard -> Connect). Set it in your own shell; this script never
prints it. Migration 050 must be applied first. The place and grade tables end
up holding what the files hold: rows upsert by id and rows no longer in the files
go, all in one transaction, so a rerun gives the same result. A file that is
missing, or has under half the rows already loaded from it, stops the run before
anything changes. Trails themselves are never edited. If scoring a state fails, the others
are still scored, and the run ends with an error naming the states to rerun.
"""

import json
import os
import sys

import psycopg

BATCH = 400

NOTABLE = """
insert into apex_private.notable_places (qid, name, kind, state, point, languages)
select r->>'qid', r->>'name', r->>'kind', r->>'state',
  st_setsrid(st_makepoint((r->>'lon')::float8, (r->>'lat')::float8), 4326)::geography,
  (r->>'languages')::integer
from jsonb_array_elements(%s::jsonb) r
on conflict (qid) do update set
  name = excluded.name, kind = excluded.kind, state = excluded.state, point = excluded.point,
  languages = excluded.languages
"""

FEATURES = """
insert into apex_private.feature_points (id, name, kind, state, point)
select r->>'id', r->>'name', r->>'kind', r->>'state',
  st_setsrid(st_makepoint((r->>'lon')::float8, (r->>'lat')::float8), 4326)::geography
from jsonb_array_elements(%s::jsonb) r
on conflict (id) do update set
  name = excluded.name, kind = excluded.kind, state = excluded.state, point = excluded.point
"""

GRADED = """
insert into apex_private.graded_lines (id, grade, line)
select r->>'id', (r->>'grade')::smallint,
  st_setsrid(st_geomfromgeojson(jsonb_build_object('type', 'LineString', 'coordinates', r->'line')), 4326)::geography
from jsonb_array_elements(%s::jsonb) r
on conflict (id) do update set grade = excluded.grade, line = excluded.line
"""

STATES = """
select distinct coalesce(t.state, apex_private.state_from_region(t.region, coalesce(t.trailhead, t.path)))
from public.trails t where t.source = 'catalog' order by 1
"""

COUNTS = """
select coalesce(state, '?'), count(*) filter (where well_known), count(*)
from apex_private.trail_search group by 1 order by 2 desc, 1
"""


def read(path, key, stated=True):
    """The file's lines and their ids. With stated, every row must have its state."""
    try:
        with open(path, encoding="utf-8") as f:
            lines = [line for line in f if line.strip()]
        rows = [json.loads(line) for line in lines]
        ids = [r[key] for r in rows]
    except OSError as e:
        sys.exit(f"Can't read {path}: {e.strerror}. Nothing was changed.")
    except (ValueError, KeyError):
        sys.exit(f"{path} has a line without a {key}. Is it the right file, and whole? Nothing was changed.")
    stateless = sum(1 for r in rows if not r.get("state"))
    if stated and stateless:
        sys.exit(f"{path} has {stateless} rows without a state. Run places.py locate on it and load the file "
                 "that writes (steps in scripts/catalog/README.md). Nothing was changed.")
    return lines, ids


def refuse_short(conn, path, ids, table, key, like):
    """Stop when a file looks cut off: rows missing from it are about to be deleted."""
    have = conn.execute(f"select count(*) from apex_private.{table} where {key} like %s", (like,)).fetchone()[0]
    if not ids or len(ids) * 2 < have:
        sys.exit(f"{path} has {len(ids)} rows and the database has {have}. Nothing was changed.")


def upsert(conn, sql, rows):
    for i in range(0, len(rows), BATCH):
        conn.execute(sql, ("[" + ",".join(rows[i: i + BATCH]) + "]",))


def score(conn, state):
    """How many trails it scored, or None when the state failed and kept its old scores."""
    try:
        n = conn.execute("select apex_private.rebuild_trail_search(%s)", (state,)).fetchone()[0]
        conn.commit()
        return n
    except psycopg.Error as e:
        if not conn.closed:
            try:
                conn.rollback()
            except psycopg.Error:  # it is the rollback that finds the connection gone
                conn.close()
        if conn.closed:  # that message can name the server, and no other state can be scored
            raise SystemExit(f"The connection was lost while scoring {state}. Places are loaded; "
                             "run the same command again to score every state.") from None
        print(f"{state}: {e.diag.message_primary or type(e).__name__}", file=sys.stderr, flush=True)
        return None


def connect(url):
    """psycopg's errors can quote the connection string, password and all, so none is shown."""
    try:
        return psycopg.connect(url, autocommit=False)
    except psycopg.Error:
        raise SystemExit(
            "Could not connect with APEX_DB_URL. Check that it is the whole connection string "
            "(postgresql://...), that special characters in the password are percent-encoded, "
            "and that the database can be reached."
        ) from None


def main():
    url = os.environ.get("APEX_DB_URL")
    if not url:
        sys.exit("Set APEX_DB_URL in your shell first (Supabase dashboard -> Connect).")
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    notable_path, features_path, falls_path, graded_path = sys.argv[1:]
    notable, qids = read(notable_path, "qid")
    features, gnis = read(features_path, "id")
    falls, osm = read(falls_path, "id")
    graded, ways = read(graded_path, "id", stated=False)
    with connect(url) as conn:
        conn.execute("set statement_timeout = 0")
        conn.commit()
        # One transaction: nobody sees half of it, and a failure changes nothing.
        refuse_short(conn, notable_path, qids, "notable_places", "qid", "%")
        refuse_short(conn, features_path, gnis, "feature_points", "id", "gnis/%")
        refuse_short(conn, falls_path, osm, "feature_points", "id", "osm/%")
        refuse_short(conn, graded_path, ways, "graded_lines", "id", "%")
        upsert(conn, NOTABLE, notable)
        upsert(conn, FEATURES, features + falls)
        upsert(conn, GRADED, graded)
        gone = conn.execute("delete from apex_private.notable_places where qid <> all(%s)", (qids,)).rowcount
        gone += conn.execute("delete from apex_private.feature_points where id <> all(%s)", (gnis + osm,)).rowcount
        gone += conn.execute("delete from apex_private.graded_lines where id <> all(%s)", (ways,)).rowcount
        conn.execute("analyze apex_private.notable_places")
        conn.execute("analyze apex_private.feature_points")
        conn.execute("analyze apex_private.graded_lines")
        conn.commit()
        print(f"{len(qids)} places, {len(gnis) + len(osm)} features, {len(ways)} graded paths; removed {gone} no longer in the files", flush=True)
        states = [s for (s,) in conn.execute(STATES).fetchall() if s]
        conn.commit()
        failed = []
        for state in states:
            n = score(conn, state)
            if n is None:
                failed.append(state)
            else:
                print(f"scored {state}: {n}", flush=True)
        conn.execute("analyze apex_private.trail_search")
        counts = conn.execute(COUNTS).fetchall()
        conn.commit()
    print("well known: " + ", ".join(f"{state} {known} of {n}" for state, known, n in counts))
    if failed:
        sys.exit(f"Not scored: {', '.join(failed)}. These keep the scores they had. Once the cause above is fixed, run "
                 "this again, or for one state: select apex_private.rebuild_trail_search('XX');")


if __name__ == "__main__":
    main()
