// The iPhone app's own screens, in a browser at phone size. That isn't an iPhone:
// it checks layout, wording and the calls, not native behavior.
import { API, SIZES } from "./kit.mjs";

export const APP = process.env.APP ?? "http://localhost:43127";
if (new URL(APP).hostname !== "localhost") throw new Error("These checks only run against this computer.");
const headers = { "content-type": "application/json", apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "local" };
const post = async (path, body) => (await fetch(API + path, { method: "POST", headers, body: JSON.stringify(body) })).json();

export const codeFor = async (email) => (await (await fetch(`${API}/dev/code?email=${encodeURIComponent(email)}`)).json()).code;

/** Signed in with a code from the stand-in server, past the opening screens. */
export async function hiker(browser, name, size = "phone") {
  const context = await browser.newContext({ viewport: SIZES[size], reducedMotion: "reduce", hasTouch: true, timezoneId: "America/New_York", locale: "en-US" });
  context.setDefaultTimeout(15000);
  let session = null;
  if (name) {
    const email = `${name}@demo.test`;
    await post("/auth/v1/otp", { email });
    session = await post("/auth/v1/verify", { type: "email", email, token: await codeFor(email) });
    if (!session.access_token) throw new Error(`No session for ${name}`);
    session.expires_at ??= Math.floor(Date.now() / 1000) + 3600;
  }
  await context.addInitScript((s) => {
    localStorage.setItem("apex-onboarding", JSON.stringify({ state: { seen: true, band: null, interests: [] }, version: 1 }));
    if (s && !sessionStorage.getItem("put")) localStorage.setItem("sb-localhost-auth-token", JSON.stringify(s));
    sessionStorage.setItem("put", "1");
  }, session);
  const page = await context.newPage();
  const complaints = [];
  page.on("pageerror", (e) => complaints.push(`${page.url()}: ${e}`));
  // Public photos aside, nothing may go to a real server.
  page.on("request", (r) => /supabase\.co/.test(r.url()) && !r.url().includes("/storage/v1/object/public/") && complaints.push(`asked a real server: ${r.url()}`));
  const asked = [];
  page.on("request", (r) => r.url().includes("/rest/v1/rpc/") && asked.push({ name: r.url().split("/rpc/")[1].split("?")[0], body: r.postData() }));
  return { context, page, complaints, asked };
}
