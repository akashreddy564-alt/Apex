import json,re,glob,collections,sys
ROAD=r'(road|rd|street|st|avenue|ave|boulevard|blvd|highway|hwy|parkway|pkwy|drive|dr|lane|ln|pike|turnpike|expressway|freeway|route)'
# The name itself says road, not trail.
ISROAD=re.compile(r'^((national )?(forest|park|fire|county|state|us|u\.s\.|logging|farm to market|ranch) *(service |development |access )*(road|rd|route|highway|hwy)s?\b(?!.*\b(trail|path|loop|hike|greenway)\b)|nfs?r *\d|nfd ?\d|fsr ?\d|fr[ -]?\d+$|cr[ -]?\d+$)',re.I)
SIDE=re.compile(r'\b(side ?path|sidewalk|bike lanes?|bike route|protected bike|cycle ?track|buffered|shoulder)\b',re.I)
MULTI=re.compile(r'\b(shared[ -]use path|multi-?use path|mup|sup|tunnel)\b',re.I)
HIGHWAY=re.compile(r'\b(highway|hwy|(us|sr|i|fm|route|rt|interstate)[ -]?\d+|\d+(st|nd|rd|th) (street|avenue|ave))\b',re.I)
FSNUM=re.compile(r'^fs ?\d',re.I)
NAMED=re.compile(r'\b'+ROAD+r'\.?( (north|south|east|west|n|s|e|w))?( (multi-?use|shared-?use|mixed-?use|bike|bicycle|side|recreation|recreational|pedestrian|walking|urban))*( (trail|path|pathway|bikeway|greenway|walkway|sidepath|connector|spur|extension|bike path|mup|sup))*$',re.I)
NATURE=re.compile(r'\b(river|lake|creek|beach|rail|railroad|canal|riverwalk|riverfront|lakefront|waterfront|nature|bay|ocean|falls|canyon|gulch|mountain|ridge|preserve|park|historic|heritage|old|boardwalk|shore|harbor|levee|towpath|bayou|pond|forest|woods|wilderness|island|coast|coastal|promenade|esplanade|seawall|embarcadero|strand|boardwalks|ocean ?front|bayfront|bayshore|harborwalk|bluff|cliff|scenic|dam|marsh|wetlands?|refuge|canalway|greenbelt|hook|bridge|towpath|ruston way)\b',re.I)
PAVED={'asphalt','concrete','paved','concrete:plates','paving_stones','chipseal'}
SOFT={'dirt','ground','gravel','fine_gravel','unpaved','earth','grass','wood','compacted','sand','rock','woodchips','pebblestone','stone','mud','boardwalk'}
MANUAL={'Rogers Bridge Trail':'GA'}
SOFTER={('NY','Niagara Scenic Parkway Trail'),('NY','Shore Road Greenway'),
        ('AK','Homer Spit Trail'),('MN','Minnehaha Parkway Walking Trail'),('MN','Cedar Lake Parkway Walking Trail'),
        ('MN','West River Parkway Trail'),('MN','William Berry Parkway Walking Trail'),('MN','Kenwood Trail'),('MN','Indian Mounds Trail'),('WI','Old Plank Road Trail')}
def verdict(r,st):
    id,name,ref,gain,km,L,on,b30,b45,same,svc,ft,roads,cls,surf=r
    if ref.startswith('park/') : return None,''
    hard=soft=path=0
    for (hw,fw,s,cy,bi),sh in surf:
        if s in SOFT: soft+=sh
        elif s in PAVED: hard+=sh
        if hw=='path' and s not in PAVED or hw in('track','bridleway','steps'): path+=sh
    wild=soft>=.5 or (hard<.2 and path>=.6)
    steep=(gain or 0)/max(km or .1,.1)>=60
    if name in MANUAL and MANUAL[name]==st: return 'road','owner'
    if (st,name) in SOFTER: return 'roadside','beside a road, on the water'
    if ISROAD.search(name): return 'road','named as a road'
    if SIDE.search(name) and not wild: return 'road','sidepath or bike lane by name'
    named=bool(NAMED.search(name)) and not re.search(r'\b(fire|old|historic|logging|wagon|carriage|haul|mine|mining|toll|railroad|service|ranch|jeep) (road|rd|street|highway|hwy|pike|route)',name,re.I)
    if MULTI.search(name) and b30>=.5 and not wild: return ('road' if not NATURE.search(MULTI.sub('',name)) or named else 'roadside'),'sidepath or bike lane by name'
    if FSNUM.search(name): return 'roadside','forest road number'
    if on>=.6 and not wild and not steep and NAMED.search(name): return 'road','on a road, road name'
    if on>=.75 and not wild and not steep: return ('road' if (on>=.9 or km<8) and not ref.startswith('relation/') else 'roadside'),'on a road'
    if same>=.5 and b30>=.5 and named and not wild: return 'road','beside its own road'
    if same>=.5 and b30>=.85 and named: return 'road','beside its own road, unpaved'
    # A signed hiking route on a footpath near a parkway is still a hike (the Long Path).
    top=surf[0][0] if surf else [None]*5
    if ref.startswith('relation/') and top[0] in ('path','footway') and top[1]!='sidewalk' and top[2] not in PAVED and not named: return None,''
    if b30>=.85 and not wild and not steep:
        if NATURE.search(name): return 'roadside','beside a road'
        # Only the map says so: Seattle's Alki Trail runs beside a road too. Listed last, not hidden.
        return ('road' if same>=.5 or named or HIGHWAY.search(name) else 'roadside'),'beside a road'
    if named and b30>=.6 and not wild: return 'road','road name, beside a road'
    if b30>=.6 and not wild and not steep: return 'roadside','partly beside a road'
    return None,''
if __name__=='__main__':
    out=[];tot=collections.Counter();why=collections.Counter()
    for f in sorted(glob.glob('out/??.ndjson')):
        st=f[4:6]
        for l in open(f):
            r=json.loads(l); v,w=verdict(r,st); tot['all']+=1
            if v: out.append((v,w,st,r)); tot[v]+=1; why[(v,w)]+=1
    print(tot); [print(k,n) for k,n in why.most_common()]
    # Well-known trails are never marked 'roadside': the load skips them, since only the
    # database knows them. Read any well-known 'road' by hand (Dec 25: two, both roads).
    json.dump([(v,w,st,r[0],r[1],r[2]) for v,w,st,r in out],open('verdicts.json','w'))
    import random; random.seed(int(sys.argv[1]) if len(sys.argv)>1 else 1)
    for key in why:
        g=[o for o in out if (o[0],o[1])==key]
        print('\n##',key)
        for v,w,st,r in random.sample(g,min(len(g),16)): print(f"  {st} {r[1][:52]:52} {r[4]}km g{r[3]} on{r[6]:.2f} b{r[7]:.2f} same{r[9]:.2f}",r[12][:1],[s[0][:3] for s in r[14][:1]])
