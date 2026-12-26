/**
 * The trail's map with no signal: a page with nothing to load. It draws the
 * squares saved on the phone (lib/offlineTiles.ts) on a canvas, with the same
 * route, mile marks, stops and "you" as the online map (lib/topoMap.ts), and
 * takes the same messages. It asks the app for each square as it needs it.
 * Pure, so node tests run it.
 */
import { TILE_MAX_ZOOM, TILE_MIN_ZOOM } from './offlineTiles.ts';
import { mapDrawing, scriptJson, type TopoColors, type TopoMapInput, type TopoState } from './topoMap.ts';

/** The squares the page is missing, or null for any other message. */
export function readTileRequest(data: string): string[] | null {
  try {
    const msg = JSON.parse(data) as { type?: unknown; keys?: unknown };
    if (msg?.type === 'tiles' && Array.isArray(msg.keys)) return msg.keys.filter((key): key is string => typeof key === 'string');
  } catch {
    // Not ours.
  }
  return null;
}

/** Squares for the page: base64 JPEGs by key, null for one that isn't saved. */
export function tilesSend(tiles: Record<string, string | null>): { script: string; message: string } {
  return {
    script: `window.__apexTiles && window.__apexTiles(${scriptJson(tiles)}); true;`,
    message: JSON.stringify({ type: 'tiles', tiles }),
  };
}

export function offlineMapHtml(input: TopoMapInput, first: TopoState, colors: TopoColors): string {
  const config = scriptJson({ colors, first, min: TILE_MIN_ZOOM, max: TILE_MAX_ZOOM, ...mapDrawing(input) });
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; }
</style>
</head>
<body>
<canvas id="map"></canvas>
<script>
(function () {
  var C = ${config};
  var K = C.colors, S = C.first;
  function send(msg) {
    var s = JSON.stringify(msg);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.parent !== window) window.parent.postMessage(s, '*');
  }
  window.onerror = function (m) { send({ type: 'error', reason: String(m) }); };
  document.body.style.background = '#E9E6DC';
  var canvas = document.getElementById('map'), g = canvas.getContext('2d');
  var FONT = '-apple-system, system-ui, sans-serif';
  var W = 0, H = 0, D = Math.max(1, Math.min(3, window.devicePixelRatio || 1));

  // The view: its middle on the 0-to-1 world, and the zoom.
  var cx = 0.5, cy = 0.5, zoom = 12, placed = false, touched = false;
  var MAX = C.max + 2;
  function merc(p) {
    var s = Math.sin(Math.max(-85, Math.min(85, p[1])) * Math.PI / 180);
    return [(p[0] + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
  }
  function size() { return 256 * Math.pow(2, zoom); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  var path = C.path.map(merc), recorded = C.recorded.map(merc), track = S.track.map(merc);
  var marks = C.marks.map(function (m) { return { label: m.label, at: merc(m.at) }; });
  var stops = C.stops.map(function (m) { return { label: m.name, at: merc(m.at) }; });

  function fit() {
    var all = path.concat(recorded);
    if (!all.length) return;
    var x0 = 1, x1 = 0, y0 = 1, y1 = 0;
    all.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    var top = H > 420 ? 110 : 30, bottom = H > 420 ? 90 : 30, side = 44;
    var room = Math.min((W - side * 2) / Math.max(x1 - x0, 1e-9), (H - top - bottom) / Math.max(y1 - y0, 1e-9));
    zoom = clamp(Math.log(room / 256) / Math.LN2, C.min - 1, 16);
    cx = (x0 + x1) / 2;
    cy = (y0 + y1) / 2 + (bottom - top) / 2 / size();
  }

  // Squares: asked for once, kept while there's room, and a wider one stands in until a square arrives.
  var tiles = new Map(), wanted = [], asking = false, KEEP = 220;
  function ask(key) {
    tiles.set(key, { state: 'asked' });
    wanted.push(key);
    if (asking) return;
    asking = true;
    setTimeout(function () { asking = false; send({ type: 'tiles', keys: wanted.splice(0) }); }, 0);
  }
  function tile(z, x, y, wantIt) {
    var key = z + '/' + x + '/' + y, t = tiles.get(key);
    if (!t) { if (wantIt) ask(key); return null; }
    if (t.state !== 'ready') return null;
    tiles.delete(key); tiles.set(key, t);
    return t.img;
  }
  window.__apexTiles = function (got) {
    Object.keys(got).forEach(function (key) {
      if (!got[key]) { tiles.set(key, { state: 'none' }); return; }
      var img = new Image();
      img.onload = function () { tiles.set(key, { state: 'ready', img: img }); redraw(); };
      img.onerror = function () { tiles.set(key, { state: 'none' }); };
      img.src = 'data:image/jpeg;base64,' + got[key];
    });
    var extra = tiles.size - KEEP;
    if (extra > 0) Array.from(tiles.keys()).forEach(function (key) {
      if (extra > 0 && tiles.get(key).state === 'ready') { tiles.delete(key); extra--; }
    });
  };

  function drawTiles() {
    var z = clamp(Math.round(zoom + (D > 1 ? 0.6 : 0)), C.min, C.max), n = Math.pow(2, z);
    var side = size() / n, left = cx * n - W / 2 / side, top = cy * n - H / 2 / side;
    for (var x = Math.floor(left); x <= Math.floor(left + W / side); x++) {
      for (var y = Math.floor(top); y <= Math.floor(top + H / side); y++) {
        if (x < 0 || y < 0 || x >= n || y >= n) continue;
        var px = (x - left) * side, py = (y - top) * side, img = tile(z, x, y, true);
        if (img) { g.drawImage(img, px, py, side + 0.5, side + 0.5); continue; }
        // Not here, or not yet: the same ground from a wider square.
        for (var up = 1; z - up >= C.min; up++) {
          var f = Math.pow(2, up), ux = Math.floor(x / f), uy = Math.floor(y / f), wide = tile(z - up, ux, uy, true);
          if (!wide) continue;
          var part = wide.width / f;
          g.drawImage(wide, (x - ux * f) * part, (y - uy * f) * part, part, part, px, py, side + 0.5, side + 0.5);
          break;
        }
      }
    }
  }

  function at(p) { var s = size(); return [(p[0] - cx) * s + W / 2, (p[1] - cy) * s + H / 2]; }
  function line(points, color, width, dash) {
    if (points.length < 2) return;
    g.beginPath();
    points.forEach(function (p, i) { var q = at(p); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
    g.lineJoin = g.lineCap = 'round';
    g.setLineDash(dash || []);
    g.strokeStyle = color; g.lineWidth = width; g.stroke();
    g.setLineDash([]);
  }
  function dot(p, r, fill, edge, width) {
    var q = at(p);
    g.beginPath(); g.arc(q[0], q[1], r, 0, Math.PI * 2);
    g.fillStyle = fill; g.fill();
    if (edge) { g.strokeStyle = edge; g.lineWidth = width; g.stroke(); }
    return q;
  }
  function words(text, x, y, font, halo) {
    g.font = font;
    if (halo) { g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.lineJoin = 'round'; g.strokeText(text, x, y); }
    g.fillStyle = '#1C211C'; g.fillText(text, x, y);
  }

  function scale() {
    // Metres per pixel at the middle of the screen.
    var lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * cy)));
    var feet = 40075016 * Math.cos(lat) / size() * 90 * 3.28084;
    var choices = [100, 200, 500, 1000, 2640, 5280, 10560, 26400, 52800, 105600, 264000];
    var pick = choices[0];
    choices.forEach(function (c) { if (c <= feet) pick = c; });
    var w = pick / feet * 90, x = 14, y = H - 26;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    line2(x, y, w);
    words(pick < 2640 ? pick.toLocaleString('en-US') + ' ft' : pick === 2640 ? '0.5 mi' : pick / 5280 + ' mi', x, y - 7, '600 11px ' + FONT, true);
    words('Map: USGS The National Map', x, H - 9, '10px ' + FONT, true);
  }
  function line2(x, y, w) {
    [['#ffffff', 5], ['#1C211C', 2]].forEach(function (s) {
      g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y - 4);
      g.strokeStyle = s[0]; g.lineWidth = s[1]; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke();
    });
  }

  function draw() {
    g.setTransform(D, 0, 0, D, 0, 0);
    g.fillStyle = '#E9E6DC'; g.fillRect(0, 0, W, H);
    drawTiles();
    line(path, 'rgba(255,255,255,0.9)', 8);
    line(path, K.route, 4);
    line(recorded, K.recorded, 3, [0.5, 6]);
    line(track, '#ffffff', 8);
    line(track, K.me, 5);
    if (path.length > 1) {
      if (!C.loop) dot(path[path.length - 1], 6, '#ffffff', K.route, 3);
      dot(path[0], 6, '#ffffff', K.route, 3);
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (zoom >= 11) marks.forEach(function (m) {
      var q = dot(m.at, 9, '#ffffff', K.route, 1.5);
      words(m.label, q[0], q[1] + 0.5, '600 11px ' + FONT);
    });
    var taken = [];
    stops.forEach(function (m) {
      var q = dot(m.at, 5, K.route, '#ffffff', 2);
      g.font = '600 13px ' + FONT;
      var w = g.measureText(m.label).width / 2, box = [q[0] - w, q[1] + 6, q[0] + w, q[1] + 26];
      // Two names on top of each other can't be read.
      if (taken.some(function (b) { return b[0] < box[2] && box[0] < b[2] && b[1] < box[3] && box[1] < b[3]; })) return;
      taken.push(box);
      words(m.label, q[0], q[1] + 17, '600 13px ' + FONT, true);
    });
    if (S.me) {
      var me = merc(S.me.at);
      g.globalAlpha = 0.22; dot(me, 17, K.me); g.globalAlpha = 1;
      dot(me, 8, K.me, '#ffffff', 3);
    }
    scale();
  }
  var due = false;
  function redraw() {
    if (due) return;
    due = true;
    requestAnimationFrame(function () { due = false; draw(); });
  }

  var following = true;
  function follow() {
    if (!S.me || !following) return;
    var p = merc(S.me.at);
    cx = p[0]; cy = p[1];
  }
  function update(next) {
    if (next.recenter !== S.recenter) { following = true; zoom = Math.max(zoom, 14); }
    S = next;
    track = S.track.map(merc);
    follow();
    redraw();
  }
  window.__apexTopo = update;
  window.addEventListener('message', function (e) {
    try {
      var msg = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
      if (msg && msg.type === 'topo' && msg.state) update(msg.state);
      if (msg && msg.type === 'tiles' && msg.tiles) window.__apexTiles(msg.tiles);
    } catch (err) { /* not ours */ }
  });

  // Fingers: one drags, two zoom about the point between them.
  var fingers = new Map(), last = null, lastTap = 0, moved = 0;
  function grip() {
    var p = Array.from(fingers.values());
    if (p.length < 2) return { x: p[0].x, y: p[0].y, gap: 0 };
    return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, gap: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) };
  }
  function pan(dx, dy) {
    cx = clamp(cx - dx / size(), 0, 1); cy = clamp(cy - dy / size(), 0, 1);
    if (S.me && following) { following = false; send({ type: 'moved' }); }
  }
  function zoomAt(x, y, by) {
    var before = size(), next = clamp(zoom + by, C.min - 1, MAX);
    var wx = cx + (x - W / 2) / before, wy = cy + (y - H / 2) / before;
    zoom = next;
    cx = wx - (x - W / 2) / size(); cy = wy - (y - H / 2) / size();
  }
  canvas.addEventListener('pointerdown', function (e) {
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* a pointer that is already gone */ }
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    touched = true;
    last = grip();
    if (fingers.size === 1) moved = 0;
    else moved = 99;
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    var now = grip();
    if (last) {
      moved += Math.abs(now.x - last.x) + Math.abs(now.y - last.y);
      if (moved > 4) pan(now.x - last.x, now.y - last.y);
      if (now.gap && last.gap) zoomAt(now.x, now.y, Math.log(now.gap / last.gap) / Math.LN2);
    }
    last = now;
    redraw();
  });
  function up(e) {
    if (!fingers.delete(e.pointerId)) return;
    last = fingers.size ? grip() : null;
    if (e.type === 'pointerup' && !fingers.size && moved <= 4) {
      var now = Date.now();
      if (now - lastTap < 300) { zoomAt(e.clientX, e.clientY, 1); redraw(); lastTap = 0; } else lastTap = now;
    }
  }
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', function (e) { e.preventDefault(); touched = true; zoomAt(e.clientX, e.clientY, clamp(-e.deltaY / 300, -0.5, 0.5)); redraw(); }, { passive: false });

  function measure() {
    W = window.innerWidth; H = window.innerHeight;
    if (!W || !H) return;
    canvas.width = Math.round(W * D); canvas.height = Math.round(H * D);
    // Framed again when the page gets its real size, until a finger has moved it.
    if (!touched) { if (S.me) zoom = 15; else fit(); }
    follow();
    if (!placed) { placed = true; send({ type: 'ready' }); }
    draw();
  }
  window.addEventListener('resize', measure);
  measure();
})();
</script>
</body>
</html>`;
}
