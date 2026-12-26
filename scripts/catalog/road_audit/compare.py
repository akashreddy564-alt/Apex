"""Roads near the catalog's trails in one state extract, and how much of each
trail runs on or beside one. Reads local files only."""
import sys, json, re, time, math
import numpy as np, shapely, osmium
from shapely import STRtree

pbf, trails_path, out_path = sys.argv[1:4]
t0 = time.time()
ROAD = {'motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street',
        'motorway_link','trunk_link','primary_link','secondary_link','tertiary_link','road'}
MINOR = {'service','track'}
FOOT = {'path','footway','cycleway','bridleway','steps','pedestrian'}

def decode(s):
    pts=[]; i=0; lat=lon=0
    while i < len(s):
        for k in (0,1):
            shift=res=0
            while True:
                b=ord(s[i])-63; i+=1
                res|=(b&31)<<shift; shift+=5
                if b<32: break
            d=~(res>>1) if res&1 else res>>1
            if k==0: lat+=d
            else: lon+=d
        pts.append((lon/1e5,lat/1e5))
    return pts

trails=json.load(open(trails_path))
lines=[decode(t[5]) if t[5] else [] for t in trails]
keep=[i for i,l in enumerate(lines) if len(l)>1]
# Local metres: one longitude scale per trail; roads are projected with a scale per 0.5 degree band.
geo=[shapely.LineString(lines[i]) for i in keep]
near=STRtree([g.buffer(0.0007) for g in geo])

fab=osmium.geom.WKBFactory()
want_rel_ways={}
cols={'kind':[],'name':[],'ref':[],'tags':[]}; geoms=[]
buf=[]; meta=[]
def flush():
    if not buf: return
    g=shapely.from_wkb(np.array(buf,dtype=object))
    hit=np.unique(near.query(g,predicate='intersects')[0])
    for h in hit:
        geoms.append(g[h]); m=meta[h]
        cols['kind'].append(m[0]); cols['name'].append(m[1]); cols['tags'].append(m[2]); cols['ref'].append(m[3])
    buf.clear(); meta.clear()

track=osmium.IdTracker()
hw=osmium.filter.TagFilter(*[('highway',v) for v in ROAD|MINOR|FOOT])
n=0
fp=osmium.FileProcessor(pbf,osmium.osm.WAY).with_filter(hw)
for w in fp:
    track.add_references(w); track.add_way(w.id); n+=1
print('ways',n,round(time.time()-t0),flush=True)
class H(osmium.SimpleHandler):
    def way(self,w):
        t=w.tags; k=t.get('highway')
        try: wkb=fab.create_linestring(w)
        except Exception:
            self.bad=getattr(self,'bad',0)+1; return
        extra=(t.get('footway'),t.get('surface'),t.get('is_sidepath') or t.get('cycleway') or t.get('path'),t.get('bicycle'),t.get('foot'),t.get('sac_scale') or t.get('trail_visibility'))
        buf.append(bytes.fromhex(wkb) if isinstance(wkb,str) else wkb); meta.append((k,t.get('name') or t.get('ref') or '',extra,w.id))
        if len(buf)>=100000: flush()
import os
big=os.path.getsize(pbf)>450e6
if big and os.path.exists('nodes.idx'): os.remove('nodes.idx')
idx=osmium.index.create_map('sparse_file_array,nodes.idx' if big else 'sparse_mem_array')
loc=osmium.NodeLocationsForWays(idx); loc.ignore_errors()
h=H()
osmium.apply(osmium.io.Reader(pbf,osmium.osm.NODE|osmium.osm.WAY),track.id_filter(),loc,hw,h)
flush()
assert geoms, 'no roads read'
print('near ways',len(geoms),'bad',getattr(h,'bad',0),round(time.time()-t0),flush=True)

kind=np.array(cols['kind']); names=np.array(cols['name'],dtype=object)
road_i=np.flatnonzero(np.isin(kind,list(ROAD)))
minor_i=np.flatnonzero(np.isin(kind,list(MINOR)))
foot_i=np.flatnonzero(np.isin(kind,list(FOOT)))
G=np.array(geoms,dtype=object)

def segs(idx):
    """Every segment of these ways: ends and the way it came from."""
    if len(idx)==0: return np.zeros((0,2)),np.zeros((0,2)),np.zeros(0,int)
    c,who=shapely.get_coordinates(G[idx],return_index=True)
    same=who[1:]==who[:-1]
    return c[:-1][same],c[1:][same],idx[who[:-1][same]]
sets={k:segs(v) for k,v in (('road',road_i),('minor',minor_i),('foot',foot_i))}
trees={k:STRtree(shapely.linestrings(np.stack([a,b],1))) if len(a) else None for k,(a,b,_) in sets.items()}

def sample(line,step=20):
    p=np.array(line); kx=111320*math.cos(math.radians(p[:,1].mean())); ky=110540
    q=p*[kx,ky]; d=np.hypot(*np.diff(q,axis=0).T); cum=np.r_[0,np.cumsum(d)]
    if cum[-1]<=0: return None
    s=np.arange(step/2,cum[-1],step)
    if len(s)==0: s=np.array([cum[-1]/2])
    if len(s)>3000: s=np.linspace(0,cum[-1],3000)
    x=np.interp(s,cum,q[:,0]); y=np.interp(s,cum,q[:,1])
    j=np.clip(np.searchsorted(cum,s)-1,0,len(d)-1); v=np.diff(q,axis=0)[j]; 
    return np.c_[x,y],v/np.maximum(np.hypot(*v.T),1e-9)[:,None],kx,ky,cum[-1]

def nearest(which,P,V,kx,ky,r):
    """For each sample: distance to the nearest segment that runs the same way, and which way it is."""
    a,b,who=sets[which]; best=np.full(len(P),np.inf); own=np.full(len(P),-1); anyd=np.full(len(P),np.inf)
    if trees[which] is None: return best,own,anyd
    deg=P/[kx,ky]; ex=r/kx; ey=r/ky
    bi,si=trees[which].query(shapely.box(deg[:,0]-ex,deg[:,1]-ey,deg[:,0]+ex,deg[:,1]+ey))
    if len(bi)==0: return best,own,anyd
    A=a[si]*[kx,ky]; B=b[si]*[kx,ky]; D=B-A; L=np.maximum((D**2).sum(1),1e-9)
    t=np.clip(((P[bi]-A)*D).sum(1)/L,0,1); dist=np.hypot(*(P[bi]-(A+t[:,None]*D)).T)
    par=np.abs((D*V[bi]).sum(1))/np.sqrt(L)
    np.minimum.at(anyd,bi,dist)
    ok=(par>0.86)&(dist<=r); o=np.lexsort((-dist[ok],bi[ok])); bb=bi[ok][o]
    best[bb]=dist[ok][o]; own[bb]=who[si[ok][o]]
    return best,own,anyd
STOP=set('the of at to and trail trails path pathway multi use multiuse shared side sidepath sidewalk greenway bikeway bike walk walking north south east west n s e w connector loop old new county state'.split())
def words(s):
    s=s.lower().replace('.',''); s=re.sub(r"[^a-z0-9]+",' ',s)
    ab={'rd':'road','st':'street','ave':'avenue','blvd':'boulevard','dr':'drive','pkwy':'parkway','hwy':'highway','ln':'lane','ct':'court','pl':'place','cir':'circle'}
    return [ab.get(w,w) for w in s.split()]
TYPES=set('road street avenue boulevard drive parkway highway lane court place circle way pike turnpike route freeway expressway terrace'.split())
def core(s): return [w for w in words(s) if w not in STOP and w not in TYPES]

with open(out_path,'w') as f:
    for i in keep:
        t=trails[i]; smp=sample(lines[i])
        if smp is None: continue
        P,V,kx,ky,L=smp
        rd,ro,_=nearest('road',P,V,kx,ky,45)
        md,mo,_=nearest('minor',P,V,kx,ky,12)
        fd,fo,_=nearest('foot',P,V,kx,ky,12)
        on=(rd<7)&((fd>rd+1)|~np.isfinite(fd))
        beside=(rd<=30)
        by={}
        for w in ro[rd<=45]:
            by[names[w]]=by.get(names[w],0)+1
        top=sorted(by.items(),key=lambda x:-x[1])[:4]
        ct=core(t[1]); 
        same=sum(c for nme,c in by.items() if nme and core(nme) and set(core(nme))<=set(ct))/len(P)
        cls={}
        for w in ro[rd<=30]: cls[kind[w]]=cls.get(kind[w],0)+1
        tg={}
        for w in fo[np.isfinite(fd)]:
            k=(kind[w],)+cols['tags'][w][:4]; tg[k]=tg.get(k,0)+1
        ft=sorted(tg.items(),key=lambda x:-x[1])[:3]
        r=lambda x: round(float(x),3)
        f.write(json.dumps([t[0],t[1],t[2],t[3],t[4],r(L),r(on.mean()),r(beside.mean()),r((rd<=45).mean()),r(same),
            r(((md<8)&((fd>md+1)|~np.isfinite(fd))).mean()),r(np.isfinite(fd).mean()),
            [[a,r(c/len(P))] for a,c in top],{k:r(c/len(P)) for k,c in cls.items()},[[list(a),r(c/len(P))] for a,c in ft]])+'\n')
print('done',len(keep),round(time.time()-t0),flush=True)
