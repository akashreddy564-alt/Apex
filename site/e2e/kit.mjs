// Shared by the browser checks. They only ever talk to the site and the
// stand-in server on this computer, with made-up people.
import { chromium } from "playwright-core";

export const SITE = process.env.SITE ?? "http://localhost:3055";
export const API = "http://localhost:54399";
export const CLUB = "/clubs/lantern-hill-walkers";
if (new URL(SITE).hostname !== "localhost") throw new Error("These checks only run against this computer.");

export const start = () => chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

export const SIZES = { small: { width: 320, height: 640 }, phone: { width: 390, height: 844 }, tablet: { width: 820, height: 1180 }, desktop: { width: 1360, height: 900 } };

/** A person with a browser of their own. Collects anything the page complains about. */
export async function person(browser, name, size = "phone") {
  const context = await browser.newContext({ viewport: SIZES[size], reducedMotion: "reduce", hasTouch: size !== "desktop", timezoneId: "America/New_York", locale: "en-US" });
  context.setDefaultTimeout(6000);
  const page = await context.newPage();
  const complaints = [];
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && complaints.push(`${page.url()}: ${m.text()}`));
  page.on("pageerror", (e) => complaints.push(`${page.url()}: ${e}`));
  if (name) {
    await page.goto(`${SITE}/sign-in?next=/clubs`);
    await signIn(page, `${name}@demo.test`);
    await page.waitForURL(`${SITE}/clubs`);
  }
  return { context, page, complaints };
}

export async function signIn(page, email) {
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await page.getByLabel("Code").waitFor();
  const { code } = await (await fetch(`${API}/dev/code?email=${encodeURIComponent(email)}`)).json();
  await page.getByLabel("Code").fill(code);
  await page.getByRole("button", { name: "Continue" }).click();
}
export const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
