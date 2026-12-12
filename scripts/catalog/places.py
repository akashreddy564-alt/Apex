"""Place data for trail search: GNIS features and notable Wikidata places.

Usage:
  python3 -I places.py features <DomesticNames_National.txt> <features.ndjson>
  python3 -I places.py notable <notable.ndjson> --cache <dir> [--only-tile "lon,lat"]

features: waterfalls, summits and lakes from the USGS GNIS file (50 states and DC).
notable: places with an English Wikipedia article, from the Wikidata query service,
fetched in 2 degree tiles. Each tile is cached in --cache as it finishes, so a rerun
resumes. Standard library only.
"""

import argparse
import csv
import json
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
MAX_RETRY_AFTER = 120  # longest wait honoured after a 429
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

def feature(row):
    k = GNIS_KINDS.get(row.get("feature_class"))
    state = STATES.get(row.get("state_name"))
    if not k or not state:
        return None
    try:
        lat, lon = float(row["prim_lat_dec"]), float(row["prim_long_dec"])
    except (KeyError, ValueError):
        return None
    if lat == 0 and lon == 0:
        return None
    return {"id": "gnis/" + row["feature_id"], "name": row["feature_name"], "kind": k,
            "state": state, "lon": lon, "lat": lat}


def run_features(src, out):
    counts = {}
    # utf-8-sig drops the byte order mark; QUOTE_NONE because names can hold quote marks.
    with open(src, encoding="utf-8-sig", newline="") as f, open(out, "w") as w:
        for row in csv.DictReader(f, delimiter="|", quoting=csv.QUOTE_NONE):
            item = feature(row)
            if item:
                w.write(json.dumps(item, ensure_ascii=False) + "\n")
                counts[item["kind"]] = counts.get(item["kind"], 0) + 1
    print(counts)


# ---- Wikidata --------------------------------------------------------------

def tiles():
    """2 degree tiles (west, south, size) over the 50 states and DC, minus clear ocean/foreign boxes."""
    rows = []  # (south, west, east) in 2 degree steps; east is the last tile's west edge + 2
    for s in range(24, 50, 2):  # contiguous states
        w, e = (-100, -78) if s < 26 else (-108, -78) if s < 32 else (-126, -66)
        rows.append((s, w, e))
    for s in range(50, 72, 2):  # Alaska
        rows.append((s, -180, -160) if s < 54 else (s, -180, -130) if s < 60 else (s, -180, -140))
    for s in (18, 20, 22):  # Hawaii
        rows.append((s, -162, -154))
    return [(w, s, 2) for s, lo, hi in rows for w in range(lo, hi, 2)]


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
    pass


_last_request = 0.0
_rate_limited = 0  # 429s in a row


def _pace():
    global _last_request
    wait = _last_request + PAUSE - time.monotonic()
    if wait > 0:
        time.sleep(wait)
    _last_request = time.monotonic()


def _stop(why):
    sys.exit(why + " Everything fetched so far is cached: run the same command again to resume.")


def _post(query):
    """One request. Returns (status, headers, body); a socket timeout raises Timeout."""
    _pace()
    req = urllib.request.Request(
        ENDPOINT, data=("query=" + urllib.parse.quote(query)).encode(),
        headers={"User-Agent": USER_AGENT, "Accept": "application/sparql-results+json",
                 "Content-Type": "application/x-www-form-urlencoded"})
    try:
        with urllib.request.urlopen(req, timeout=HTTP_TIMEOUT) as r:
            return r.status, dict(r.headers), r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        with e:
            return e.code, dict(e.headers), e.read().decode("utf-8", "replace")
    except (socket.timeout, TimeoutError):
        raise Timeout()
    except (urllib.error.URLError, OSError, ValueError) as e:
        return 0, {}, str(e)  # connection trouble or a cut-off body: retried like a bad reply


def sparql(query):
    """Bindings for a query. Raises Timeout when Wikidata's own time limit was hit."""
    global _rate_limited
    bad = 0
    while True:
        status, headers, body = _post(query)
        if status == 429:
            _rate_limited += 1
            if _rate_limited >= 3:
                _stop("Wikidata answered 429 three times in a row.")
            wait = min(int(headers.get("Retry-After", 30) or 30), MAX_RETRY_AFTER)
            print(f"429, waiting {wait}s", file=sys.stderr)
            time.sleep(wait)
            continue
        _rate_limited = 0
        if status == 504 or (status >= 500 and "timeout" in body.lower()):
            raise Timeout()
        if status == 200:
            try:
                return json.loads(body)["results"]["bindings"]
            except (ValueError, KeyError, TypeError):
                pass  # truncated or not a result: treat as a bad reply
        bad += 1
        if bad >= 3:
            _stop(f"Wikidata gave a bad reply three times (HTTP {status}): {body[:200]!r}.")
        time.sleep(PAUSE * bad)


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
    with open(tmp, "w") as f:
        json.dump(data, f)
    os.replace(tmp, path)


def _read(path):
    with open(path) as f:
        return json.load(f)


def _path(tile, cache):
    w, s, size = tile
    return os.path.join(cache, f"tile_{w}_{s}_{size}.json")


def children(tile):
    w, s, size = tile
    h = size / 2
    return [(w, s, h), (w + h, s, h), (w, s + h, h), (w + h, s + h, h)]


def fetch_tile(tile, cache):
    """Make sure this tile (or its four quarters, if it timed out) is cached."""
    path = _path(tile, cache)
    if os.path.exists(path):
        if _read(path).get("split"):
            for c in children(tile):
                fetch_tile(c, cache)
        return
    w, s, size = tile
    try:
        rows = [r for r in map(_compact, sparql(box_query(w, s, size))) if r]
    except Timeout:
        if size / 2 < MIN_TILE:
            _stop(f"Tile {w},{s} still times out at {size} degrees.")
        print(f"tile {w},{s} ({size} deg) timed out: splitting", file=sys.stderr)
        _write_atomic(path, {"split": True})
        for c in children(tile):
            fetch_tile(c, cache)
        return
    _write_atomic(path, {"rows": rows})
    print(f"tile {w},{s} ({size} deg): {len(rows)} rows", file=sys.stderr)


def tile_rows(tile, cache):
    data = _read(_path(tile, cache))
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
    _pace()
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=HTTP_TIMEOUT) as r:
        entities = json.load(r)["entities"]
    for qid, (name, word) in TYPES.items():
        label = entities.get(qid, {}).get("labels", {}).get("en", {}).get("value", "")
        if word not in label.lower():
            sys.exit(f"{qid} is labelled {label!r}, expected a label with {word!r}. Check the type ids.")
    print("type labels ok", file=sys.stderr)


def run_notable(out, cache, only_tile):
    os.makedirs(cache, exist_ok=True)
    if only_tile:
        w, s = (int(v) for v in only_tile.split(","))
        todo = [(w, s, 2)]
    else:
        todo = tiles()
    check_labels()
    for tile in todo:
        fetch_tile(tile, cache)
    items = collect(todo, cache)
    with open(out, "w") as f:
        for i in items:
            f.write(json.dumps(i, ensure_ascii=False) + "\n")
    print(f"{len(items)} places written to {out}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    f = sub.add_parser("features")
    f.add_argument("src")
    f.add_argument("out")
    n = sub.add_parser("notable")
    n.add_argument("out")
    n.add_argument("--cache", required=True)
    n.add_argument("--only-tile", help='one 2 degree tile by its south-west corner, e.g. "-106,38"')
    a = ap.parse_args()
    if a.cmd == "features":
        run_features(a.src, a.out)
    else:
        run_notable(a.out, a.cache, a.only_tile)


if __name__ == "__main__":
    main()
