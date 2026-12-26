/**
 * The page behind the trail's full map and the live map while recording:
 * Mapbox GL JS in a WebView (an iframe on web), like the results map. Topo or
 * satellite, with the route, mile marks, named stops, and you while recording.
 * Pure, so node tests run it.
 */
import { pointAlong, trailLine, type LonLat, walkedPerMapped } from './trailLine.ts';

const MAPBOX_GL = 'https://api.mapbox.com/mapbox-gl-js/v3.9.4';
const MILE_M = 1609.344;

export type MapLook = 'topo' | 'satellite';

export interface TopoStop {
  name: string;
  atM: number;
}

export interface TopoMapInput {
  /** For its length: the mapped line is a little short. */
  profile?: readonly { distance_m: number }[];
  path: readonly (readonly number[])[];
  /** Your last recorded hike here. */
  recorded?: readonly (readonly number[])[] | null;
  stops?: readonly TopoStop[];
  /** Mile marks only make sense when everyone starts from the same end. */
  miles: boolean;
  loop: boolean;
}

/** What changes while the page is open; sent whole each time. */
export interface TopoState {
  look: MapLook;
  me: { at: LonLat; accuracyM: number | null } | null;
  track: LonLat[];
  /** Changes when the hiker asks to be centred again. */
  recenter: number;
}

export type TopoMessage = { type: 'ready' } | { type: 'moved' } | { type: 'error'; reason: string };

export function readTopoMessage(data: string): TopoMessage | null {
  try {
    const msg = JSON.parse(data) as { type?: unknown; reason?: unknown };
    if (msg?.type === 'ready' || msg?.type === 'moved') return { type: msg.type };
    if (msg?.type === 'error') return { type: 'error', reason: String(msg.reason ?? '') };
  } catch {
    // Not ours.
  }
  return null;
}

/** JSON that is safe inside a <script> element. */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(new RegExp('\\u2028', 'g'), '\\u2028')
    .replace(new RegExp('\\u2029', 'g'), '\\u2029');
}

/** The same state for both platforms: injected on a phone, posted to the iframe on web. */
export function topoSend(state: TopoState): { script: string; message: string } {
  return {
    script: `window.__apexTopo && window.__apexTopo(${scriptJson(state)}); true;`,
    message: JSON.stringify({ type: 'topo', state }),
  };
}

const round = (p: readonly number[]): LonLat => [Math.round(p[0] * 1e6) / 1e6, Math.round(p[1] * 1e6) / 1e6];

/** At most `max` points, always with the first and last. */
export function thinned(points: readonly (readonly number[])[], max: number): LonLat[] {
  const clean = points.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (clean.length <= max) return clean.map(round);
  const step = (clean.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => round(clean[Math.round(i * step)]));
}

/** Every mile, or every 5, 10 or 50 on longer trails. */
export function mileMarks(path: readonly (readonly number[])[], profile: readonly { distance_m: number }[] = []): { label: string; at: LonLat }[] {
  const line = trailLine(path);
  if (!line) return [];
  const mile = MILE_M / walkedPerMapped(profile, line);
  const miles = line.lengthM / mile;
  const every = [1, 5, 10, 50, 250].find((n) => miles / n <= 20) ?? 250;
  const marks: { label: string; at: LonLat }[] = [];
  for (let mi = every; mi < miles - every * 0.1; mi += every) marks.push({ label: String(mi), at: round(pointAlong(line, mi * mile)) });
  return marks;
}

export interface TopoColors {
  route: string;
  recorded: string;
  me: string;
  bg: string;
  text: string;
}

/** What both map pages draw: the route, your last hike, the mile marks and the named stops. */
export function mapDrawing(input: TopoMapInput) {
  const line = trailLine(input.path);
  return {
    path: thinned(input.path, 2000),
    recorded: thinned(input.recorded ?? [], 2000),
    marks: input.miles ? mileMarks(input.path, input.profile) : [],
    stops: line ? (input.stops ?? []).map((s) => ({ name: s.name, at: round(pointAlong(line, s.atM)) })) : [],
    loop: input.loop,
  };
}

export function topoMapHtml(token: string, input: TopoMapInput, first: TopoState, colors: TopoColors): string {
  const config = scriptJson({ token, colors, first, ...mapDrawing(input) });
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
</style>
</head>
<body>
<div id="map"></div>
<script>
(function () {
  var C = ${config};
  var K = C.colors, S = C.first;
  var STYLES = { topo: 'mapbox://styles/mapbox/outdoors-v12', satellite: 'mapbox://styles/mapbox/satellite-streets-v12' };
  document.body.style.background = K.bg;
  function send(msg) {
    var s = JSON.stringify(msg);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent !== window) window.parent.postMessage(s, '*');
  }
  window.onerror = function (m) { send({ type: 'error', reason: String(m) }); };
  if (!window.mapboxgl) { send({ type: 'error', reason: 'offline' }); return; }
  if (!mapboxgl.supported || !mapboxgl.supported()) { send({ type: 'error', reason: 'webgl' }); return; }
  mapboxgl.accessToken = C.token;

  var bounds = null;
  C.path.concat(C.recorded).forEach(function (p) {
    if (!bounds) bounds = new mapboxgl.LngLatBounds(p, p); else bounds.extend(p);
  });
  var where = S.me ? { center: S.me.at, zoom: 15 }
    : bounds ? { bounds: bounds, fitBoundsOptions: { padding: { top: 110, bottom: 90, left: 44, right: 44 }, maxZoom: 16 } }
    : { center: [-98.5, 39.8], zoom: 3 };
  var options = { container: 'map', style: STYLES[S.look], attributionControl: false, pitchWithRotate: false, dragRotate: false, fadeDuration: 0 };
  for (var key in where) options[key] = where[key];
  var map = new mapboxgl.Map(options);
  map.touchZoomRotate.disableRotation();
  map.addControl(new mapboxgl.AttributionControl({ compact: true }));
  map.addControl(new mapboxgl.ScaleControl({ unit: 'imperial', maxWidth: 90 }), 'bottom-left');
  map.on('error', function (e) {
    var why = e && e.error ? String(e.error.status || '') + ' ' + String(e.error.message || '') : '';
    if (/401|403/.test(why)) send({ type: 'error', reason: 'token' });
  });

  function lineOf(points) { return { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: points.length > 1 ? points : [] } }; }
  function pointsOf(list) {
    return { type: 'FeatureCollection', features: list.map(function (m) {
      return { type: 'Feature', properties: { label: m.label || m.name }, geometry: { type: 'Point', coordinates: m.at } };
    }) };
  }
  function meOf() { return S.me ? pointsOf([{ label: '', at: S.me.at }]) : pointsOf([]); }
  var round = { 'line-join': 'round', 'line-cap': 'round' };

  // Again after every change of style: a new style starts with none of our layers.
  function draw() {
    if (map.getLayer('contour-label')) {
      map.setLayoutProperty('contour-label', 'text-field', ['concat', ['number-format', ['round', ['*', ['to-number', ['get', 'ele']], 3.28084]], { 'max-fraction-digits': 0 }], ' ft']);
    }
    map.addSource('path', { type: 'geojson', data: lineOf(C.path) });
    map.addLayer({ id: 'path-edge', type: 'line', source: 'path', layout: round, paint: { 'line-color': '#ffffff', 'line-width': 8, 'line-opacity': 0.9 } });
    map.addLayer({ id: 'path', type: 'line', source: 'path', layout: round, paint: { 'line-color': K.route, 'line-width': 4 } });
    map.addSource('recorded', { type: 'geojson', data: lineOf(C.recorded) });
    map.addLayer({ id: 'recorded', type: 'line', source: 'recorded', layout: round, paint: { 'line-color': K.recorded, 'line-width': 3, 'line-dasharray': [0.2, 2] } });
    map.addSource('track', { type: 'geojson', data: lineOf(S.track) });
    map.addLayer({ id: 'track-edge', type: 'line', source: 'track', layout: round, paint: { 'line-color': '#ffffff', 'line-width': 8 } });
    map.addLayer({ id: 'track', type: 'line', source: 'track', layout: round, paint: { 'line-color': K.me, 'line-width': 5 } });
    var ends = C.path.length > 1 ? [{ label: '', at: C.path[0] }].concat(C.loop ? [] : [{ label: '', at: C.path[C.path.length - 1] }]) : [];
    map.addSource('ends', { type: 'geojson', data: pointsOf(ends) });
    map.addLayer({ id: 'ends', type: 'circle', source: 'ends', paint: { 'circle-radius': 6, 'circle-color': '#ffffff', 'circle-stroke-color': K.route, 'circle-stroke-width': 3 } });
    map.addSource('marks', { type: 'geojson', data: pointsOf(C.marks) });
    map.addLayer({ id: 'marks', type: 'circle', source: 'marks', minzoom: 11, paint: { 'circle-radius': 9, 'circle-color': '#ffffff', 'circle-stroke-color': K.route, 'circle-stroke-width': 1.5 } });
    map.addLayer({ id: 'marks-text', type: 'symbol', source: 'marks', minzoom: 11, layout: { 'text-field': ['get', 'label'], 'text-size': 11, 'text-font': ['DIN Pro Medium', 'Arial Unicode MS Regular'], 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': '#1C211C' } });
    map.addSource('stops', { type: 'geojson', data: pointsOf(C.stops) });
    map.addLayer({ id: 'stops', type: 'circle', source: 'stops', paint: { 'circle-radius': 5, 'circle-color': K.route, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 } });
    map.addLayer({ id: 'stops-text', type: 'symbol', source: 'stops', layout: { 'text-field': ['get', 'label'], 'text-size': 13, 'text-font': ['DIN Pro Medium', 'Arial Unicode MS Regular'], 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': '#1C211C', 'text-halo-color': '#ffffff', 'text-halo-width': 2 } });
    map.addSource('me', { type: 'geojson', data: meOf() });
    map.addLayer({ id: 'me-ring', type: 'circle', source: 'me', paint: { 'circle-radius': 17, 'circle-color': K.me, 'circle-opacity': 0.22 } });
    map.addLayer({ id: 'me', type: 'circle', source: 'me', paint: { 'circle-radius': 8, 'circle-color': K.me, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3 } });
  }

  // The map keeps you centred until you move it yourself, and again when you ask.
  var following = true, ready = false, drawn = false;
  map.on('dragstart', function () { if (S.me && following) { following = false; send({ type: 'moved' }); } });
  function follow(animate) {
    if (S.me && following) map.easeTo({ center: S.me.at, zoom: Math.max(map.getZoom(), 13), duration: animate ? 500 : 0 });
  }
  function update(next) {
    var before = S;
    S = next;
    if (next.recenter !== before.recenter) following = true;
    if (next.look !== before.look) { drawn = false; map.setStyle(STYLES[next.look]); }
    if (drawn) {
      map.getSource('me').setData(meOf());
      map.getSource('track').setData(lineOf(S.track));
    }
    follow(true);
  }
  window.__apexTopo = update;
  window.addEventListener('message', function (e) {
    try {
      var msg = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
      if (msg && msg.type === 'topo' && msg.state) update(msg.state);
    } catch (err) { /* not ours */ }
  });
  map.on('style.load', function () {
    draw();
    drawn = true;
  });
  // Only once tiles are on screen: until then the app shows its own drawing.
  map.on('load', function () {
    if (ready) return;
    ready = true;
    send({ type: 'ready' });
  });
})();
</script>
</body>
</html>`;
}
