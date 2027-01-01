// Serves a finished web build of the app (npx expo export --platform web) on this computer only.
//   node e2e/serve-app.mjs <folder> [port]
import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";

const root = normalize(process.argv[2] ?? "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".ico": "image/x-icon" };

/** /clubs/a/routes/b is the file clubs/[slug]/routes/[id].html. */
async function page(parts, dir = root) {
  const [first = "index", ...rest] = parts;
  const names = await readdir(dir).catch(() => []);
  if (!rest.length) {
    const file = [`${first}.html`, ...names.filter((n) => /^\[.+\]\.html$/.test(n))].find((n) => names.includes(n));
    return file ? join(dir, file) : names.includes(first) ? join(dir, first, "index.html") : names.filter((n) => /^\[.+\]$/.test(n)).map((n) => join(dir, n, "index.html"))[0];
  }
  for (const n of [first, ...names.filter((x) => /^\[.+\]$/.test(x))]) {
    const found = names.includes(n) && (await page(rest, join(dir, n)));
    if (found) return found;
  }
}
createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const file = extname(path) ? normalize(join(root, path)) : await page(path.split("/").filter(Boolean));
  const body = file?.startsWith(root + sep) && (await readFile(file).catch(() => null));
  if (!body) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body);
}).listen(Number(process.argv[3] ?? 43127), "localhost");
