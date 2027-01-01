// The whole club story in a real browser, with separate people.
//   supabase/tests/run.sh dev_seed.sql   (first, every time: this changes the demo club)
//   node site/e2e/clubs.mjs
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { CLUB, person, SITE, signIn, SIZES, start, wide } from "./kit.mjs";

const AXE = new URL("../node_modules/axe-core/axe.min.js", import.meta.url);
const browser = await start();
const people = {};
const failures = [];
let n = 0;
async function check(name, run) {
  const from = Date.now();
  try {
    await run();
    n++;
    console.log(`ok    ${name} (${Date.now() - from} ms)`);
  } catch (e) {
    failures.push(name);
    console.log(`FAIL  ${name}\n      ${String(e.message ?? e).split("\n").slice(0, 12).join("\n      ")}`);
    for (const [who, p] of Object.entries(people)) await p.page.screenshot({ path: `${process.env.SHOTS ?? "."}/fail-${failures.length}-${who}.png` }).catch(() => undefined);
  }
}
const button = (page, name, exact = false) => page.getByRole("button", { name, exact });
const link = (page, name) => page.getByRole("link", { name });
const sees = (page, text) => page.getByText(text).first().waitFor({ timeout: 6000 });
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/New_York" });

const gpx = ({ name = "Test walk", lat = 34.7, points = 160, from = "2026-08-02T14:00:00Z", type = "trk" } = {}) => {
  const at = Date.parse(from);
  const pts = Array.from({ length: points }, (_, i) => `<${type === "trk" ? "trkpt" : "rtept"} lat="${(lat + Math.sin((i / (points - 1)) * 2 * Math.PI) * 0.011).toFixed(6)}" lon="${(-83.9 + Math.cos((i / (points - 1)) * 2 * Math.PI) * 0.013).toFixed(6)}"><ele>${500 + Math.round(40 * Math.sin((i / (points - 1)) * Math.PI))}</ele>${type === "trk" ? `<time>${new Date(at + i * 45_000).toISOString()}</time>` : ""}</${type === "trk" ? "trkpt" : "rtept"}>`).join("");
  return Buffer.from(`<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><${type}><name>${name}</name>${type === "trk" ? `<trkseg>${pts}</trkseg>` : pts}</${type}></gpx>`);
};
const file = (name, buffer) => ({ name, mimeType: "application/gpx+xml", buffer });

await Promise.all(["owner", "leader", "member", "other", "removed"].map(async (who) => (people[who] = await person(browser, who))));
people.fresh = await person(browser, null);
const { owner, leader, member, other, removed, fresh } = Object.fromEntries(Object.entries(people).map(([k, p]) => [k, p.page]));

await check("signed out: nothing about the club, never cached, and sign-in comes back here", async () => {
  const res = await fetch(SITE + CLUB);
  const html = await res.text();
  assert.match(res.headers.get("cache-control"), /no-store/);
  assert.equal(res.headers.get("referrer-policy"), "same-origin");
  assert.ok(!/Lantern Hill Walkers|Kettle/.test(html));
  await fresh.goto(SITE + CLUB);
  await sees(fresh, "Sign in to see this page");
  assert.ok((await fresh.getByText("Sign in to see this page").first().boundingBox()).x >= 16, "the form keeps clear of the edge");
});

await check("someone in no club, and someone removed, get the same answer as for a made-up club", async () => {
  for (const page of [other, removed]) {
    await page.goto(SITE + CLUB);
    await sees(page, "Nothing here for you");
    const a = await page.locator("main").innerText();
    await page.goto(`${SITE}/clubs/no-such-club`);
    await sees(page, "Nothing here for you");
    assert.equal(a, await page.locator("main").innerText());
  }
});

let invite;
await check("the owner makes an invite, shown once", async () => {
  await owner.goto(`${SITE}${CLUB}/people`);
  await owner.getByLabel("What’s it for? (optional)").fill("Browser check");
  await button(owner, "Make a link").click();
  invite = await owner.getByLabel("Invite link", { exact: true }).inputValue();
  assert.match(invite, /\/clubs\/join#[A-Za-z0-9_-]{32}$/);
  await owner.reload();
  await sees(owner, "Browser check");
  assert.equal(await owner.getByLabel("Invite link", { exact: true }).count(), 0);
  assert.ok(!(await owner.content()).includes(invite.split("#")[1]));
});

let code;
await check("an invite: out of the address at once, kept through sign-in, and only asks", async () => {
  const asked = [];
  fresh.on("request", (r) => asked.push(r.url() + (r.headers().referer ?? "")));
  await fresh.goto(invite);
  await fresh.waitForFunction(() => !location.hash);
  await sees(fresh, "Sign in, then ask to join");
  await signIn(fresh, "fresh@demo.test");
  if (await fresh.getByLabel("Year you were born").isVisible({ timeout: 1500 }).catch(() => false)) throw new Error("fresh@ should have an account");
  await button(fresh, "Ask to join").click();
  await sees(fresh, "You’ve asked to join");
  code = (await fresh.locator("main").innerText()).match(/\b[0-9A-F]{6}\b/)[0];
  assert.ok(!asked.some((u) => u.includes(invite.split("#")[1])), "the secret is never in an address sent anywhere");
  assert.equal(await fresh.evaluate(() => sessionStorage.length), 0);
  await fresh.goto(SITE + CLUB);
  await sees(fresh, "Nothing here for you");
});

await check("the owner matches the code and lets them in", async () => {
  await owner.reload();
  const row = owner.getByRole("listitem").filter({ hasText: code });
  await row.getByRole("button", { name: /^Let in/ }).click();
  await row.waitFor({ state: "detached" });
  await fresh.goto(SITE + CLUB);
  await sees(fresh, "Next outing");
});

await check("a member can't reach admin or leader pages", async () => {
  for (const path of ["/people", "/outings/new", "/routes/new", "/routes"]) {
    await member.goto(SITE + CLUB + path);
    await sees(member, "Nothing here for you");
  }
});

await check("Wednesday social finds the short loop and never the long one", async () => {
  await member.goto(SITE + CLUB);
  await link(member, /Wednesday social.*4–5 mi/).click();
  await link(member, "Kettle Short Loop").waitFor();
  assert.equal(await link(member, /Kettle Long Loop/).count(), 0);
  await sees(member, "Matches your 4–5 mi range");
  await button(member, "Narrow it down").or(button(member, "Change", true)).click();
  await button(member, "Vigorous pace").click();
  await button(member, "Social pace").click();
  await button(member, "Saturday, longer").click();
  await link(member, /Kettle Long Loop/).waitFor();
  assert.equal(await link(member, "Kettle Short Loop").count(), 0);
  assert.match(member.url(), /min=\d+/);
  assert.ok(!/lon|lat|near/.test(member.url()));
});

await check("filters survive a reload, and a hopeless search says so", async () => {
  await member.reload();
  await link(member, /Kettle Long Loop/).waitFor();
  await member.getByLabel("Route or place name").fill("zzzz");
  await sees(member, "Nothing fits all of that.");
  await button(member, "See every route").click();
  await sees(member, /\d+ routes/);
});

let route, outing;
await check("a leader makes a route from a file, and the track never leaves the browser", async () => {
  const sent = [];
  leader.on("request", (r) => sent.push(r.postData() ?? ""));
  await leader.goto(`${SITE}${CLUB}/routes/new`);
  await leader.setInputFiles("input[type=file]", file("loop.gpx", gpx({ name: "<img src=x onerror=alert(1)> Creek loop" })));
  await sees(leader, "Is this it?");
  await button(leader, "Use", true).click();
  const name = leader.getByLabel("Route name");
  assert.match(await name.inputValue(), /Creek loop/);
  await name.fill("Browser Creek Loop");
  await button(leader, "Social pace").click();
  await button(leader, "Share with the club").click();
  await leader.getByRole("heading", { level: 1, name: "Browser Creek Loop" }).waitFor();
  route = leader.url();
  assert.ok(!sent.some((b) => /34\.7\d{3}|trkpt/.test(b)), "no points were sent");
});

await check("plan from that route without retyping; a bad signup link is refused", async () => {
  await link(leader, "Plan an outing here").click();
  await leader.getByLabel("Day", { exact: true }).fill(day(-1));
  await leader.getByLabel("Title (optional)").fill("Browser outing");
  await leader.getByLabel("Official signup link (optional)").fill("javascript:alert(1)");
  await button(leader, "Record as done").click();
  await sees(leader, "Use the full address, starting with https://");
  await leader.getByLabel("Official signup link (optional)").fill("");
  await button(leader, "Save as a draft").click();
  await leader.getByRole("heading", { level: 1, name: "Browser outing" }).waitFor();
  outing = leader.url();
  await member.goto(outing);
  await sees(member, "Nothing here for you");
});

await check("close it as walked, and it counts once", async () => {
  await button(leader, "Close outing").click();
  await sees(leader, "Were you there?");
  await sees(leader, "Totals show here once at least five members have answered.");
});

await check("a member answers in a few taps, then edits it", async () => {
  await member.goto(outing);
  await member.getByLabel("I did the whole route").check();
  await button(member, "Yes", true).click();
  await button(member, "Harder").click();
  await button(member, "Footing").click();
  await button(member, "Add a private note to the leader").click();
  await member.getByLabel("Note to the leader").fill("Thanks. The second bridge was slick.");
  await button(member, "Save my answer").click();
  await sees(member, "Your answer");
  await button(member, "Edit my answer").click();
  await member.getByLabel("I did part of it").check();
  await member.getByLabel(/About how far/).fill("99");
  await button(member, "Save my answer").click();
  await sees(member, "The whole outing was");
  await member.getByLabel(/About how far/).fill("1");
  await button(member, "Save my answer").click();
  await sees(member, "You did part of it, 1.0 mi");
});

await check("the note reaches the leader who ran it, and nobody else", async () => {
  await leader.reload();
  await sees(leader, "The second bridge was slick.");
  await owner.goto(outing);
  await sees(owner, "Were you there?");
  assert.ok(!(await owner.content()).includes("second bridge was slick"));
});

await check("two tabs: the older answer doesn't win", async () => {
  const two = await people.member.context.newPage();
  await two.goto(outing);
  await button(two, "Edit my answer").click();
  await button(member, "Edit my answer").click();
  await member.getByLabel("I did the whole route").check();
  await button(member, "Save my answer").click();
  await sees(member, "You did the whole route");
  await two.getByLabel("I didn’t go").check();
  await button(two, "Save my answer").click();
  await sees(two, "You already answered this on another device");
  await two.close();
});

await check("a correction says what changed and asks members to look again", async () => {
  await button(leader, "Correct something").click();
  await leader.getByLabel("It was different on the day").check();
  await leader.getByLabel("Distance (mi)").fill("2");
  await button(leader, "Save the correction").click();
  await sees(leader, "Say what you changed");
  await leader.getByLabel("What did you correct?").fill("We turned back at the bridge");
  await button(leader, "Save the correction").click();
  await sees(leader, "We turned back at the bridge");
  await member.reload();
  await sees(member, "The leader changed this outing after you answered");
});

await check("doing it again brings the route, not the answers, notes or link", async () => {
  await link(leader, "Do it again").click();
  await leader.getByRole("heading", { name: "Do it again" }).waitFor();
  assert.equal(await leader.getByLabel("Title (optional)").inputValue(), "Browser outing");
  assert.equal(await leader.getByLabel("Day", { exact: true }).inputValue(), "");
  assert.equal(await leader.getByLabel("Official signup link (optional)").inputValue(), "");
  await leader.getByLabel("Day", { exact: true }).fill(day(9));
  await leader.getByLabel("Official signup link (optional)").fill("https://signup.example/walk?x=1");
  await button(leader, "Post to members").click();
  await link(leader, /Open official signup/).waitFor();
  await button(leader, "Copy a summary").click();
  const text = await leader.getByLabel("Read it over first").inputValue();
  assert.match(text, /Browser outing/);
  assert.ok(!/bridge/.test(text));
});

await check("compare, shortlist, and plan one of them", async () => {
  await leader.goto(`${SITE}${CLUB}/find?q=kettle`);
  await leader.getByLabel("Compare Kettle Short Loop").check();
  await leader.getByLabel(/Compare Kettle Long/).check();
  await link(leader, "Compare 2").click();
  await leader.getByRole("heading", { name: "Side by side" }).waitFor();
  await leader.getByLabel("Name", { exact: true }).fill("Browser shortlist");
  await button(leader, "Save the shortlist").click();
  await leader.getByRole("heading", { level: 1, name: "Browser shortlist" }).waitFor();
  const at = leader.url();
  await member.goto(at);
  await sees(member, "Nothing here for you");
  await link(leader, "Plan this one").first().click();
  await sees(leader, "Kettle Short Loop");
});

await check("import: preview, cancel, save, then the same file adds nothing", async () => {
  await member.goto(`${SITE}/import`);
  const one = file("one.gpx", gpx({ name: "Import check", from: "2026-08-02T14:00:00Z" }));
  await member.setInputFiles("input[type=file]", one);
  await sees(member, "Is this right?");
  await button(member, "Cancel", true).click();
  await member.setInputFiles("input[type=file]", one);
  await button(member, "Save 1 just for me").click();
  await sees(member, "1 hike saved");
  await button(member, "Import more").click();
  await member.setInputFiles("input[type=file]", one);
  await button(member, "Save 1 just for me").click();
  await sees(member, "here already");
});

await check("import: a likely copy waits for an answer; plans aren't hikes; bad files say why", async () => {
  await button(member, "Import more").click();
  await member.setInputFiles("input[type=file]", [
    file("watch.gpx", gpx({ name: "Same walk, other watch", from: "2026-08-02T14:03:00Z" })),
    file("plan.gpx", gpx({ name: "Someday", type: "rte", lat: 35.2 })),
    file("bad.gpx", Buffer.from('<!DOCTYPE gpx [<!ENTITY x "y">]><gpx><trk/></gpx>')),
    file("no.gpx", Buffer.from("hello")),
  ]);
  await sees(member, "2 files left out");
  await sees(member, "A planned route.");
  await button(member, /^Save 1 just for me/).click();
  await sees(member, "The same hike twice?");
  await button(member, "Different, keep both").click();
  await sees(member, "1 hike saved");
  await link(member, "See my hikes").click();
  await sees(member, "Same walk, other watch");
  await sees(member, "You said you went, with Lantern Hill Walkers");
});

await check("rankings: a hike far down the list comes first once it's filtered", async () => {
  await member.goto(`${SITE}/rankings`);
  await button(member, "Moderately strenuous").click();
  await sees(member, /#1 of \d+ moderately strenuous hikes?, #\d+ overall/);
  await button(member, "Friends").click();
  await member.waitForURL(/show=friends/);
  await sees(member, /Ranked by|No ranked hikes fit that/i);
});

await check("offline: a save fails out loud and nothing is sent later", async () => {
  await fresh.goto(outing);
  await fresh.getByLabel("I did the whole route").check();
  await people.fresh.context.setOffline(true);
  await button(fresh, "Save my answer").click();
  await sees(fresh, /couldn’t be reached|offline|connection/i);
  await people.fresh.context.setOffline(false);
  await fresh.reload();
  await sees(fresh, "Were you there?");
});

await check("removed: the next click finds nothing, and the old link doesn't help", async () => {
  await owner.goto(`${SITE}${CLUB}/people`);
  await owner.getByLabel("Find a member").fill("fresh");
  const row = owner.getByRole("listitem").filter({ hasText: "@fresh" }).first();
  await row.getByRole("button", { name: /^Change/ }).click();
  await button(owner, "Remove from the club").click();
  await button(owner, "Remove", true).click();
  await sees(owner, "Nobody by that name.");
  await fresh.goto(SITE + CLUB);
  await sees(fresh, "Nothing here for you");
  await fresh.goto(invite);
  await button(fresh, "Ask to join").click();
  await sees(fresh, "You can’t ask with this link");
});

await check("keyboard: skip link, visible focus, and a question that closes with Escape", async () => {
  await member.goto(SITE + CLUB);
  await member.keyboard.press("Tab");
  assert.match(await member.evaluate(() => document.activeElement.textContent), /skip/i);
  await button(member, "Leave this club").focus();
  await member.keyboard.press("Enter");
  await button(member, "Leave the club").waitFor();
  await member.keyboard.press("Escape");
  await button(member, "Leave the club").waitFor({ state: "detached" });
  assert.equal(await member.evaluate(() => document.activeElement.textContent.slice(0, 40)), "Leave this club");
});

await check("signing out: Back shows nothing of theirs", async () => {
  await other.goto(`${SITE}/dashboard`);
  await sees(other, "What you’ve hiked");
  await other.goto(`${SITE}/settings`);
  await button(other, "Sign out", true).click();
  await sees(other, "Your club’s hikes, remembered");
  await other.goBack();
  await other.waitForTimeout(600);
  assert.ok(!/other@demo\.test|What you’ve hiked/.test(await other.locator("body").innerText()));
});

await check("every page fits 320 to 1360 wide, with nothing the checker calls serious", async () => {
  const pages = ["/clubs", CLUB, `${CLUB}/find`, `${CLUB}/outings`, `${CLUB}/people`, `${CLUB}/outings/new`, `${CLUB}/routes/new`, route.slice(SITE.length), outing.slice(SITE.length), "/dashboard", "/rankings", "/import", "/settings"];
  const axe = existsSync(AXE) ? readFileSync(AXE, "utf8") : null;
  const wrong = [];
  await Promise.all(
    Object.entries(SIZES).map(async ([size, viewport]) => {
      const page = await people.owner.context.newPage();
      await page.setViewportSize(viewport);
      for (const path of pages) {
        await page.goto(SITE + path, { waitUntil: "load" });
        await page.locator("main h1, main h2").first().waitFor();
        const over = await wide(page);
        if (over > 0) wrong.push(`${size} ${path} is ${over}px too wide`);
        if (!axe || size === "small" || size === "tablet") continue;
        await page.evaluate(axe);
        const found = await page.evaluate(() => window.axe.run(document, { resultTypes: ["violations"] }));
        for (const v of found.violations) if (["serious", "critical"].includes(v.impact)) wrong.push(`${v.id} ${size} ${path}: ${v.nodes.slice(0, 2).map((x) => x.html.slice(0, 140)).join(" | ")}`);
      }
      await page.close();
    }),
  );
  assert.deepEqual(wrong, []);
});

await check("no page complained in its console", async () => {
  const all = Object.values(people).flatMap((p) => p.complaints).filter((c) => !/net::ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(c));
  assert.deepEqual(all, []);
});

await browser.close();
console.log(`\n${n} ok, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
