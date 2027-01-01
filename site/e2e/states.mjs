// The quieter states: a brand new club, sessions that run out, switched off, mistakes in files.
//   node site/e2e/states.mjs     (can run beside clubs.mjs if started ten seconds apart, as one email gets one code; also changes the demo data)
//   OFF=http://localhost:3056 is a second copy of the site started with CLUBS_ENABLED=0
import assert from "node:assert/strict";

import { CLUB, person, SITE, SIZES, start } from "./kit.mjs";

const browser = await start();
let failed = 0, n = 0;
async function check(name, run) {
  try { await run(); n++; console.log(`ok    ${name}`); }
  catch (e) { failed++; console.log(`FAIL  ${name}\n      ${String(e.message ?? e).split("\n").slice(0, 10).join("\n      ")}`); }
}
const button = (page, name, exact = false) => page.getByRole("button", { name, exact });
const link = (page, name) => page.getByRole("link", { name });
const sees = (page, text) => page.getByText(text).first().waitFor();

async function newClub() {
  const { page } = await person(browser, "other");
  await check("a new club starts with routes, and can close and open again", async () => {
    await page.goto(`${SITE}/clubs/new`);
    await page.getByLabel("Club name").fill("Browser Ramblers <b>");
    await button(page, /Make|Start|Create/).click();
    await page.waitForURL(/\/clubs\/browser-ramblers/);
    await sees(page, "Browser Ramblers <b>");
    await sees(page, "Add a route you already lead");
    const home = page.url().split("?")[0];
    await page.goto(`${home}/routes/new`);
    await page.getByLabel("Route name").fill("Only One");
    await page.getByLabel(/Whole distance/).fill("3");
    await button(page, "Save as a draft").click();
    await page.getByRole("heading", { level: 1, name: "Only One" }).waitFor();
    await page.goto(`${home}/people`);
    await button(page, "Close this club").click();
    await button(page, "Close the club").click();
    await page.waitForURL(`${SITE}/clubs`);
    await page.goto(home);
    await sees(page, "Nothing here for you");
    await page.goto(`${SITE}/clubs`);
    await button(page, "Open it again").click();
    await link(page, /Browser Ramblers/).first().waitFor();
  });
}

async function drafts() {
  const { page } = await person(browser, "admin");
  await check("a draft outing can be deleted, and lands on the list", async () => {
    await page.goto(`${SITE}${CLUB}/find?q=quarry`);
    await link(page, "Quarry Overlook").first().click();
    await link(page, "Plan an outing here").click();
    await page.getByLabel("Day", { exact: true }).fill("2027-03-03");
    await button(page, "Save as a draft").click();
    await button(page, "Delete the draft").click();
    await button(page, "Delete the draft").click();
    await page.waitForURL(/\/outings$/);
    await page.getByRole("heading", { level: 1 }).waitFor();
  });
}

async function handover() {
  const { page } = await person(browser, "owner", "desktop");
  await check("offering the club is a question, and can be taken back", async () => {
    await page.goto(`${SITE}${CLUB}/people`);
    // The demo club starts with an offer waiting.
    await button(page, "Take the offer back").click();
    await page.getByLabel("Who to").selectOption({ index: 1 });
    await button(page, "Offer the club").click();
    await button(page, "Offer it").click();
    await sees(page, "You offered the club to Theo Larkspur");
    await button(page, "Take the offer back").click();
    await page.getByLabel("Who to").waitFor();
  });
}

async function sessions() {
  const { page, context } = await person(browser, "member");
  const edit = async (change) => {
    const all = (await context.cookies()).filter((c) => /auth-token(\.\d+)?$/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
    const raw = JSON.parse(Buffer.from(all.map((c) => c.value).join("").replace(/^base64-/, ""), "base64url").toString());
    change(raw);
    await context.clearCookies();
    await context.addCookies([{ ...all[0], name: all[0].name.replace(/\.\d+$/, ""), value: `base64-${Buffer.from(JSON.stringify(raw)).toString("base64url")}` }]);
  };
  await check("the session cookie can't be read by scripts", async () => {
    assert.ok((await context.cookies()).filter((c) => c.name.startsWith("sb-")).every((c) => c.httpOnly && c.sameSite === "Lax"));
    assert.equal(await page.evaluate(() => document.cookie), "");
  });
  await check("a session that ran out renews itself", async () => {
    await edit((s) => { s.expires_at = 1; });
    await page.goto(SITE + CLUB);
    await sees(page, "Next outing");
  });
  await check("one that can't be renewed asks to sign in, keeps what was typed, and then shows nothing", async () => {
    await page.goto(`${SITE}/settings`);
    await page.getByLabel("Name", { exact: true }).fill("Ravi T");
    await context.clearCookies();
    await button(page, "Save", true).click();
    await sees(page, /signed out/i);
    await page.goto(SITE + CLUB);
    await sees(page, "Sign in to see this page");
  });
  await check("a made-up session is refused", async () => {
    await context.clearCookies();
    const s = { access_token: `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from('{"sub":"00000000-0000-4000-8000-000000000001","exp":9999999999}').toString("base64url")}.AAAA`, refresh_token: "nope", expires_at: 9999999999, expires_in: 999999, token_type: "bearer", user: { id: "00000000-0000-4000-8000-000000000001" } };
    await context.addCookies([{ name: "sb-localhost-auth-token", value: `base64-${Buffer.from(JSON.stringify(s)).toString("base64url")}`, domain: "localhost", path: "/" }]);
    await page.goto(SITE + CLUB);
    await sees(page, "Sign in to see this page");
  });
}

async function bigFile() {
  const { page } = await person(browser, "leader");
  await check("a big recording can be stopped while it's being read, and the page stays usable", async () => {
    const at = Date.parse("2026-07-04T12:00:00Z");
    const pts = Array.from({ length: 200_000 }, (_, i) => `<trkpt lat="${(34 + i * 1e-6).toFixed(6)}" lon="-84"><ele>300</ele><time>${new Date(at + i * 1000).toISOString()}</time></trkpt>`).join("");
    const buffer = Buffer.from(`<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>${pts}</trkseg></trk></gpx>`);
    await page.goto(`${SITE}/import`);
    await page.setInputFiles("input[type=file]", { name: "big.gpx", mimeType: "application/gpx+xml", buffer });
    await button(page, /^(Stop|Cancel)/).click();
    await button(page, "Choose files").waitFor();
    await page.setInputFiles("input[type=file]", { name: "big.gpx", mimeType: "application/gpx+xml", buffer });
    await page.getByText("Is this right?").waitFor({ timeout: 20_000 });
  });
}

async function off() {
  if (!process.env.OFF) return console.log("skip  switched off (no OFF address)");
  const page = await (await browser.newContext({ viewport: SIZES.phone })).newPage();
  await check("switched off: every page says so, and none asks for an email", async () => {
    for (const path of ["/clubs", CLUB, "/dashboard", "/rankings", "/import", "/settings", "/sign-in"]) {
      await page.goto(process.env.OFF + path);
      await sees(page, "Clubs aren’t open right now");
      assert.equal(await page.getByLabel("Email").count(), 0, path);
    }
  });
}

await Promise.all([newClub(), drafts(), handover(), sessions(), bigFile(), off()]);
await browser.close();
console.log(`\n${n} ok, ${failed} failed`);
process.exit(failed ? 1 : 0);
