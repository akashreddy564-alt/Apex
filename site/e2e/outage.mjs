// What people see when Apex can't be reached at all: the stand-in server is
// stopped mid-visit, then started again. Run it last, with the demo up (app too).
//   node site/e2e/outage.mjs
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { API, CLUB, person, SITE, start } from "./kit.mjs";
import { APP, hiker } from "./app-kit.mjs";

// One key for both runs of the stand-in: the real server's doesn't change when it comes back.
const env = { ...process.env, DEV_SECRET: randomBytes(32).toString("hex") };
const pid = () => execFileSync("lsof", ["-ti", "tcp:54399", "-s", "tcp:listen"]).toString().trim();
const server = new URL("../../supabase/tests/dev-server.mjs", import.meta.url).pathname;
assert.match(execFileSync("ps", ["-o", "command=", "-p", pid()]).toString(), /dev-server\.mjs/, "only the stand-in may be stopped");
const up = async () => { for (let i = 0; i < 50; i++) { if (await fetch(`${API}/dev/code?email=x`).then(() => true, () => false)) return; await new Promise((r) => setTimeout(r, 200)); } throw new Error("the stand-in didn't come back"); };

const down = async (id) => { process.kill(Number(id)); while (await fetch(API).then(() => true, () => false)) await new Promise((r) => setTimeout(r, 100)); };
const boot = async () => { const it = spawn(process.execPath, [server], { stdio: "ignore", detached: true, env }); it.unref(); await up(); return it.pid; };
await down(pid());
const first = await boot();

const browser = await start();
let failed = 0;
const check = async (name, run) => { try { await run(); console.log(`ok    ${name}`); } catch (e) { failed++; console.log(`FAIL  ${name}\n      ${String(e.message).slice(0, 700)}`); } };
const web = await person(browser, "member");
const app = await hiker(browser, "member");
await web.page.goto(SITE + CLUB);
await web.page.getByText("Lantern Hill Walkers").filter({ visible: true }).first().waitFor();
await app.page.goto(APP + CLUB);
await app.page.getByText("Next outing").filter({ visible: true }).first().waitFor();

await down(first);
// Words only a member should see.
const PRIVATE = /New Year warm-up|Wednesday loop|member notes/i;
const text = (page) => page.evaluate(() => document.body.innerText);

await check("website: a club page says it didn't load, and shows nothing of the club", async () => {
  await web.page.goto(`${SITE}${CLUB}/outings`);
  await web.page.getByRole("button", { name: "Try again" }).waitFor({ timeout: 20000 });
  const said = await text(web.page);
  assert.doesNotMatch(said, PRIVATE);
  assert.doesNotMatch(said, /ECONNREFUSED|fetch failed|localhost/);
});
await check("app: the same, and a page already open comes down", async () => {
  await app.page.goto(`${APP}${CLUB}/outings`);
  await app.page.getByText("Try again").filter({ visible: true }).first().waitFor({ timeout: 25000 });
  assert.doesNotMatch(await text(app.page), PRIVATE);
});

const again = await boot();
await check("website: Try again brings it back, still signed in", async () => {
  await web.page.getByRole("button", { name: "Try again" }).click();
  await web.page.getByText("New Year warm-up").first().waitFor({ timeout: 10000 });
});
await check("app: Try again brings it back, still signed in", async () => {
  // Whichever is showing: the club's error, or "Couldn't load your profile" a few seconds later. One tap is enough.
  await app.page.getByText("Try again").last().click();
  await app.page.getByText("New Year warm-up").filter({ visible: true }).first().waitFor({ timeout: 10000 });
});
await browser.close();
await down(again);
console.log(failed ? `${failed} failed` : "all good (the stand-in is stopped now; restart the demo)");
process.exit(failed ? 1 : 0);
