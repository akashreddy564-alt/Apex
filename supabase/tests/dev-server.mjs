/**
 * A stand-in for Supabase on this computer, so the website can be built and
 * tried without touching the real one. It runs the real migrations' functions
 * and row rules on the throwaway Postgres from run.sh; only sign-in is
 * simulated (the code is printed here instead of emailed).
 *
 *   KEEP=1 supabase/tests/run.sh dev_seed.sql && node supabase/tests/dev-server.mjs
 *
 * Then in site/.env.local:
 *   NEXT_PUBLIC_SUPABASE_URL=http://localhost:54399
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY=local
 */
import { spawn } from "node:child_process";
import { randomInt, randomUUID } from "node:crypto";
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
const codes = new Map();
const refresh = new Map();
function session(user) {
  const now = Math.floor(Date.now() / 1000);
  const token = randomUUID();
  refresh.set(token, user);
  return {
    access_token: `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: user.id, exp: now + 3600, iat: now, role: "authenticated" })}.local`,
    token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token: token, user,
  };
}
const userOf = async (where) => {
  const row = await psql(`select json_build_object('id', id, 'email', email, 'aud', 'authenticated', 'role', 'authenticated', 'user_metadata', raw_user_meta_data, 'app_metadata', raw_app_meta_data, 'created_at', created_at) from auth.users where ${where} limit 1`);
  return row ? JSON.parse(row) : null;
};

async function handle(req, url, body) {
  const uid = (() => {
    try {
      return JSON.parse(Buffer.from((req.headers.authorization ?? "").split(".")[1] ?? "", "base64url").toString()).sub ?? null;
    } catch {
      return null;
    }
  })();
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
    const user = refresh.get(json().refresh_token);
    return user ? [200, session(user)] : [400, { error: "invalid_grant", error_description: "Invalid Refresh Token" }];
  }
  if (path === "/auth/v1/user") return uid ? [200, await userOf(`id = ${quote(uid)}`)] : [401, { msg: "no" }];
  if (path === "/auth/v1/logout") return [204, null];

  const rpc = /^\/rest\/v1\/rpc\/(\w+)$/.exec(path);
  if (rpc) {
    const name = rpc[1];
    const kind = await psql(`select p.proretset, p.prorettype = 'void'::regtype from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = ${quote(name)} limit 1`);
    if (!kind) return [404, { code: "PGRST202", message: `Could not find the function public.${name}` }];
    const args = Object.entries(json()).map(([k, v]) => `${ident(k)} => ${quote(v)}`).join(", ");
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
      console.log(req.method, req.url, "→", e.code, e.message);
    }
    const [status, data, type] = answer;
    res.writeHead(status, { ...cors, "content-type": type ?? "application/json" });
    res.end(data === null || Buffer.isBuffer(data) ? data ?? undefined : JSON.stringify(data));
  });
}).listen(PORT, "127.0.0.1", () => console.log(`local Supabase stand-in on http://localhost:${PORT}, database ${DB}`));
