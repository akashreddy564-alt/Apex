// Renders og/og-card.html to public/og-home.png (1200×630) with headless Chrome.
// Run from site/:  node og/render.mjs           the home card
//                  node og/render.mjs georgia   og/og-georgia.html to public/og-georgia.png
//
// LinkedIn caches the preview image by URL, even through Post Inspector. When the
// card changes, give it a new file name here and in app/layout.tsx and app/i/[id]/page.tsx.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const georgia = process.argv[2] === "georgia";
const src = path.join(here, georgia ? "og-georgia.html" : "og-card.html");
const out = path.join(here, "..", "public", georgia ? "og-georgia.png" : "og-home.png");
const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

execFileSync(chrome, [
  "--headless=new",
  "--disable-gpu",
  "--hide-scrollbars",
  "--allow-file-access-from-files",
  "--force-device-scale-factor=1",
  "--window-size=1200,630",
  // Leaves time for the Google Fonts to load before the shot.
  "--virtual-time-budget=8000",
  `--screenshot=${out}`,
  `file://${src}`,
], { stdio: "inherit" });

console.log(`wrote ${out}`);
