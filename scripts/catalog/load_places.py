"""Load place data (places.py) into Supabase and score every catalog trail.

Usage: APEX_DB_URL=postgresql://... python -I load_places.py <notable.ndjson> <features.ndjson> <waterfalls.ndjson>

APEX_DB_URL is the project's direct or session pooler connection string
(Supabase dashboard -> Connect). Set it in your own shell; this script never
prints it. Migration 050 must be applied first. The two place tables end up
holding what the files hold: rows upsert by id and rows no longer in the files
go, all in one transaction, so a rerun gives the same result. A file that is
missing, or has under half the rows already loaded from it, stops the run before
anything changes. Trails themselves are never edited.

Apex covers US trails only, so a place further than MAX_M from the nearest US
feature is left out.
"""

import json
import os
import sys

import psycopg

BATCH = 400

# 25 km would lose real places: Lake Clark and Channel Islands national parks,
# and Simeonof Wilderness at 54 km. Some places just over a border still get in.
MAX_M = 55_000

NOTABLE = """
insert into apex_private.notable_places (qid, name, kind, state, point, languages)
select r->>'qid', r->>'name', r->>'kind', null,
  st_setsrid(st_makepoint((r->>'lon')::float8, (r->>'lat')::float8), 4326)::geography,
  (r->>'languages')::integer
from jsonb_array_elements(%s::jsonb) r
on conflict (qid) do update set
  name = excluded.name, kind = excluded.kind, state = null, point = excluded.point,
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

# Only GNIS rows come with a state, so every other point takes its nearest one's,
# when that is close enough to say it is in the US.
FILL_STATE = """
update apex_private.{table} p set state = (
  select g.state from (
    select f.state, f.point from apex_private.feature_points f
    where f.id like 'gnis/%%' order by f.point <-> p.point limit 1
  ) g
  where st_dwithin(g.point, p.point, %s)
)
where p.state is null
"""

STATES = """
select distinct coalesce(t.state, apex_private.state_from_region(t.region, t.trailhead))
from public.trails t where t.source = 'catalog' order by 1
"""

COUNTS = """
select coalesce(state, '?'), count(*) filter (where well_known), count(*)
from apex_private.trail_search group by 1 order by 2 desc, 1
"""


def read(path, key):
    """The file's lines and their ids."""
    try:
        with open(path, encoding="utf-8") as f:
            rows = [line for line in f if line.strip()]
        return rows, [json.loads(line)[key] for line in rows]
    except OSError as e:
        sys.exit(f"Can't read {path}: {e.strerror}. Nothing was changed.")
    except (ValueError, KeyError):
        sys.exit(f"{path} has a line without a {key}. Is it the right file, and whole? Nothing was changed.")


def refuse_short(conn, path, ids, table, key, like):
    """Stop when a file looks cut off: rows missing from it are about to be deleted."""
    have = conn.execute(f"select count(*) from apex_private.{table} where {key} like %s", (like,)).fetchone()[0]
    if not ids or len(ids) * 2 < have:
        sys.exit(f"{path} has {len(ids)} rows and the database has {have}. Nothing was changed.")


def upsert(conn, sql, rows):
    for i in range(0, len(rows), BATCH):
        conn.execute(sql, ("[" + ",".join(rows[i: i + BATCH]) + "]",))


def main():
    url = os.environ.get("APEX_DB_URL")
    if not url:
        sys.exit("Set APEX_DB_URL in your shell first (Supabase dashboard -> Connect).")
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    notable_path, features_path, falls_path = sys.argv[1:]
    notable, qids = read(notable_path, "qid")
    features, gnis = read(features_path, "id")
    falls, osm = read(falls_path, "id")
    with psycopg.connect(url, autocommit=False) as conn:
        conn.execute("set statement_timeout = 0")
        conn.commit()
        # One transaction: nobody sees half of it, and a failure changes nothing.
        refuse_short(conn, notable_path, qids, "notable_places", "qid", "%")
        refuse_short(conn, features_path, gnis, "feature_points", "id", "gnis/%")
        refuse_short(conn, falls_path, osm, "feature_points", "id", "osm/%")
        upsert(conn, NOTABLE, notable)
        upsert(conn, FEATURES, features + falls)
        gone = conn.execute("delete from apex_private.notable_places where qid <> all(%s)", (qids,)).rowcount
        gone += conn.execute("delete from apex_private.feature_points where id <> all(%s)", (gnis + osm,)).rowcount
        conn.execute("analyze apex_private.feature_points")
        for table in ("feature_points", "notable_places"):
            conn.execute(FILL_STATE.format(table=table), (MAX_M,))
        abroad = conn.execute("delete from apex_private.notable_places where state is null").rowcount
        conn.execute("analyze apex_private.notable_places")
        conn.commit()
        print(f"{len(qids) - abroad} places, {len(gnis) + len(osm)} features; removed {gone} no longer in the files; "
              f"left out {abroad} {'place' if abroad == 1 else 'places'} too far from the US", flush=True)
        states = [s for (s,) in conn.execute(STATES).fetchall() if s]
        conn.commit()
        for state in states:
            n = conn.execute("select apex_private.rebuild_trail_search(%s)", (state,)).fetchone()[0]
            conn.commit()
            print(f"scored {state}: {n}", flush=True)
        conn.execute("analyze apex_private.trail_search")
        counts = conn.execute(COUNTS).fetchall()
        conn.commit()
    print("well known: " + ", ".join(f"{state} {known} of {n}" for state, known, n in counts))


if __name__ == "__main__":
    main()
