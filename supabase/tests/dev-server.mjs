/**
 * A stand-in for Supabase on this computer, so the website can be built and
 * tried without touching the real one. It runs the real migrations' functions
 * and row rules on the throwaway Postgres from run.sh; only sign-in is
 * simulated (the code is printed here instead of emailed, and "Google" is a
 * page listing the demo people). Sessions are signed, run out and can be ended,
 * so a stale or made-up one is refused as the real server would.
 *
 *   KEEP=1 supabase/tests/run.sh dev_seed.sql && node supabase/tests/dev-server.mjs
 *
 * Then in site/.env.local:
 *   NEXT_PUBLIC_SUPABASE_URL=http://localhost:54399
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY=local
 *   CLUBS_ENABLED=1
 */
import { spawn } from "node:child_process";
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const PGBIN = process.env.PGBIN ?? "/opt/miniconda3-pbe/envs/apex-pg/bin";
const WORK = process.env.PGWORK ?? join(tmpdir(), "apex-pg-tests");
const DB = process.env.DB ?? "t_dev_seed";
const FILES = join(WORK, "files");
const PORT = 54399;

const quote = (v) => (v === null || v === undefined ? "null" : `'${(typeof v === "object" ? JSON.stringify(v) : String(v)).replaceAll("'", "''")}'`);
const ident = (v) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(v)) throw new Error(`bad name ${v}`);
  return `"${v}"`;
};

function psql(sql) {
  return new Promise((resolve, reject) => {
    const child = spawn(`${PGBIN}/psql`, ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-d", DB], {
      env: { ...process.env, PGHOST: `${WORK}/sock`, PGPORT: "54332", PGUSER: "postgres", PGOPTIONS: "-c client_min_messages=error -c standard_conforming_strings=on" },
    });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => {
      if (code === 0) return resolve(out.trim());
      const m = /ERROR:\s+(\w{5}): (.*)/.exec(err);
      reject(Object.assign(new Error(m?.[2] ?? err), { code: m?.[1] ?? "XX000" }));
    });
    child.stdin.end(sql);
  });
}

/** Runs as the person asking, with the same roles and time limits as live. */
const asCaller = (uid, sql) =>
  psql(`begin; do $$ begin
    perform set_config('request.jwt.claim.sub', ${quote(uid ?? "")}, true);
    perform set_config('role', '${uid ? "authenticated" : "anon"}', true);
    perform set_config('statement_timeout', '${uid ? 8000 : 3000}', true); end $$; ${sql}; commit;`);

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
// New every time it starts, so an old cookie is never good again.
// Set by outage.mjs, so people stay signed in when it stops and starts this.
const SECRET = process.env.DEV_SECRET ? Buffer.from(process.env.DEV_SECRET, "hex") : randomBytes(32);
const sign = (text) => createHmac("sha256", SECRET).update(text).digest("base64url");
const LASTS = Number(process.env.SESSION_SECONDS ?? 3600);
const codes = new Map();
const refresh = new Map();
/** Sessions still open: id to person. */
const open = new Map();
/** Codes handed back by the pretend provider: code to person and challenge. */
const handed = new Map();
function session(user, id = randomUUID()) {
  const now = Math.floor(Date.now() / 1000);
  const token = randomUUID();
  open.set(id, user.id);
  refresh.set(token, { user, id });
  const head = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: user.id, exp: now + LASTS, iat: now, aud: "authenticated", role: "authenticated", session_id: id })}`;
  return { access_token: `${head}.${sign(head)}`, token_type: "bearer", expires_in: LASTS, expires_at: now + LASTS, refresh_token: token, user };
}
/** The person a token belongs to, null for none, or false for one that isn't good. */
function bearer(req) {
  const token = (req.headers.authorization ?? "").replace(/^Bearer /i, "");
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const want = Buffer.from(sign(`${parts[0]}.${parts[1]}`));
  const got = Buffer.from(parts[2]);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return false;
  const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString());
  return claims.exp > Date.now() / 1000 ? claims : false;
}
const userOf = async (where) => {
  const row = await psql(`select json_build_object('id', id, 'email', email, 'aud', 'authenticated', 'role', 'authenticated', 'user_metadata', raw_user_meta_data, 'app_metadata', raw_app_meta_data, 'created_at', created_at) from auth.users where ${where} limit 1`);
  return row ? JSON.parse(row) : null;
};

async function handle(req, url, body) {
  const claims = bearer(req);
  if (claims === false && !url.pathname.endsWith("/logout")) return [401, { code: "PGRST301", error_code: "bad_jwt", message: "JWT expired", msg: "JWT expired" }];
  const uid = claims ? claims.sub : null;
  // With a fixed key, a session from before a restart is still open.
  if (claims && process.env.DEV_SECRET && !open.has(claims.session_id)) open.set(claims.session_id, uid);
  const json = () => (body.length ? JSON.parse(body.toString()) : {});
  const path = url.pathname;

  if (path === "/auth/v1/otp") {
    const { email } = json();
    const code = String(randomInt(100000, 999999));
    codes.set(email, code);
    console.log(`code for ${email}: ${code}`);
    return [200, {}];
  }
  if (path === "/dev/code") return [200, { code: codes.get(url.searchParams.get("email")) ?? null }];
  if (path === "/auth/v1/verify") {
    const { email, token } = json();
    if (!codes.get(email) || codes.get(email) !== token) return [403, { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" }];
    codes.delete(email);
    if (!(await userOf(`email = ${quote(email)}`))) await psql(`insert into auth.users (email, email_confirmed_at) values (${quote(email)}, now())`);
    return [200, session(await userOf(`email = ${quote(email)}`))];
  }
  if (path === "/auth/v1/token") {
    const asked = json();
    if (url.searchParams.get("grant_type") === "pkce") {
      const held = handed.get(asked.auth_code);
      handed.delete(asked.auth_code);
      if (!held || createHash("sha256").update(String(asked.code_verifier ?? "")).digest("base64url") !== held.challenge) return [400, { code: 400, error_code: "bad_code_verifier", msg: "code challenge does not match previously saved code verifier" }];
      return [200, session(held.user)];
    }
    const held = refresh.get(asked.refresh_token);
    // Good once, with ten seconds' grace for two requests at the same moment.
    if (held) setTimeout(() => refresh.delete(asked.refresh_token), 10_000).unref();
    return held && open.has(held.id) ? [200, session(held.user, held.id)] : [400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" }];
  }
  if (path === "/auth/v1/user") {
    if (!uid || !open.has(claims.session_id)) return [403, { code: 403, error_code: "session_not_found", msg: "Session from session_id claim in JWT does not exist" }];
    const user = await userOf(`id = ${quote(uid)}`);
    return user ? [200, user] : [403, { code: 403, error_code: "user_not_found", msg: "User from sub claim in JWT does not exist" }];
  }
  if (path === "/auth/v1/logout") {
    if (claims) for (const [id, person] of open) if (id === claims.session_id || (url.searchParams.get("scope") !== "local" && person === uid)) open.delete(id);
    return [204, null];
  }
  if (path === "/auth/v1/authorize") {
    const to = url.searchParams.get("redirect_to") ?? "";
    // The real one has an allow list too.
    if (!/^http:\/\/localhost:\d+\//.test(to)) return [400, { msg: "redirect_to is not on the allow list" }];
    const as = url.searchParams.get("as");
    if (!as) {
      const people = (await psql("select email from auth.users where email not like 'walker%' order by 1")).split("\n");
      const link = (email) => `<p><a href="?${new URLSearchParams([...url.searchParams, ["as", email]]).toString().replaceAll("&", "&amp;")}">${email}</a></p>`;
      return [200, Buffer.from(`<!doctype html><title>Pretend provider</title><h1>Pretend sign-in provider (local only)</h1>${people.map(link).join("")}`), "text/html; charset=utf-8"];
    }
    const user = await userOf(`email = ${quote(as)}`);
    const code = randomUUID();
    handed.set(code, { user, challenge: url.searchParams.get("code_challenge") });
    const back = new URL(to);
    back.searchParams.set("code", code);
    return [303, null, null, { location: back.href }];
  }

  const rpc = /^\/rest\/v1\/rpc\/(\w+)$/.exec(path);
  if (rpc) {
    const name = rpc[1];
    const kind = await psql(`select p.proretset, p.prorettype = 'void'::regtype from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = ${quote(name)} limit 1`);
    if (!kind) return [404, { code: "PGRST202", message: `Could not find the function public.${name}` }];
    // Lists arrive as JSON and go to uuid[] and text[] arguments as lists, as on Supabase.
    const lists = Object.fromEntries((await psql(`select string_agg(n || ' ' || format_type(t, null), ',') from pg_proc p, unnest(p.proargnames[1:cardinality(p.proargtypes::oid[])], p.proargtypes::oid[]) x(n, t) where p.pronamespace = 'public'::regnamespace and p.proname = ${quote(name)} and format_type(t, null) like '%[]'`)).split(",").filter(Boolean).map((x) => x.split(" ")));
    const args = Object.entries(json()).map(([k, v]) => `${ident(k)} => ${Array.isArray(v) && lists[k] ? `array(select json_array_elements_text(${quote(v)}))::${lists[k]}` : quote(v)}`).join(", ");
    const [set, none] = kind.split("|");
    const out = await asCaller(uid, set === "t" ? `select coalesce(json_agg(x), '[]') from public.${ident(name)}(${args}) x` : `select to_json(public.${ident(name)}(${args}))`);
    return none === "t" ? [204, null] : [200, out ? JSON.parse(out) : null];
  }

  const table = /^\/rest\/v1\/(\w+)$/.exec(path);
  if (table) {
    const t = `public.${ident(table[1])}`;
    const cols = (url.searchParams.get("select") ?? "*").split(",").map((c) => (c === "*" ? c : ident(c))).join(", ");
    const where = [...url.searchParams].filter(([k]) => !["select", "on_conflict", "columns", "limit", "order"].includes(k))
      .map(([k, v]) => {
        const several = /^in\.\((.*)\)$/.exec(v);
        if (several) return `${ident(k)} in (${several[1].split(",").map((x) => quote(x.replaceAll('"', ""))).join(", ")})`;
        if (!v.startsWith("eq.")) throw new Error(`the local server only knows eq and in (${k}=${v})`);
        return `${ident(k)} = ${quote(v.slice(3))}`;
      }).join(" and ") || "true";
    const one = (req.headers.accept ?? "").includes("vnd.pgrst.object");
    let sql;
    if (req.method === "GET") sql = `select coalesce(json_agg(x), '[]') from (select ${cols} from ${t} where ${where}) x`;
    else {
      const row = Array.isArray(json()) ? json()[0] : json();
      const names = Object.keys(row).map(ident);
      const values = Object.values(row).map(quote);
      const set = names.map((n, i) => `${n} = ${values[i]}`).join(", ");
      const change = req.method === "POST"
        ? `insert into ${t} (${names}) values (${values}) ${(req.headers.prefer ?? "").includes("merge-duplicates") ? `on conflict (id) do update set ${set}` : ""}`
        : `update ${t} set ${set} where ${where}`;
      sql = (req.headers.prefer ?? "").includes("return=representation") ? `with x as (${change} returning ${cols}) select coalesce(json_agg(x), '[]') from x` : change;
    }
    const out = await asCaller(uid, sql);
    const rows = out ? JSON.parse(out) : [];
    if (!one) return [200, rows];
    return rows.length === 1 ? [200, rows[0]] : [406, { code: "PGRST116", message: "not one row", details: `The result contains ${rows.length} rows` }];
  }

  if (path.startsWith("/storage/v1/object/list/")) return [200, []];
  const file = /^\/storage\/v1\/object\/(public\/)?([\w-]+)\/([\w./-]+)$/.exec(path);
  if (file && !file[3].includes("..")) {
    const at = join(FILES, file[2], file[3]);
    if (req.method === "GET") return [200, readFileSync(at), "image/jpeg"];
    await asCaller(uid, `insert into storage.objects (bucket_id, name) values (${quote(file[2])}, ${quote(file[3])})`);
    mkdirSync(dirname(at), { recursive: true });
    // supabase-js sends a form; keep only the picture inside it.
    const start = body.indexOf(Buffer.from([0xff, 0xd8, 0xff]));
    writeFileSync(at, start >= 0 ? body.subarray(start) : body);
    return [200, { Key: `${file[2]}/${file[3]}`, Id: randomUUID(), path: file[3] }];
  }
  return [404, { message: `nothing at ${path}` }];
}

createServer((req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", async () => {
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*", "access-control-allow-methods": "*" };
    if (req.method === "OPTIONS") return res.writeHead(204, cors).end();
    let answer;
    try {
      answer = await handle(req, new URL(req.url, "http://localhost"), Buffer.concat(chunks));
    } catch (e) {
      answer = [e.code === "42501" ? 403 : 400, { code: e.code, message: e.message }];
      // Never the address's query, which can name people.
      console.log(req.method, req.url.split("?")[0], "→", e.code, e.message);
    }
    const [status, data, type, more] = answer;
    res.writeHead(status, { ...cors, ...more, "content-type": type ?? "application/json" });
    res.end(data === null || Buffer.isBuffer(data) ? data ?? undefined : JSON.stringify(data));
  });
}).listen(PORT, "127.0.0.1", () => console.log(`local Supabase stand-in on http://localhost:${PORT}, database ${DB}`));
