import { HIKE } from "@/lib/georgia";

const W = 1080;
const H = 1920;
const PAPER = "#f5f1e8";
const INK = "#1c211e";
const CLIMB = "#94552a";
const MUTED = "#5e5f58";

/** Topo rings: loops around one point that wobble a little more as they grow. */
function rings(g: CanvasRenderingContext2D, cx: number, cy: number) {
  g.strokeStyle = CLIMB;
  g.lineWidth = 2;
  for (let i = 1; i < 26; i++) {
    g.globalAlpha = 0.16;
    g.beginPath();
    for (let a = 0; a <= 180; a++) {
      const t = (a / 180) * Math.PI * 2;
      const r = i * 46 * (1 + 0.13 * Math.sin(3 * t + i * 0.18) + 0.07 * Math.cos(5 * t - i * 0.25));
      g.lineTo(cx + Math.cos(t) * r * 1.25, cy + Math.sin(t) * r);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** One trail's line, scaled up from its 160 x 100 box. */
function route(g: CanvasRenderingContext2D, d: string, x: number, y: number, scale: number, color: string, width: number) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.strokeStyle = color;
  g.lineWidth = width / scale;
  g.lineJoin = "round";
  g.lineCap = "round";
  g.stroke(new Path2D(d));
  g.restore();
}

/** Biggest size at which the words fit. */
function fit(g: CanvasRenderingContext2D, words: string, font: (px: number) => string, from: number, width: number): number {
  let px = from;
  do g.font = font(px);
  while (g.measureText(words).width > width && (px -= 2) > 24);
  return px;
}

/** Your top five as a story-sized picture (1080 x 1920). */
export async function drawPoster(ranked: readonly string[]): Promise<Blob | null> {
  const css = getComputedStyle(document.body);
  const display = getComputedStyle(document.documentElement).getPropertyValue("--font-bricolage").trim() || "sans-serif";
  const ui = css.fontFamily;
  const d = (px: number) => `800 ${px}px ${display}`;
  const u = (px: number) => `600 ${px}px ${ui}`;
  await Promise.all([document.fonts.load(d(80)), document.fonts.load(u(40))]).catch(() => undefined);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) return null;
  const hikes = ranked.slice(0, 5).flatMap((slug) => HIKE.get(slug) ?? []);
  const first = hikes[0];
  if (!first) return null;

  g.fillStyle = PAPER;
  g.fillRect(0, 0, W, H);
  rings(g, 760, 560);

  // Instagram covers roughly the top and bottom 250 px of a story.
  g.fillStyle = INK;
  g.textBaseline = "alphabetic";
  g.font = d(58);
  g.fillText(hikes.length === 5 ? "My top 5 hikes in Georgia" : "My best hikes in Georgia", 80, 330);

  if (first.route) route(g, first.route, 140, 390, 5, CLIMB, 11);
  const y1 = first.route ? 1010 : 760;
  const size = fit(g, first.name, d, 150, W - 160);
  g.fillStyle = INK;
  g.font = d(size);
  g.fillText(first.name, 76, y1);
  g.fillStyle = CLIMB;
  g.font = u(40);
  g.fillText(`No. 1 · ${first.place}`, 80, y1 + 66);

  const rows = hikes.slice(1);
  const top = y1 + 130;
  const step = Math.min(132, (1600 - top) / Math.max(1, rows.length));
  rows.forEach((hike, i) => {
    const y = top + i * step;
    g.fillStyle = "#ddd4c2";
    g.fillRect(80, y, W - 160, 2);
    g.fillStyle = CLIMB;
    g.font = d(54);
    g.fillText(String(i + 2), 80, y + step / 2 + 20);
    g.fillStyle = INK;
    g.font = d(fit(g, hike.name, d, 54, 600));
    g.fillText(hike.name, 160, y + step / 2 + 20);
    if (hike.route) route(g, hike.route, 830, y + step / 2 - 45, 0.95, MUTED, 4);
  });

  g.fillStyle = INK;
  g.font = d(44);
  g.fillText("Think I’m wrong? Rank yours.", 80, 1684);
  g.fillStyle = MUTED;
  g.font = u(36);
  g.fillText("hikeapex.com/georgia", 80, 1738);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
