"""Load bulk catalog NDJSON files (bulk_extract.py) into Supabase.

Usage: APEX_DB_URL=postgresql://... python load_catalog.py <dir-or-file> ...

APEX_DB_URL is the project's direct or pooler connection string (Supabase
dashboard -> Connect). Set it in your own shell; this script never prints it.
Rows upsert by id, so a rerun updates instead of duplicating. Afterwards a bulk
row that repeats one of the 23 curated trails (same name, within 3 km) is
removed, the states just loaded get new search scores (when migration 050 is
there), and the counts per state are printed.
"""

import glob
import json
import os
import sys

import psycopg

BATCH = 400

UPSERT = """
insert into public.trails (
  id, name, region, distance_km, elevation_gain_m, peak_elevation_m, path,
  elevation_profile, trailhead, shape, osm_ref, source, state
)
select
  (r->>'id')::uuid,
  left(r->>'name', 120),
  left(r->>'region', 120),
  (r->>'distance_km')::numeric,
  (r->>'elevation_gain_m')::integer,
  -- Below sea level (Death Valley) has no peak the table allows: leave it blank.
  case when (r->>'peak_elevation_m')::integer >= 0 then (r->>'peak_elevation_m')::integer end,
  st_setsrid(st_geomfromgeojson(jsonb_build_object('type', 'LineString', 'coordinates', r->'path')::text), 4326)::geography,
  coalesce(r->'elevation_profile', '[]'::jsonb),
  st_setsrid(st_makepoint((r->'trailhead'->>0)::float8, (r->'trailhead'->>1)::float8), 4326)::geography,
  nullif(r->>'shape', ''),
  r->>'osm_ref',
  'catalog',
  r->>'state'
from jsonb_array_elements(%s::jsonb) r
-- Higher than Denali means bad elevation data; its climb can't be trusted either.
where coalesce((r->>'peak_elevation_m')::integer, 0) <= 6200
on conflict (id) do update set
  name = excluded.name, region = excluded.region, distance_km = excluded.distance_km,
  elevation_gain_m = excluded.elevation_gain_m, peak_elevation_m = excluded.peak_elevation_m,
  path = excluded.path, elevation_profile = excluded.elevation_profile, trailhead = excluded.trailhead,
  shape = excluded.shape, osm_ref = excluded.osm_ref, state = excluded.state, updated_at = now()
where public.trails.source = 'catalog'
"""

# A bulk row that repeats a curated trail goes, unless someone already hiked or ranked it.
DROP_CURATED_TWINS = """
delete from public.trails b
using public.trails c
where b.source = 'catalog' and b.state is not null
  and c.source = 'catalog' and c.state is null
  and st_dwithin(b.trailhead, c.trailhead, 3000)
  and similarity(lower(b.name), lower(c.name)) > 0.45
  and not exists (select 1 from public.hike_logs l where l.trail_id = b.id)
  and not exists (select 1 from public.trail_rankings r where r.trail_id = b.id)
"""


def files(args):
    for arg in args:
        if os.path.isdir(arg):
            yield from sorted(glob.glob(os.path.join(arg, "*.ndjson")))
        else:
            yield arg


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


def rescore(conn, states):
    """New trails have no search score until this runs."""
    ready = conn.execute("select to_regprocedure('apex_private.rebuild_trail_search(text)') is not null").fetchone()[0]
    conn.commit()
    if not ready:
        return
    for state in states:
        # Inside each transaction, because a pooler may give the next one another session.
        conn.execute("set local statement_timeout = 0")
        n = conn.execute("select apex_private.rebuild_trail_search(%s)", (state,)).fetchone()[0]
        conn.commit()
        print(f"scored {state}: {n}", flush=True)


def main():
    url = os.environ.get("APEX_DB_URL")
    if not url:
        sys.exit("Set APEX_DB_URL in your shell first (Supabase dashboard -> Connect).")
    total = 0
    states = set()
    with connect(url) as conn:
        for path in files(sys.argv[1:]):
            rows = [line for line in open(path) if line.strip()]
            for i in range(0, len(rows), BATCH):
                batch = "[" + ",".join(rows[i: i + BATCH]) + "]"
                with conn.cursor() as cur:
                    cur.execute(UPSERT, (batch,))
                conn.commit()
            total += len(rows)
            states |= {json.loads(line).get("state") for line in rows} - {None, ""}
            print(f"{os.path.basename(path)}: {len(rows)} trails", flush=True)
        with conn.cursor() as cur:
            cur.execute(DROP_CURATED_TWINS)
            print(f"removed {cur.rowcount} repeats of curated trails")
            cur.execute(
                "select coalesce(state, 'curated'), count(*) from public.trails "
                "where source = 'catalog' group by 1 order by 2 desc"
            )
            counts = cur.fetchall()
        conn.commit()
        rescore(conn, sorted(states))
    print(f"loaded {total} rows")
    print(", ".join(f"{state} {n}" for state, n in counts))


if __name__ == "__main__":
    main()
