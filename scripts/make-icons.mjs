// Draws the Apex mark (a tall peak, a shorter peak, and a sage peak tucked
// behind them) on the alpenglow sky, and renders the app icon assets into
// assets/images with headless Chrome. Run: node scripts/make-icons.mjs
//
// The splash (splash-icon.png) is the wordmark from scripts/make-splash.py, not this mark.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const dir = path.dirname(new URL(import.meta.url).pathname);
const out = process.argv[2] ?? path.join(dir, '..', 'assets', 'images');
fs.mkdirSync(out, { recursive: true });
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const LINE = '#FFF8EC';
const SAGE = '#9CC7A4';
const SKY = [
  [0, '#2A2F45'],
  [0.62, '#C77A5E'],
  [1, '#E7B98A'],
];

// The mark, traced from the owner's Figma frame: left foot, tall peak, valley,
// short peak, right foot; the sage peak's apex sits between the two.
const LF = [0, 275], LP = [163, 0], V = [336, 275], RP = [436, 95], RF = [512, 275];
const G = [340, 108];
const W = 46; // stroke width in mark units

/** Where the ray p + u*d meets the line a->b. */
function meet(p, d, a, b) {
  const e = [b[0] - a[0], b[1] - a[1]];
  const c = [a[0] - p[0], a[1] - p[1]];
  const det = d[0] * -e[1] - d[1] * -e[0];
  const u = (c[0] * -e[1] - c[1] * -e[0]) / det;
  return [p[0] + d[0] * u, p[1] + d[1] * u];
}

function mark(line, sage) {
  // The sage legs run down until they disappear behind the white legs.
  const gl = meet(G, [-0.55, 1], LP, V);
  const gr = meet(G, [0.55, 1], RP, V);
  const d = (pts) => 'M' + pts.map((p) => p.join(' ')).join(' L');
  const st = (c) => `fill="none" stroke="${c}" stroke-width="${W}" stroke-linecap="round" stroke-linejoin="round"`;
  return `<path d="${d([gl, G, gr])}" ${st(sage)}/><path d="${d([LF, LP, V, RP, RF])}" ${st(line)}/>`;
}

/** A 1000 square: the sky (or nothing) and the mark centred, `width` wide including strokes. */
function svg({ sky = true, line = LINE, sage = SAGE, width = 640, dy = 18 }) {
  const bw = 512 + W, bh = 275 + W;
  const s = width / bw;
  const tx = 500 - (bw / 2) * s + (W / 2) * s;
  const ty = 500 - (bh / 2) * s + (W / 2) * s + dy * (width / 640);
  const stops = SKY.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('');
  const bg = sky
    ? `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient></defs><rect width="1000" height="1000" fill="url(#sky)"/>`
    : '';
  const m = line ? `<g transform="translate(${tx} ${ty}) scale(${s})">${mark(line, sage)}</g>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000">${bg}${m}</svg>`;
}

function render(name, size, spec) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-icon-'));
  const html = path.join(tmp, 'page.html');
  fs.writeFileSync(html, `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg(spec)}`);
  execFileSync(CHROME, ['--headless', '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000',
    `--window-size=${size},${size}`, `--screenshot=${path.join(out, name)}`, `file://${html}`], { stdio: 'ignore' });
  fs.rmSync(tmp, { recursive: true });
}

fs.writeFileSync(path.join(out, 'logo.svg'), svg({}));
// iOS and App Store: opaque, 1024.
render('icon.png', 1024, {});
// Android adaptive: sky behind, mark inside the 66% safe circle.
render('android-icon-background.png', 512, { line: null });
render('android-icon-foreground.png', 512, { sky: false, width: 400 });
render('android-icon-monochrome.png', 432, { sky: false, line: '#FFFFFF', sage: '#FFFFFF', width: 400 });
// Web favicon: the mark fills more of the tile.
render('favicon.png', 48, { width: 820 });
