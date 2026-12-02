// Draws the Apex mark (two mirrored bone peaks, a sage peak behind) and renders the
// app icon assets into assets/images with headless Chrome. Run: node scripts/make-icons.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const dir = path.dirname(new URL(import.meta.url).pathname);
const out = process.argv[2] ?? path.join(dir, '..', 'assets', 'images');
fs.mkdirSync(out, { recursive: true });
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const VALLEY = +(process.env.VALLEY ?? 0.78), SAGE_TOP = +(process.env.SAGE_TOP ?? 0.04);
const SAGE_PARALLEL_INNER = (process.env.PAR ?? "1") === "1";
const BG = '#0C0E0D';
const BONE = '#EDE6D6';
const SAGE = '#8FBF98';

// Mark on a 1000 box, centred at (500, 500). Two equal peaks (isosceles,
// mirrored about x=500), the valley on the baseline, and a smaller sage peak
// behind them whose legs run parallel to the white ones.
const W = 68; // stroke width
const half = 160, rise = 400; // outer legs: 160 across, 400 up
const base = 500 + rise / 2, top = base - rise;
const pL = 500 - 190, pR = 1000 - pL; // the two peaks
const fL = pL - half, fR = 1000 - fL; // the feet
const vY = top + rise * VALLEY; // the valley between the peaks sits above the baseline
// Sage apex; its legs run parallel to the outer legs until they meet the inner white legs.
const gTop = top + rise * SAGE_TOP;
function meet() {
  // sage left leg: (500,gTop) + u*(-half, rise); inner left leg: (pL,top) + v*(500-pL, vY-top)
  const ax = SAGE_PARALLEL_INNER ? -(500 - pL) : -half, ay = SAGE_PARALLEL_INNER ? vY - top : rise, bx = 500 - pL, by = vY - top;
  const cx = pL - 500, cy = top - gTop;
  const det = ax * -by - ay * -bx;
  const u = (cx * -by - cy * -bx) / det;
  return [500 + ax * u, gTop + ay * u];
}
const [gx, gy] = meet();

const GAP = 20; // dark knockout between the sage peak and the white strokes
function mark({ stroke = BONE, sage = SAGE, scale = 1 }) {
  const g = (d, c, w = W, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  const inner = `M${pL} ${top} L500 ${vY} L${pR} ${top}`;
  // The sage peak is cut away around the white strokes (a mask, so it also works on transparent assets).
  return `<defs><mask id="k" maskUnits="userSpaceOnUse" x="0" y="0" width="1000" height="1000">
      <rect width="1000" height="1000" fill="#fff"/>${g(inner, '#000', W + 2 * GAP)}</mask></defs>
  <g transform="translate(500 500) scale(${scale}) translate(-500 -500)">
    ${g(`M${gx} ${gy} L500 ${gTop} L${1000 - gx} ${gy}`, sage, W, 'mask="url(#k)"')}
    ${g(`M${fL} ${base} L${pL} ${top} L500 ${vY} L${pR} ${top} L${fR} ${base}`, stroke)}
  </g>`;
}

function svg({ bg, ...m }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="100%" height="100%">
  ${bg ? `<rect width="1000" height="1000" fill="${bg}"/>` : ''}${mark(m)}</svg>`;
}

function render(name, size, spec) {
  const file = svg(spec);
  const html = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'apex-icon-')), 'page.html');
  fs.writeFileSync(html, `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${file}`);
  execFileSync(CHROME, ['--headless', '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000',
    `--window-size=${size},${size}`, `--screenshot=${path.join(out, name)}`, `file://${html}`], { stdio: 'ignore' });
  fs.rmSync(html);
}

// iOS / store icon: opaque, mark about 70% wide (the corner mask and home screen grid read it well).
render('icon.png', 1024, { bg: BG, scale: 0.82 });
// The splash (splash-icon.png) is the wordmark from scripts/make-splash.py, not this mark.
// Android adaptive: content inside the 66% safe circle.
render('android-icon-foreground.png', 512, { scale: 0.62 });
render('android-icon-background.png', 512, { bg: BG, stroke: 'transparent', sage: 'transparent' });
render('android-icon-monochrome.png', 432, { stroke: '#FFFFFF', sage: '#FFFFFF', scale: 0.62 });
// Favicon: bolder, fills the tile.
render('favicon.png', 48, { bg: BG, scale: 0.92 });
