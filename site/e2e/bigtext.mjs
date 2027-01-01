// The website with text twice as large, at 390 wide: nothing may run off the
// side or be cut off. Needs the demo.   SHOTS=folder node site/e2e/bigtext.mjs
import { CLUB, person, SITE, start } from "./kit.mjs";

const browser = await start();
const { page } = await person(browser, "leader");
let failed = 0;
for (const path of ["/clubs", CLUB, `${CLUB}/find`, `${CLUB}/routes`, `${CLUB}/routes/new`, `${CLUB}/outings`, `${CLUB}/outings/new`, `${CLUB}/compare`, "/dashboard", "/import", "/rankings", "/settings"]) {
  await page.goto(SITE + path);
  await page.waitForLoadState("networkidle");
  // Like a browser's own text size setting: sizes in rem and px both grow.
  const bad = await page.evaluate(() => {
    const all = [...document.querySelectorAll("body *")];
    const sizes = all.map((e) => parseFloat(getComputedStyle(e).fontSize));
    all.forEach((e, i) => e.style.setProperty("font-size", `${sizes[i] * 2}px`, "important"));
    const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const scrolls = (e) => { for (let p = e; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return true; return false; };
    const hidden = (e) => getComputedStyle(e).clipPath !== "none" || e.closest(".sr-only");
    const text = all.filter((e) => e.offsetParent && !hidden(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
    const say = (e) => e.textContent.trim().slice(0, 40);
    return {
      over,
      off: text.filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1 && !scrolls(e)).map(say).slice(0, 4),
      spills: text.filter((e) => e.matches("a, button, summary") && e.scrollHeight > e.clientHeight + 6).map(say).slice(0, 4),
      cut: text.filter((e) => /hidden|clip/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 3 && !e.closest("select")).map(say).slice(0, 4),
    };
  });
  const ok = bad.over <= 0 && !bad.off.length && !bad.cut.length && !bad.spills.length;
  if (!ok) failed++;
  console.log(ok ? `ok    ${path}` : `FAIL  ${path} ${JSON.stringify(bad)}`);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/big${path.replaceAll("/", "-")}.png` });
}
await browser.close();
console.log(failed ? `${failed} failed` : "All good");
process.exit(failed ? 1 : 0);
