// The app's club screens and ranking filters, in a browser at phone size, against
// the stand-in server and made-up people. Not a check of a real iPhone.
//   SHOTS=<folder> also saves pictures. Reseed before each run.
import assert from "node:assert/strict";
import { start, wide } from "./kit.mjs";
import { APP, codeFor, hiker } from "./app-kit.mjs";

const CLUB = "/clubs/lantern-hill-walkers";
const b = await start();
let failed = 0;
async function check(name, run) {
  try {
    await run();
    console.log(`ok    ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")}`);
  }
}
async function someone(name) {
  const who = await hiker(b, name);
  const { page } = who;
  // A welcome card every new hiker gets, over whatever is open.
  await page.addLocatorHandler(page.getByRole("button", { name: "Wear it" }), (wear) => wear.click());
  return {
    ...who,
    go: (path) => page.goto(APP + path, { waitUntil: "load" }),
    see: (text) => page.getByText(text).filter({ visible: true }).first().waitFor(),
    tap: (name) => page.getByRole("button", { name }).filter({ visible: true }).first().click(),
    shot: async (name) => process.env.SHOTS && (await page.waitForTimeout(600), await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` })),
  };
}

const people = { m: someone("member"), l: someone("leader"), x: someone("removed"), a: someone("asked"), none: someone(null) };
for (const k of Object.keys(people)) people[k] = await people[k];
const { m, l, x, a, none } = people;
let route, outing;

await Promise.all([
  (async () => {
    await check("a member finds clubs on Social and opens theirs", async () => {
      await m.go("/social");
      await m.page.getByRole("tab", { name: "Clubs" }).click();
      await m.tap(/^Lantern Hill Walkers/);
      await m.page.waitForURL(`**${CLUB}`);
      await m.see("Next outing");
      await m.shot("app-club");
    });
    await check("the Wednesday search gives the short loop and not the long one", async () => {
      await m.tap(/^Wednesday social, 4/);
      await m.see(/^\d+ routes?$/);
      await m.see("Kettle Short Loop");
      await m.page.waitForTimeout(700);
      // The club's own page is still there underneath, so only what shows counts.
      assert.equal(await m.page.getByText("Kettle Long Loop").filter({ visible: true }).count(), 0);
      await m.see(/Matches your 4–5 mi range/);
      assert.ok((await wide(m.page)) <= 0);
      await m.shot("app-find");
    });
    await check("saving a route stays saved", async () => {
      await m.tap(/^Kettle Short Loop/);
      await m.see("What it’s like");
      route = new URL(m.page.url()).pathname;
      await m.tap(/^Save for me$/);
      await m.see("Saved for me");
      await m.shot("app-route");
      await m.go("/my-hikes");
      await m.see("Saved club routes");
      await m.see("Kettle Short Loop");
    });
    await check("answering the last outing takes three taps, and can be changed", async () => {
      await m.go(CLUB);
      await m.tap(/^(I went on this hike|Edit response)$/);
      await m.page.waitForURL("**/outings/*");
      outing = new URL(m.page.url()).pathname;
      await m.tap(/^I did the whole route/);
      await m.tap(/^Yes$/);
      await m.shot("app-answer");
      await m.tap(/^Save my answer$/);
      await m.see("Again? Yes");
      await m.tap(/^Edit response$/);
      await m.tap(/^Maybe$/);
      await m.tap(/^Save my answer$/);
      await m.see("Again? Maybe");
    });
    await check("nothing about a club is written to the phone", async () => {
      // Public trails are kept, and two share a word with the made-up club.
      await m.page.waitForTimeout(1500);
      const kept = await m.page.evaluate(() => JSON.stringify(localStorage));
      for (const secret of ["Lantern Hill Walkers", "lantern-hill-walkers", "Kettle Short Loop", "Wednesday social", "walks.example"]) assert.ok(!kept.includes(secret), secret);
    });
    await check("with no connection, the club comes down and an answer isn't kept for later", async () => {
      await m.go(CLUB);
      await m.tap(/^(I went on this hike|Edit response)$/);
      await m.page.waitForURL("**/outings/*");
      await m.tap(/^Edit response$/);
      await m.tap(/^No$/);
      await m.context.setOffline(true);
      const before = m.asked.length;
      await m.tap(/^Save my answer$/);
      await m.see(/Changes aren’t saved for later/);
      // Any other club page now: what was there comes down, and it can be asked for again.
      await m.page.goBack();
      await m.see(/You’re offline/);
      assert.equal(await m.page.getByText("Next outing").filter({ visible: true }).count(), 0);
      await m.context.setOffline(false);
      await m.tap(/^Try again$/);
      await m.see("Next outing");
      await m.page.waitForTimeout(1500);
      assert.equal(m.asked.slice(before + 1).filter((r) => r.name === "answer_club_hike").length, 0);
      await m.go(outing);
      await m.see("Again? Maybe");
    });
    await check("rankings filter by effort, and a trail links to its place", async () => {
      await m.go("/log?view=rankings");
      await m.tap(/^Filter by effort and distance$/);
      await m.tap(/^Moderate$/);
      await m.see(/^#1 of \d+ moderate hikes, #\d+ overall$/);
      assert.ok((await wide(m.page)) <= 0);
      await m.page.getByText(/^#1 of \d+ moderate/).first().scrollIntoViewIfNeeded();
      await m.shot("app-rankings");
      await m.page.getByRole("button", { name: /, #1 of \d+ moderate/ }).first().click();
      await m.page.waitForURL("**/trail/*");
      const place = m.page.getByRole("button", { name: /^#1 of \d+ moderate hikes you’ve ranked/ });
      await place.scrollIntoViewIfNeeded();
      await m.shot("app-trail");
      await place.click();
      const top = m.page.getByText(/^#1 of \d+ moderate hikes, #\d+ overall$/).filter({ visible: true }).last();
      await top.waitFor();
      await m.page.waitForTimeout(600);
      const { y } = await top.boundingBox();
      assert.ok(y > 0 && y < 700, `the list is on the screen, not at ${y}`);
    });
    await check("a link to rank one hike opens the ranking steps", async () => {
      const id = await m.page.evaluate(() => JSON.parse(localStorage["apex-trail-cache"]).state.logs[0].id);
      await m.go(`/log?view=rankings&rank=${id}`);
      await m.see(/^(How was it\?|Rank again|Keep it at|Where does|Already ranked)|Loved/);
      await m.shot("app-rank-one");
    });
    await check("the friends list filters on the server", async () => {
      await m.go("/social");
      await m.tap(/^Filter by effort and distance$/);
      await m.tap(/^Moderate$/);
      await m.see(/^#1 of \d+ moderate hikes?$|^No trail on this list fits that\.$/);
      assert.ok(m.asked.some((r) => r.name === "friends_trail_board_by"));
      await m.shot("app-friends");
    });
  })(),
  (async () => {
    // The "are you sure" box is native, so closing itself is tested in tests/clubs.test.tsx.
    await check("a leader is asked to close an outing that's over", async () => {
      await l.go(CLUB);
      await l.see("Close outing");
      await l.shot("app-leader");
      await l.tap(/^Close outing$/);
      await l.see("We walked it as planned");
      await l.see("It was different on the day");
    });
  })(),
  (async () => {
    await check("someone removed sees nothing, on any page", async () => {
      await x.go(CLUB);
      await x.see("Nothing here for you");
      assert.equal(await x.page.getByText("Lantern").count(), 0);
      await x.go(`${CLUB}/find`);
      await x.see("Nothing here for you");
    });
  })(),
  (async () => {
    await check("someone waiting sees that they’re waiting, and no club", async () => {
      await a.go("/clubs");
      await a.see("Waiting for someone in the club to say yes");
      await a.shot("app-waiting");
      await a.go(CLUB);
      await a.see("Nothing here for you");
    });
  })(),
  (async () => {
    await check("signed out, a club link asks to sign in and keeps its place", async () => {
      await none.go(`${CLUB}/outings`);
      await none.see("Sign in to see this");
      assert.equal(new URL(none.page.url()).pathname, `${CLUB}/outings`);
      assert.equal(none.asked.filter((r) => /club/.test(r.name)).length, 0);
      await none.shot("app-signed-out");
    });
    await check("signing in goes back to the page they came for", async () => {
      await none.tap(/^Sign in$/);
      await none.page.waitForURL("**/account*");
      const email = "admin@demo.test";
      await none.page.getByLabel("Email", { exact: true }).fill(email);
      await none.page.getByRole("button", { name: "Send magic link", exact: true }).click();
      const code = none.page.getByLabel("Code from the email", { exact: true });
      await code.waitFor();
      await code.fill(await codeFor(email));
      await none.page.getByRole("button", { name: "Sign in with code", exact: true }).click();
      await none.page.waitForURL(`**${CLUB}/outings`);
      await none.see("New Year warm-up");
    });
  })(),
]);
await check("a removed member with a saved link to a route or outing gets nothing", async () => {
  for (const path of [route, outing]) {
    await x.go(path);
    await x.see("Nothing here for you");
  }
});
await check("the app raised no errors", async () => assert.deepEqual([...m.complaints, ...l.complaints, ...x.complaints, ...a.complaints, ...none.complaints], []));
await b.close();
console.log(failed ? `${failed} failed` : "All good");
process.exit(failed ? 1 : 0);
