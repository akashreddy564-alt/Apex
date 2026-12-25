"""Writes 064 from verdicts.json: ids as 8-hex prefixes, checked by md5 as they load."""
import json,glob,hashlib,textwrap,collections
R='/Users/akash/Apex/.claude/worktrees/real-trails/'
ids=[t[0] for f in glob.glob('trails/*.json') for t in json.load(open(f))]
n=collections.Counter(i[:8] for i in ids)
v={x[3]:x[0] for x in json.load(open('verdicts.json'))}
clash=[i for i in v if n[i[:8]]>1]
print('files',len(glob.glob('out/??.ndjson')),'ids',len(ids),'listed',len(v),collections.Counter(v.values()),'clashing prefixes',clash)
for c in clash: del v[c]
# Counted as well known, but read by hand (Dec 25) and mostly along a road:
# Stone Mountain Trail (Atlanta to the park), Mountain to River, Glimps of Golf
# Courses, the California Mission and Double Cross stages, American Discovery
# Trail road stages, Dragoon, Stephens Creek, Pioneer (NV), Gull Lake, Mt.
# Crested Butte Rec Path.
FAMOUS='a38bc2ef db3d3dc1 c727e0cf 7e8d83d0 cd6ee4b3 71320fc2 15dea5ec d680a95c 95d03b28 6e4bac5c 5c836f0f 2dae62b0 df276c7c a3b62b32 f66f6a4b cb5fd41d 225b5d49 243bc7b6 5ece7676 7aa5fc34 be04d724 9a757288'.split()
have={i[:8]:x for i,x in v.items()}; assert all(have.get(f)=='roadside' for f in FAMOUS)
out=[]
for verdict,famous in (('road',True),('roadside',False),('roadside',True)):
    p=sorted(i[:8] for i,x in v.items() if x==verdict and (verdict=='road' or (i[:8] in FAMOUS)==famous)); s=''.join(p)
    out.append((verdict,len(p),hashlib.md5(s.encode()).hexdigest(),s,str(famous).lower()))
sql='''-- The result of the road audit (scripts/catalog/road_audit): the first 8
-- characters of each trail's id, one after another. No other catalog trail
-- starts with the same 8. The checksum stops a damaged copy from loading.
-- Hand-picked trails are left alone. A well-known trail is only touched by a list
-- marked true, read by hand: two roads (County Road 125, I-205), and 22 that
-- mostly follow a road.
-- Safe to run again.
do $$
declare
  list record;
begin
  set local enable_seqscan = off;
  for list in select * from (values
%s
  ) v(verdict, famous, ids, sum) loop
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
      and (list.famous or s.well_known is not true)
    on conflict (trail_id) do update set verdict = excluded.verdict;
  end loop;
  -- What rebuild_trail_search() gives these from now on.
  update apex_private.trail_search s set clutter = true, well_known = false,
    base_score = s.base_score - case when s.clutter then 0 else 1 end
  from apex_private.trail_audit a
  where a.trail_id = s.trail_id and a.verdict = 'roadside' and (s.well_known or not s.clutter);
end;
$$;
''' % ',\n'.join("    ('%s', %s, '\n%s', '%s')"%(a,f,'\n'.join(textwrap.wrap(s,96)),m) for a,_,m,s,f in out)
open(R+'supabase/migrations/064_road_audit_list.sql','w').write(sql); print(len(sql),[o[:3] for o in out])
