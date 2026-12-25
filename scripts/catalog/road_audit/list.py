"""Writes 064 from verdicts.json: ids as 8-hex prefixes, checked by md5 as they load."""
import json,glob,hashlib,textwrap,collections
R='/Users/akash/Apex/.claude/worktrees/real-trails/'
ids=[t[0] for f in glob.glob('trails/*.json') for t in json.load(open(f))]
n=collections.Counter(i[:8] for i in ids)
v={x[3]:x[0] for x in json.load(open('verdicts.json'))}
clash=[i for i in v if n[i[:8]]>1]
print('files',len(glob.glob('out/??.ndjson')),'ids',len(ids),'listed',len(v),collections.Counter(v.values()),'clashing prefixes',clash)
for c in clash: del v[c]
out=[]
for verdict in ('road','roadside'):
    p=sorted(i[:8] for i,x in v.items() if x==verdict); s=''.join(p)
    out.append((verdict,len(p),hashlib.md5(s.encode()).hexdigest(),s))
sql='''-- The result of the road audit (scripts/catalog/road_audit): the first 8
-- characters of each trail's id, one after another. No other catalog trail
-- starts with the same 8. The checksum stops a damaged copy from loading.
-- Hand-picked trails are left alone, and a well-known trail is never pushed down.
-- The two well-known ones hidden here are roads: County Road 125 and I-205.
-- Safe to run again.
do $$
declare
  list record;
begin
  set local enable_seqscan = off;
  for list in select * from (values
%s
  ) v(verdict, ids, sum) loop
    if md5(regexp_replace(list.ids, '\\s', '', 'g')) <> list.sum then
      raise exception 'the %% list is damaged', list.verdict;
    end if;
    insert into apex_private.trail_audit (trail_id, verdict)
    select t.id, list.verdict
    from regexp_matches(regexp_replace(list.ids, '\\s', '', 'g'), '.{8}', 'g') m
    -- A range, one id at a time, so the primary key answers it.
    cross join lateral (
      select r.id, r.source, r.state from public.trails r
      where r.id >= (m[1] || '-0000-0000-0000-000000000000')::uuid
        and r.id <= (m[1] || '-ffff-ffff-ffff-ffffffffffff')::uuid
      offset 0
    ) t
    left join apex_private.trail_search s on s.trail_id = t.id
    where t.source = 'catalog' and t.state is not null
      and (list.verdict = 'road' or s.well_known is not true)
    on conflict (trail_id) do update set verdict = excluded.verdict;
  end loop;
  -- What rebuild_trail_search() gives these from now on.
  update apex_private.trail_search s set clutter = true, base_score = s.base_score - 1
  from apex_private.trail_audit a
  where a.trail_id = s.trail_id and a.verdict = 'roadside' and not s.clutter;
end;
$$;
''' % ',\n'.join("    ('%s', '\n%s', '%s')"%(a,'\n'.join(textwrap.wrap(s,96)),m) for a,_,m,s in out)
open(R+'supabase/migrations/064_road_audit_list.sql','w').write(sql); print(len(sql),[o[:3] for o in out])
