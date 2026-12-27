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

/** Where the map is centered: the hiker, or a place that was searched. They look different. */
export interface MapCenter {
  point: [number, number];
  you: boolean;
}

/** `boot`: the page can take pins, though the map's code is still loading. `ready`: the map shows. */
export type MapMessage = { type: 'open'; id: string } | { type: 'boot' } | { type: 'ready' } | { type: 'error'; reason: string };

/** What the app sends an open map to swap its pins without reloading the page. */
export function pinsMessage(pins: MapPin[], center: MapCenter | null): string {
  return JSON.stringify({ type: 'pins', pins, center });
}

/** The same, as JavaScript for a React Native WebView to inject. */
export function pinsScript(pins: MapPin[], center: MapCenter | null): string {
  return `window.__apexSetPins && window.__apexSetPins(${scriptJson(pins)}, ${scriptJson(center)}); true;`;
}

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
    if (msg.type === 'boot') return { type: 'boot' };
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
  /** Every trail's pin. Never blue: blue is the hiker. */
  trail: string;
  /** The hiker's dot. */
  you: string;
  bg: string;
  card: string;
  text: string;
  muted: string;
}

/** After this the map counts as not loading, whatever is holding it up. */
export const MAP_WAIT_MS = 15_000;
/** How long the map's code waits to hear where to open, so it doesn't load the whole country first. */
const PLACE_WAIT_MS = 500;

const MAP_CODE = `<link href="${MAPBOX_GL}/mapbox-gl.css" rel="stylesheet">
<script src="${MAPBOX_GL}/mapbox-gl.js"></script>`;

/** Only fetches the map's code, so it's on the phone before Search opens. No map is made. */
export function mapCodeHtml(): string {
  return `<!doctype html>
<html>
<head>
${MAP_CODE}
</head>
<body><script>if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(window.mapboxgl ? 'done' : 'failed');</script></body>
</html>`;
}

export function resultsMapHtml(
  token: string,
  pins: MapPin[],
  center: MapCenter | null,
  colors: MapColors,
  dark: boolean,
): string {
  const config = scriptJson({ token, pins, center, colors, dark });
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<link rel="preconnect" href="https://api.mapbox.com" crossorigin>
<script>
// First, before the map's code: the app can send pins from here on, and hears about any failure.
(function () {
  function send(msg) {
    var s = JSON.stringify(msg);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent !== window) window.parent.postMessage(s, '*');
  }
  var A = window.__apex = { send: send, held: null, take: null, shown: false };
  window.onerror = function (m) { if (!A.shown) send({ type: 'error', reason: String(m) }); };
  setTimeout(function () { if (!A.shown) send({ type: 'error', reason: 'slow' }); }, ${MAP_WAIT_MS});
  window.__apexSetPins = function (pins, center) {
    if (A.take) A.take(pins, center);
    else A.held = { pins: pins, center: center };
  };
  window.addEventListener('message', function (e) {
    try {
      var msg = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
      if (msg && msg.type === 'pins' && Array.isArray(msg.pins)) window.__apexSetPins(msg.pins, msg.center || null);
    } catch (err) { /* not ours */ }
  });
  send({ type: 'boot' });
})();
</script>
${MAP_CODE}
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; font-family: -apple-system, system-ui, sans-serif; }
  #map { position: absolute; inset: 0; }
  .mapboxgl-popup-content { border-radius: 14px; padding: 0; box-shadow: 0 6px 24px rgba(0,0,0,.18); }
  .mapboxgl-popup-close-button { display: none; }
  .you { width: 16px; height: 16px; border-radius: 50%; border: 3px solid #fff; box-shadow: 0 0 0 9px var(--halo), 0 1px 5px rgba(0,0,0,.35); }
  .place { width: 9px; height: 9px; border-radius: 50%; border: 4px solid; background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.3); }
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
  var A = window.__apex;
  var send = A.send;
  document.body.style.background = K.bg;
  if (!window.mapboxgl) { send({ type: 'error', reason: 'mapbox' }); return; }
  mapboxgl.accessToken = C.token;
  var map = null;
  var styled = false;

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
      '<i style="color:' + K.trail + '">Open trail ›</i></button>';
    popup = new mapboxgl.Popup({ offset: 14, closeOnClick: true, maxWidth: '240px' })
      .setLngLat([pin.lon, pin.lat]).setHTML(html).addTo(map);
    var el = document.getElementById('open');
    if (el) el.addEventListener('click', function () { send({ type: 'open', id: pin.id }); });
  }

  var centerMarker = null;
  function features(pins) {
    return {
      type: 'FeatureCollection',
      features: pins.map(function (p, i) {
        return { type: 'Feature', id: i, properties: { i: i, known: p.wellKnown }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } };
      })
    };
  }
  function placeCenter(center) {
    if (centerMarker) { centerMarker.remove(); centerMarker = null; }
    if (!center) return;
    var el = document.createElement('div');
    el.className = center.you ? 'you' : 'place';
    if (center.you) { el.style.background = K.you; el.style.setProperty('--halo', K.you + '33'); }
    else el.style.borderColor = K.text;
    centerMarker = new mapboxgl.Marker({ element: el }).setLngLat(center.point).addTo(map);
  }
  // A round pin with two small peaks on it, drawn at three times its size to stay sharp.
  function trailPin() {
    var S = 84, c = document.createElement('canvas');
    c.width = c.height = S;
    var g = c.getContext('2d');
    g.beginPath(); g.arc(S / 2, S / 2, 39, 0, 7); g.fillStyle = '#fff'; g.fill();
    g.beginPath(); g.arc(S / 2, S / 2, 33, 0, 7); g.fillStyle = K.trail; g.fill();
    g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(20, 54); g.lineTo(36, 27); g.lineTo(45, 42); g.lineTo(50, 35); g.lineTo(63, 54); g.closePath(); g.fill(); g.stroke();
    return g.getImageData(0, 0, S, S);
  }
  function points() {
    var all = C.pins.map(function (p) { return [p.lon, p.lat]; });
    if (C.center) all.push(C.center.point);
    return all;
  }
  function boundsOf(all) {
    var b = new mapboxgl.LngLatBounds(all[0], all[0]);
    all.forEach(function (p) { b.extend(p); });
    return b;
  }
  var FIT = { padding: 36, maxZoom: 13 };
  function frame() {
    var all = points();
    if (all.length > 1) map.fitBounds(boundsOf(all), { padding: FIT.padding, maxZoom: FIT.maxZoom, duration: 600 });
    else if (all.length === 1) map.easeTo({ center: all[0], zoom: C.pins.length ? 11 : 9, duration: 600 });
  }
  /** New pins and center, on a map that is already open. */
  function setPins(pins, center) {
    C.pins = pins;
    C.center = center;
    if (popup) { popup.remove(); popup = null; }
    placeCenter(center);
    // Before the style is in, the pins go on with it.
    if (styled) map.getSource('pins').setData(features(pins));
    frame();
  }

  function start() {
    if (map) return;
    if (A.held) { C.pins = A.held.pins; C.center = A.held.center; }
    A.take = setPins;
    var all = points();
    var options = {
      container: 'map',
      style: C.dark ? 'mapbox://styles/mapbox/dark-v11' : 'mapbox://styles/mapbox/outdoors-v12',
      attributionControl: false,
      pitchWithRotate: false,
      dragRotate: false,
      fadeDuration: 0
    };
    // Opened where it will stay, so only the tiles that show are loaded.
    if (all.length > 1) { options.bounds = boundsOf(all); options.fitBoundsOptions = FIT; }
    else { options.center = all[0] || [-98.5, 39.8]; options.zoom = all.length ? (C.pins.length ? 11 : 9) : 3; }
    map = new mapboxgl.Map(options);
    map.addControl(new mapboxgl.AttributionControl({ compact: true }));
    map.touchZoomRotate.disableRotation();
    placeCenter(C.center);
    map.on('error', function (e) {
      // Without its style there is no map (offline, say); after that, a missing tile is only a gap.
      if (!styled) send({ type: 'error', reason: String((e && e.error && e.error.message) || 'style') });
      else if (e && e.error && /401|403/.test(String(e.error.status || e.error.message))) send({ type: 'error', reason: 'token' });
    });
    map.on('style.load', function () {
      if (styled) return;
      map.addImage('trail', trailPin(), { pixelRatio: 3 });
      map.addSource('pins', { type: 'geojson', data: features(C.pins) });
      map.addLayer({
        id: 'pins', type: 'symbol', source: 'pins',
        layout: {
          'icon-image': 'trail',
          // Well-known trails are larger, and on top.
          'icon-size': ['case', ['get', 'known'], 0.86, 0.62],
          'symbol-sort-key': ['case', ['get', 'known'], 1, 0],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true
        }
      });
      styled = true;
      // The land fills in as it arrives; waiting for all of it took seconds.
      map.once('render', function () { A.shown = true; send({ type: 'ready' }); });
    });
    // The pins are small, so a tap anywhere near one counts: a 44 pt box.
    map.on('click', function (e) {
      if (!styled) return;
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
  }

  if (A.held || C.pins.length || C.center) start();
  else {
    A.take = function (pins, center) { A.held = { pins: pins, center: center }; start(); };
    setTimeout(start, ${PLACE_WAIT_MS});
  }
})();
</script>
</body>
</html>`;
}
