"""Place data for trail search: GNIS features and notable Wikidata places.

Usage:
  python3 -I places.py features <DomesticNames_National.txt> <features.ndjson>
  python3 -I places.py notable <notable.ndjson> --cache <dir> --features <features.ndjson>
                               [--only-tile "lon,lat"]
  python3 -I places.py waterfalls <overpass.json>... <waterfalls.ndjson>
  python3 -I places.py grades <overpass.json>... <graded.ndjson>
  python3 -I places.py locate <DomesticNames_National.txt> <in.ndjson>... --out-dir <dir>

features: waterfalls, summits and lakes from the USGS GNIS file (50 states and DC).
notable: places with an English Wikipedia article, from the Wikidata query service,
fetched in 2 degree tiles (those holding a GNIS feature). Each tile is cached in --cache as it finishes, so a rerun
resumes. waterfalls: waterfall points from saved OpenStreetMap (Overpass) JSON files;
it reads files only. grades: the paths mappers graded alpine (sac_scale 4 to 6) from saved
Overpass JSON files, with their lines; files only too. locate: gives each place or waterfall the state of the nearest
GNIS point of any class and drops those too far from one (abroad, or out at sea); it
writes a file of the same name in --out-dir. Standard library only.
"""

import argparse
import csv
import http.client
import json
import math
import os
import re
import socket
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ENDPOINT = "https://query.wikidata.org/sparql"
API = "https://www.wikidata.org/w/api.php"
USER_AGENT = "trail-catalog-research/0.1"
PAUSE = 5  # seconds between requests
MAX_RETRY_AFTER = 600  # longest Retry-After honoured after a 429; longer stops the run
HTTP_TIMEOUT = 70  # Wikidata cuts a query off at 60 s
MIN_TILE = 0.25  # a tile this small that still times out is a real failure

# Wikidata id -> (our type name, a word its English label must contain)
TYPES = {
    "Q34038": ("waterfall", "waterfall"),
    "Q8502": ("mountain", "mountain"),
    "Q23397": ("lake", "lake"),
    "Q150784": ("canyon", "canyon"),
    "Q40080": ("beach", "beach"),
    "Q628179": ("trail", "trail"),
    "Q22698": ("park", "park"),
    "Q473972": ("protected_area", "protected"),
    "Q43501": ("zoo", "zoo"),
    "Q2281788": ("aquarium", "aquarium"),
    "Q194195": ("amusement_park", "amusement"),
    "Q167346": ("botanical_garden", "botanical"),
    "Q33506": ("museum", "museum"),
    "Q174782": ("square", "square"),
}
EXCLUDED = {"zoo", "aquarium", "amusement_park", "botanical_garden", "museum", "square"}
# First match wins.
KIND_ORDER = [("waterfall", "waterfall"), ("mountain", "peak"), ("canyon", "canyon"),
              ("beach", "beach"), ("trail", "trail"), ("lake", "lake"),
              ("park", "park"), ("protected_area", "park")]

GNIS_KINDS = {"Falls": "waterfall", "Summit": "summit", "Lake": "lake"}
STATES = {
    "Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR", "California": "CA",
    "Colorado": "CO", "Connecticut": "CT", "Delaware": "DE", "District of Columbia": "DC",
    "Florida": "FL", "Georgia": "GA", "Hawaii": "HI", "Idaho": "ID", "Illinois": "IL",
    "Indiana": "IN", "Iowa": "IA", "Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA",
    "Maine": "ME", "Maryland": "MD", "Massachusetts": "MA", "Michigan": "MI", "Minnesota": "MN",
    "Mississippi": "MS", "Missouri": "MO", "Montana": "MT", "Nebraska": "NE", "Nevada": "NV",
    "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY",
    "North Carolina": "NC", "North Dakota": "ND", "Ohio": "OH", "Oklahoma": "OK", "Oregon": "OR",
    "Pennsylvania": "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD",
    "Tennessee": "TN", "Texas": "TX", "Utah": "UT", "Vermont": "VT", "Virginia": "VA",
    "Washington": "WA", "West Virginia": "WV", "Wisconsin": "WI", "Wyoming": "WY",
}


# ---- names and kinds -------------------------------------------------------

def clean(title):
    """Drop a disambiguating bracket or place suffix: 'Twin Falls (Washington)' -> 'Twin Falls'."""
    title = re.sub(r"\s*\([^)]*\)\s*$", "", title)
    return title.split(",")[0].strip()


def kind(types):
    """Our kind for a set of type names, or None. An excluded type beats any included one."""
    if types & EXCLUDED:
        return None
    for name, k in KIND_ORDER:
        if name in types:
            return k
    return None


# ---- GNIS ------------------------------------------------------------------

def located(row):
    """(state, lon, lat) of a GNIS row in the 50 states and DC, or None."""
    state = STATES.get(row.get("state_name"))
    if not state:
        return None
    try:
        lat, lon = float(row["prim_lat_dec"]), float(row["prim_long_dec"])
    except (KeyError, ValueError):
        return None
    if lat == 0 and lon == 0:
        return None
    # GNIS writes some Aleutian longitudes past the date line (-182.6): wrap them.
    if lon < -180:
        lon = round(lon + 360, 7)
    elif lon > 180:
        lon = round(lon - 360, 7)
    if not (-180 <= lon <= 180 and -90 <= lat <= 90):
        return None
    return state, lon, lat


def feature(row):
    k = GNIS_KINDS.get(row.get("feature_class"))
    place = located(row)
    if not k or not place:
        return None
    state, lon, lat = place
    return {"id": "gnis/" + row["feature_id"], "name": row["feature_name"], "kind": k,
            "state": state, "lon": lon, "lat": lat}


def gnis_rows(src):
    # utf-8-sig drops the byte order mark; QUOTE_NONE because names can hold quote marks.
    with open(src, encoding="utf-8-sig", newline="") as f:
        yield from csv.DictReader(f, delimiter="|", quoting=csv.QUOTE_NONE)


def run_features(src, out):
    counts = {}
    with open(out, "w", encoding="utf-8") as w:
        for row in gnis_rows(src):
            item = feature(row)
            if item:
                w.write(json.dumps(item, ensure_ascii=False) + "\n")
                counts[item["kind"]] = counts.get(item["kind"], 0) + 1
    print(counts)


# ---- which state a point is in ----------------------------------------------

CELL = 0.1  # degrees
EARTH_M = 6_371_000
# Every US place on land is nearer than this to a GNIS point. Channel Islands National
# Park isn't (its point is in open water, 33.5 km out), but a limit that kept it would
# let in Mount Logan and Vancouver. Some places just over a border still get in.
LIMIT_M = 20_000


def _cell(lon, lat):
    return math.floor(lon / CELL), math.floor(lat / CELL)


def _metres(lon1, lat1, lon2, lat2):
    a, b = math.radians(lat1), math.radians(lat2)
    h = (math.sin((b - a) / 2) ** 2
         + math.cos(a) * math.cos(b) * math.sin(math.radians(lon2 - lon1) / 2) ** 2)
    return 2 * EARTH_M * math.asin(math.sqrt(h))


def state_grid(src):
    """Every GNIS point in the states and DC, of any class, by grid cell."""
    grid = {}
    for row in gnis_rows(src):
        place = located(row)
        if place:
            state, lon, lat = place
            grid.setdefault(_cell(lon, lat), []).append((lon, lat, state))
    return grid


def nearest(grid, lon, lat, limit_m):
    """(metres, state) of the nearest point within limit_m, or None."""
    reach = math.degrees(limit_m / EARTH_M)
    # A degree of longitude is shortest at the end of the reach nearest a pole.
    wide = reach / max(math.cos(math.radians(min(abs(lat) + reach, 89))), 0.01)
    x0, y0 = _cell(lon - wide, lat - reach)
    x1, y1 = _cell(lon + wide, lat + reach)
    around = round(360 / CELL)
    best = None
    for x in range(x0, x1 + 1):
        x = (x + around // 2) % around - around // 2  # past the date line
        for y in range(y0, y1 + 1):
            for plon, plat, state in grid.get((x, y), ()):
                m = _metres(lon, lat, plon, plat)
                if m <= limit_m and (best is None or m < best[0]):
                    best = (m, state)
    return best


def run_locate(src, paths, out_dir, limit_m=LIMIT_M):
    outs = [os.path.join(out_dir, os.path.basename(p)) for p in paths]
    if len(set(outs)) < len(outs) or {os.path.realpath(p) for p in paths} & {os.path.realpath(o) for o in outs}:
        sys.exit("--out-dir would overwrite an input, or two inputs share a name.")
    os.makedirs(out_dir, exist_ok=True)
    grid = state_grid(src)
    for path, out in zip(paths, outs):
        kept = dropped = 0
        with open(path, encoding="utf-8") as f, open(out + ".tmp", "w", encoding="utf-8") as w:
            for line in f:
                row = json.loads(line)
                found = nearest(grid, row["lon"], row["lat"], limit_m)
                if found:
                    w.write(json.dumps({**row, "state": found[1]}, ensure_ascii=False) + "\n")
                    kept += 1
                else:
                    dropped += 1
        os.replace(out + ".tmp", out)
        print(f"{kept} rows written to {out}, {dropped} dropped")


# ---- Wikidata --------------------------------------------------------------

def tiles_from_features(path):
    """2 degree tiles (west, south, 2) holding at least one GNIS feature: this skips ocean and
    foreign land, and takes in Alaska's Aleutians past the date line (longitudes 172 to 178)."""
    found = set()
    with open(path, encoding="utf-8") as f:
        for line in f:
            r = json.loads(line)
            found.add((math.floor(r["lon"] / 2) * 2, math.floor(r["lat"] / 2) * 2, 2))
    return sorted(found)


def box_query(w, s, size):
    values = " ".join("wd:" + q for q in TYPES)
    return f"""SELECT ?item ?title ?coord ?sl ?t WHERE {{
  SERVICE wikibase:box {{
    ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:cornerSouthWest "Point({w} {s})"^^geo:wktLiteral .
    bd:serviceParam wikibase:cornerNorthEast "Point({w + size} {s + size})"^^geo:wktLiteral .
  }}
  ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title .
  ?item wikibase:sitelinks ?sl .
  VALUES ?t {{ {values} }}
  ?item wdt:P31/wdt:P279* ?t .
}}"""


class Timeout(Exception):
    """Wikidata's time limit, a cut-off reply or a truncated body: the tile is too big."""


_last_request = 0.0  # when the last request finished
_rate_limited = 0  # 429s in a row


def log(message):
    print(message, file=sys.stderr)


def _stop(why):
    sys.exit(why + " Everything fetched so far is cached: run the same command again to resume.")


def _send(req):
    """One request, paced from the end of the last one. Returns (status, headers, body);
    headers have lower-case names. A socket timeout or cut-off body raises Timeout."""
    global _last_request
    wait = _last_request + PAUSE - time.monotonic()
    if wait > 0:
        time.sleep(wait)
    try:
        with urllib.request.urlopen(req, timeout=HTTP_TIMEOUT) as r:
            return r.status, _lower(r.headers), r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        with e:
            return e.code, _lower(e.headers), e.read().decode("utf-8", "replace")
    except (socket.timeout, TimeoutError, http.client.HTTPException):
        raise Timeout()
    except (urllib.error.URLError, OSError, ValueError) as e:
        return 0, {}, str(e)  # connection trouble: retried like a bad reply
    finally:
        _last_request = time.monotonic()


def _lower(headers):
    return {k.lower(): v for k, v in headers.items()}


def _retry_after(headers):
    try:
        return max(0, int(headers.get("retry-after", "")))
    except ValueError:
        return 30


def _json_request(req, parse, splittable):
    """Send, retrying bad replies three times and waiting out 429s. parse(body) gives the
    result or raises; if splittable, a timeout or unparseable 200 raises Timeout instead."""
    global _rate_limited
    bad = 0
    while True:
        try:
            status, headers, body = _send(req)
        except Timeout:
            if splittable:
                raise
            status, headers, body = 0, {}, "timed out"
        if status == 429:
            _rate_limited += 1
            if _rate_limited >= 3:
                _stop("Wikidata answered 429 three times in a row.")
            wait = _retry_after(headers)
            if wait > MAX_RETRY_AFTER:
                _stop(f"Wikidata asked for a {wait}s wait (Retry-After).")
            log(f"429, waiting {wait}s")
            time.sleep(wait)
            continue
        _rate_limited = 0
        if splittable and (status == 504 or (status >= 500 and "timeout" in body.lower())):
            raise Timeout()
        if status == 200:
            try:
                return parse(body)
            except (ValueError, KeyError, TypeError):
                if splittable:
                    raise Timeout()
        bad += 1
        if bad >= 3:
            _stop(f"Wikidata gave a bad reply three times (HTTP {status}): {body[:200]!r}.")
        time.sleep(PAUSE * bad)


def sparql(query):
    """Bindings for a query. Raises Timeout when the tile is too big to answer in one go."""
    req = urllib.request.Request(
        ENDPOINT, data=("query=" + urllib.parse.quote(query)).encode(),
        headers={"User-Agent": USER_AGENT, "Accept": "application/sparql-results+json",
                 "Content-Type": "application/x-www-form-urlencoded"})
    return _json_request(req, lambda body: json.loads(body)["results"]["bindings"], True)


def _qid(uri):
    return uri.rsplit("/", 1)[-1]


def _compact(b):
    m = re.match(r"Point\((\S+) (\S+)\)", b["coord"]["value"])
    if not m:
        return None
    return {"qid": _qid(b["item"]["value"]), "title": b["title"]["value"], "lon": float(m.group(1)),
            "lat": float(m.group(2)), "sl": int(b["sl"]["value"]), "t": _qid(b["t"]["value"])}


def _write_atomic(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f)
    os.replace(tmp, path)


def _read(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _path(tile, cache):
    w, s, size = tile
    return os.path.join(cache, f"tile_{w}_{s}_{size}.json")


def children(tile):
    w, s, size = tile
    h = size / 2
    return [(w, s, h), (w + h, s, h), (w, s + h, h), (w + h, s + h, h)]


def fetch_tile(tile, cache):
    """Make sure this tile (or its four quarters, if it timed out) is cached.
    Returns the tiles that could not be fetched even at the smallest size."""
    path = _path(tile, cache)
    if os.path.exists(path):
        if _read(path).get("split"):
            return [t for c in children(tile) for t in fetch_tile(c, cache)]
        return []
    w, s, size = tile
    try:
        rows = [r for r in map(_compact, sparql(box_query(w, s, size))) if r]
    except Timeout:
        if size / 2 < MIN_TILE:
            log(f"tile {w},{s} ({size} deg) failed even at the smallest size")
            return [tile]  # not cached, so a rerun tries it again
        log(f"tile {w},{s} ({size} deg) timed out: splitting")
        _write_atomic(path, {"split": True})
        return [t for c in children(tile) for t in fetch_tile(c, cache)]
    _write_atomic(path, {"rows": rows})
    log(f"tile {w},{s} ({size} deg): {len(rows)} rows")
    return []


def tile_rows(tile, cache):
    path = _path(tile, cache)
    if not os.path.exists(path):
        return  # a failed tile: reported by fetch_tile
    data = _read(path)
    if data.get("split"):
        for c in children(tile):
            yield from tile_rows(c, cache)
    else:
        yield from data["rows"]


def collect(tile_list, cache):
    """Merge cached rows into one entry per item, in first-seen order."""
    by_qid = {}
    for tile in tile_list:
        for r in tile_rows(tile, cache):
            e = by_qid.setdefault(r["qid"], {"title": r["title"], "lon": r["lon"], "lat": r["lat"],
                                             "sl": r["sl"], "types": set()})
            e["types"].add(TYPES[r["t"]][0])
    out = []
    for qid, e in by_qid.items():
        k = kind(e["types"])
        if k:
            out.append({"qid": qid, "name": clean(e["title"]), "kind": k,
                        "lon": e["lon"], "lat": e["lat"], "languages": e["sl"]})
    return out


def check_labels():
    """Stop unless each type id still carries the label we expect."""
    url = API + "?action=wbgetentities&props=labels&languages=en&format=json&ids=" + "|".join(TYPES)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    entities = _json_request(req, lambda body: json.loads(body)["entities"], False)
    for qid, (name, word) in TYPES.items():
        label = entities.get(qid, {}).get("labels", {}).get("en", {}).get("value", "")
        if word not in label.lower():
            sys.exit(f"{qid} is labelled {label!r}, expected a label with {word!r}. Check the type ids.")
    log("type labels ok")


def run_notable(out, cache, features, only_tile):
    os.makedirs(cache, exist_ok=True)
    if only_tile:
        w, s = (int(v) for v in only_tile.split(","))
        todo = [(w, s, 2)]
    else:
        todo = tiles_from_features(features)
    check_labels()
    failed = []
    for tile in todo:
        failed += fetch_tile(tile, cache)
    items = collect(todo, cache)
    with open(out, "w", encoding="utf-8") as f:
        for i in items:
            f.write(json.dumps(i, ensure_ascii=False) + "\n")
    print(f"{len(items)} places written to {out}")
    if failed:
        sys.exit("Tiles that could not be fetched (west, south, size): "
                 + ", ".join(f"{w},{s},{z}" for w, s, z in failed)
                 + ". The output is missing them. Run the same command again to retry.")


# ---- OpenStreetMap waterfalls and path grades (saved Overpass JSON; no network) ---------------

def _tags(element, kind):
    """The tags of an OSM element of this kind with an id, or None for anything else."""
    if not isinstance(element, dict) or element.get("type") != kind or type(element.get("id")) is not int:
        return None
    tags = element.get("tags") or {}
    return tags if isinstance(tags, dict) else None


def _lon_lat(point):
    """[lon, lat] of an object that has both as real numbers on the globe, or None."""
    if not isinstance(point, dict):
        return None
    lon, lat = point.get("lon"), point.get("lat")
    # type() because a JSON true counts as a number to isinstance; a NaN fails the range test.
    if type(lon) not in (int, float) or type(lat) not in (int, float):
        return None
    return [lon, lat] if -180 <= lon <= 180 and -90 <= lat <= 90 else None


NOT_A_WATERFALL = re.compile(r"golf|water wheel|fountain", re.I)


def waterfall(element):
    """A features-shaped row for an OSM waterfall node, or None for man-made lookalikes."""
    tags, at = _tags(element, "node"), _lon_lat(element)
    if tags is None or at is None:
        return None
    name = tags.get("name", "")
    if not isinstance(name, str) or "man_made" in tags or tags.get("amenity") == "fountain" or NOT_A_WATERFALL.search(name):
        return None
    return {"id": "osm/%s" % element["id"], "name": name, "kind": "waterfall", "state": None,
            "lon": at[0], "lat": at[1]}


# sac_scale, the Swiss Alpine Club's path grades, as numbers. From 4 hands are needed;
# 1 to 3 are hiking and decide nothing, so they are left out.
GRADES = {"alpine_hiking": 4, "demanding_alpine_hiking": 5, "difficult_alpine_hiking": 6}


def graded(element):
    """{id, grade, line} for an OSM way graded 4 or harder, or None. One bad point drops the way."""
    scale = (_tags(element, "way") or {}).get("sac_scale")
    grade = GRADES.get(scale) if isinstance(scale, str) else None
    if not grade or not isinstance(element.get("geometry"), list):
        return None
    line = [_lon_lat(p) for p in element["geometry"]]
    if None in line or len({tuple(p) for p in line}) < 2:
        return None
    return {"id": "osm/%s" % element["id"], "grade": grade, "line": line}


def run_waterfalls(sources, out):
    return _from_overpass(sources, out, waterfall)


def run_grades(sources, out):
    return _from_overpass(sources, out, graded)


def _from_overpass(sources, out, convert):
    """Writes convert(element) for each element of the files, once per id."""
    seen, rows = set(), []
    for src in sources:
        with open(src, encoding="utf-8") as f:
            data = json.load(f)
        if "remark" in data:
            sys.exit(f"{src} has an Overpass remark, so the answer is partial: {data['remark']}")
        for e in data.get("elements", []):
            row = convert(e)
            if row and row["id"] not in seen:
                seen.add(row["id"])
                rows.append(row)
    with open(out, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    return rows


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    f = sub.add_parser("features")
    f.add_argument("src")
    f.add_argument("out")
    n = sub.add_parser("notable")
    n.add_argument("out")
    n.add_argument("--cache", required=True)
    n.add_argument("--features", help="features.ndjson: its places decide which tiles to fetch")
    n.add_argument("--only-tile", help='one 2 degree tile by its south-west corner, e.g. "-106,38"')
    w = sub.add_parser("waterfalls")
    w.add_argument("paths", nargs="+", help="saved Overpass JSON files, then the output file")
    g = sub.add_parser("grades")
    g.add_argument("paths", nargs="+", help="saved Overpass JSON files, then the output file")
    loc = sub.add_parser("locate")
    loc.add_argument("src", help="the GNIS file")
    loc.add_argument("paths", nargs="+", help="notable.ndjson, waterfalls.ndjson")
    loc.add_argument("--out-dir", required=True)
    a = ap.parse_args()
    if a.cmd == "features":
        run_features(a.src, a.out)
    elif a.cmd == "locate":
        run_locate(a.src, a.paths, a.out_dir)
    elif a.cmd == "grades":
        if len(a.paths) < 2:
            ap.error("grades needs at least one input and an output")
        rows = run_grades(a.paths[:-1], a.paths[-1])
        counts = ", ".join(f"{sum(1 for r in rows if r['grade'] == n)} of grade {n}" for n in range(4, 7))
        print(f"{len(rows)} graded paths ({counts}) written to {a.paths[-1]}")
    elif a.cmd == "waterfalls":
        if len(a.paths) < 2:
            ap.error("waterfalls needs at least one input and an output")
        rows = run_waterfalls(a.paths[:-1], a.paths[-1])
        print(f"{len(rows)} waterfalls ({sum(1 for r in rows if r['name'])} named) written to {a.paths[-1]}")
    else:
        if not a.features and not a.only_tile:
            ap.error("notable needs --features (or --only-tile)")
        run_notable(a.out, a.cache, a.features, a.only_tile)


if __name__ == "__main__":
    main()
