"""Load place data (places.py) into Supabase and score every catalog trail.

Usage: APEX_DB_URL=postgresql://... python -I load_places.py <notable.ndjson> <features.ndjson> <waterfalls.ndjson>

APEX_DB_URL is the project's direct or session pooler connection string
(Supabase dashboard -> Connect). Set it in your own shell; this script never
prints it. Migration 050 must be applied first. Rows upsert by id, so a rerun
updates instead of duplicating and gives the same scores. Trails themselves are
never edited.
"""

import os
import sys

import psycopg

BATCH = 400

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

# Only GNIS rows come with a state, so every other point takes its nearest one's.
FILL_STATE = """
update apex_private.{table} p set state = (
  select g.state from apex_private.feature_points g
  where g.id like 'gnis/%' order by g.point <-> p.point limit 1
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


def load(conn, sql, path):
    with open(path, encoding="utf-8") as f:
        rows = [line for line in f if line.strip()]
    for i in range(0, len(rows), BATCH):
        conn.execute(sql, ("[" + ",".join(rows[i: i + BATCH]) + "]",))
        conn.commit()
    print(f"{os.path.basename(path)}: {len(rows)} places", flush=True)


def main():
    url = os.environ.get("APEX_DB_URL")
    if not url:
        sys.exit("Set APEX_DB_URL in your shell first (Supabase dashboard -> Connect).")
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    with psycopg.connect(url, autocommit=False) as conn:
        conn.execute("set statement_timeout = 0")
        conn.commit()
        load(conn, NOTABLE, sys.argv[1])
        for path in sys.argv[2:]:
            load(conn, FEATURES, path)
        for table in ("feature_points", "notable_places"):
            conn.execute(FILL_STATE.format(table=table))
            conn.commit()
        conn.execute("analyze apex_private.notable_places")
        conn.execute("analyze apex_private.feature_points")
        conn.commit()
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
