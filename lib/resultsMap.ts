/**
 * The page behind the search results map: Mapbox GL JS in a WebView (an
 * iframe on web), like the route flyover. One pin per trail; tapping a pin
 * shows its name, and tapping that opens the trail. Pure, so node tests run it.
 */
import type { TrailHit } from './trailSearchRules.ts';

const MAPBOX_GL = 'https://api.mapbox.com/mapbox-gl-js/v3.9.4';
/** More pins than this are hard to tell apart on a phone. */
export const PINS_MAX = 60;

export interface MapPin {
  id: string;
  name: string;
  region: string;
  lon: number;
  lat: number;
  wellKnown: boolean;
}

export type MapMessage = { type: 'open'; id: string } | { type: 'ready' } | { type: 'error'; reason: string };

/** Trails with a point, once each, best first as given. */
export function mapPins(hits: TrailHit[]): MapPin[] {
  const seen = new Set<string>();
  const pins: MapPin[] = [];
  for (const hit of hits) {
    if (!hit.point || seen.has(hit.id)) continue;
    const [lon, lat] = hit.point;
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
    seen.add(hit.id);
    pins.push({ id: hit.id, name: hit.name, region: hit.region, lon, lat, wellKnown: hit.wellKnown });
    if (pins.length === PINS_MAX) break;
  }
  return pins;
}

/** A message from the page, or null for anything else. */
export function readMapMessage(data: string): MapMessage | null {
  try {
    const msg = JSON.parse(data) as Partial<MapMessage> & { id?: unknown; reason?: unknown };
    if (msg.type === 'open' && typeof msg.id === 'string') return { type: 'open', id: msg.id };
    if (msg.type === 'ready') return { type: 'ready' };
    if (msg.type === 'error') return { type: 'error', reason: String(msg.reason ?? '') };
  } catch {
    // Not ours.
  }
  return null;
}

/** JSON that is safe inside a <script> element. */
function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(new RegExp('\\u2028', 'g'), '\\u2028')
    .replace(new RegExp('\\u2029', 'g'), '\\u2029');
}

export interface MapColors {
  /** Well-known pins. */
  known: string;
  other: string;
  /** The place searched, or the hiker. */
  center: string;
  bg: string;
  card: string;
  text: string;
  muted: string;
}

export function resultsMapHtml(
  token: string,
  pins: MapPin[],
  center: [number, number] | null,
  colors: MapColors,
  dark: boolean,
): string {
  const config = scriptJson({ token, pins, center, colors, dark });
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<link href="${MAPBOX_GL}/mapbox-gl.css" rel="stylesheet">
<script src="${MAPBOX_GL}/mapbox-gl.js"></script>
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; font-family: -apple-system, system-ui, sans-serif; }
  #map { position: absolute; inset: 0; }
  .mapboxgl-popup-content { border-radius: 14px; padding: 0; box-shadow: 0 6px 24px rgba(0,0,0,.18); }
  .mapboxgl-popup-close-button { display: none; }
  .pin { all: unset; display: block; padding: 10px 14px; cursor: pointer; max-width: 220px; }
  .pin b { display: block; font-size: 14px; line-height: 1.25; }
  .pin span { display: block; font-size: 12px; margin-top: 2px; }
  .pin i { display: block; font-style: normal; font-size: 12px; font-weight: 600; margin-top: 6px; }
</style>
</head>
<body>
<div id="map"></div>
<script>
(function () {
  var C = ${config};
  var K = C.colors;
  document.body.style.background = K.bg;
  function send(msg) {
    var s = JSON.stringify(msg);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent !== window) window.parent.postMessage(s, '*');
  }
  window.onerror = function (m) { send({ type: 'error', reason: String(m) }); };
  if (!window.mapboxgl) { send({ type: 'error', reason: 'mapbox' }); return; }
  mapboxgl.accessToken = C.token;
  var first = C.pins[0] ? [C.pins[0].lon, C.pins[0].lat] : C.center;
  var map = new mapboxgl.Map({
    container: 'map',
    style: C.dark ? 'mapbox://styles/mapbox/dark-v11' : 'mapbox://styles/mapbox/outdoors-v12',
    center: first || [-98.5, 39.8],
    zoom: first ? 9 : 3,
    attributionControl: false,
    pitchWithRotate: false,
    dragRotate: false
  });
  map.addControl(new mapboxgl.AttributionControl({ compact: true }));
  map.touchZoomRotate.disableRotation();
  map.on('error', function (e) {
    if (e && e.error && /401|403/.test(String(e.error.status || e.error.message))) send({ type: 'error', reason: 'token' });
  });

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  var popup = null;
  function show(pin) {
    if (popup) popup.remove();
    var html = '<button class="pin" id="open" style="color:' + K.text + ';background:' + K.card + '">' +
      '<b>' + esc(pin.name) + '</b><span style="color:' + K.muted + '">' + esc(pin.region) + '</span>' +
      '<i style="color:' + K.known + '">Open trail ›</i></button>';
    popup = new mapboxgl.Popup({ offset: 14, closeOnClick: true, maxWidth: '240px' })
      .setLngLat([pin.lon, pin.lat]).setHTML(html).addTo(map);
    var el = document.getElementById('open');
    if (el) el.addEventListener('click', function () { send({ type: 'open', id: pin.id }); });
  }

  map.on('load', function () {
    map.addSource('pins', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: C.pins.map(function (p, i) {
          return { type: 'Feature', id: i, properties: { i: i, known: p.wellKnown }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } };
        })
      }
    });
    map.addLayer({
      id: 'pins', type: 'circle', source: 'pins',
      paint: {
        'circle-radius': ['case', ['get', 'known'], 8, 6],
        'circle-color': ['case', ['get', 'known'], K.known, K.other],
        'circle-stroke-width': 2,
        'circle-stroke-color': '#ffffff'
      }
    });
    if (C.center) {
      var dot = document.createElement('div');
      dot.style.cssText = 'width:14px;height:14px;border-radius:50%;background:' + K.center + ';border:3px solid #fff;box-shadow:0 0 0 2px ' + K.center + '55';
      new mapboxgl.Marker({ element: dot }).setLngLat(C.center).addTo(map);
    }
    // The dots are small, so a tap anywhere near one counts: a 44 pt box.
    map.on('click', function (e) {
      var p = e.point;
      var found = map.queryRenderedFeatures([[p.x - 22, p.y - 22], [p.x + 22, p.y + 22]], { layers: ['pins'] });
      if (!found.length) return;
      found.sort(function (a, b) {
        var pa = map.project(a.geometry.coordinates), pb = map.project(b.geometry.coordinates);
        return Math.hypot(pa.x - p.x, pa.y - p.y) - Math.hypot(pb.x - p.x, pb.y - p.y);
      });
      show(C.pins[found[0].properties.i]);
    });
    map.on('mouseenter', 'pins', function () { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'pins', function () { map.getCanvas().style.cursor = ''; });

    var all = C.pins.map(function (p) { return [p.lon, p.lat]; });
    if (C.center) all.push(C.center);
    if (all.length > 1) {
      var b = new mapboxgl.LngLatBounds(all[0], all[0]);
      all.forEach(function (p) { b.extend(p); });
      map.fitBounds(b, { padding: 36, maxZoom: 13, duration: 0 });
    }
    send({ type: 'ready' });
  });
})();
</script>
</body>
</html>`;
}
