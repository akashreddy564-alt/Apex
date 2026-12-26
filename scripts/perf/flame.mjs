/**
 * Turns a CPU profile (or "a;b;c 12" stack lines) into one self-contained flame graph page.
 *   node scripts/perf/flame.mjs IN.cpuprofile|IN.folded OUT.html "Title" [WEB_EXPORT_DIR for real names]
 * Also prints the functions with the most own time.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join, resolve } from 'node:path';

const [input, output, title, exportDir] = process.argv.slice(2);
const root = resolve(import.meta.dirname, '../..');
const { TraceMap, originalPositionFor } = createRequire(join(root, 'package.json'))('@jridgewell/trace-mapping');
const maps = new Map();
if (exportDir) {
  const js = join(exportDir, '_expo/static/js/web');
  for (const f of readdirSync(js).filter((f) => f.endsWith('.map'))) maps.set(f.slice(0, -4), new TraceMap(readFileSync(join(js, f), 'utf8')));
}
const tidy = (url) => url.replace(/\?.*$/, '').replace(/^.*\/node_modules\//, 'node_modules/').replace(/^file:\/\//, '').replace(/^.*\/worktrees\/[^/]+\//, '').replace(`${root}/`, '').replace(/^\//, '');
const names = new Map();
function frame(cf) {
  const key = `${cf.url}:${cf.lineNumber}:${cf.columnNumber}:${cf.functionName}`;
  if (names.has(key)) return names.get(key);
  let name = cf.functionName || '(anonymous)', url = cf.url, line = cf.lineNumber + 1;
  const map = maps.get(basename(url.split('?')[0]));
  if (map) {
    const at = originalPositionFor(map, { line, column: cf.columnNumber });
    if (at.source) { url = at.source; line = at.line; name = at.name && name.length < 3 ? at.name : name; }
  }
  const file = tidy(url);
  const kind = /^\((program|garbage|idle|root)/.test(name) || (!file && name) ? 'engine' : /node_modules|^node:/.test(file) ? 'library' : /scripts\/perf/.test(file) ? 'engine' : 'app';
  const v = { label: file ? `${name} · ${file.replace(/^node_modules\//, '')}:${line}` : name, kind };
  names.set(key, v); return v;
}
const tree = { label: 'all', kind: 'engine', total: 0, own: 0, kids: new Map() };
function put(stack, value) {
  let at = tree; at.total += value;
  for (const f of stack) {
    let k = at.kids.get(f.label);
    if (!k) at.kids.set(f.label, (k = { ...f, total: 0, own: 0, kids: new Map() }));
    k.total += value; at = k;
  }
  at.own += value;
}
if (input.endsWith('.cpuprofile')) {
  const p = JSON.parse(readFileSync(input, 'utf8'));
  const nodes = new Map(p.nodes.map((n) => [n.id, n])); const parent = new Map();
  for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const ms = new Map(); p.samples.forEach((s, i) => ms.set(s, (ms.get(s) ?? 0) + Math.max(0, p.timeDeltas[i]) / 1000));
  for (const [id, value] of ms) {
    const stack = []; for (let at = id; at !== undefined; at = parent.get(at)) stack.unshift(frame(nodes.get(at).callFrame));
    if (stack.at(-1).label === '(idle)') continue;
    put(stack.slice(1), value);
  }
} else {
  for (const l of readFileSync(input, 'utf8').trim().split('\n')) {
    const m = l.match(/^(.*) ([\d.]+)$/);
    put(m[1].split(';').map((label) => ({ label, kind: /index scan|seq scan|bitmap/i.test(label) ? 'library' : 'app' })), Number(m[2]));
  }
}
const own = new Map();
(function walk(n) { if (n !== tree) { const o = own.get(n.label) ?? { kind: n.kind, ms: 0 }; o.ms += n.own; own.set(n.label, o); } n.kids.forEach(walk); })(tree);
const top = [...own].sort((a, b) => b[1].ms - a[1].ms).slice(0, 25);
const small = tree.total * 0.0008;
const pack = (n) => [n.label, n.kind[0], +n.total.toFixed(2), +n.own.toFixed(2), [...n.kids.values()].filter((k) => k.total > small).sort((a, b) => b.total - a.total).map(pack)];
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const db = !input.endsWith('.cpuprofile');
const legend = db ? [['a', 'Work on rows'], ['l', 'Reading tables and indexes']] : [['a', 'Apex code'], ['l', 'Libraries'], ['e', 'Engine, cleanup, test rig']];
writeFileSync(output, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title>
<style>:root{--bg:#fff;--ink:#1c1c1a;--mute:#66645f;--a:#f47230;--l:#257de0;--e:#b9b7b0;--on:#111}
@media(prefers-color-scheme:dark){:root{--bg:#191919;--ink:#f0eee9;--mute:#a5a29b;--a:#e76624;--l:#338ced;--e:#75736d}}
body{margin:0;padding:20px;background:var(--bg);color:var(--ink);font:14px/1.45 system-ui}h1{font-size:19px;margin:0 0 4px}p{margin:0 0 10px;color:var(--mute)}
.key{display:flex;gap:16px;flex-wrap:wrap;margin:8px 0 12px}.key i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:6px}
#g{position:relative}#g div{position:absolute;height:19px;box-sizing:border-box;border-right:1px solid var(--bg);border-radius:3px;overflow:hidden;white-space:nowrap;font:11px/19px system-ui;padding-left:4px;color:var(--on);cursor:pointer}
#g div:hover,#g div:focus{outline:2px solid var(--ink);z-index:2}#t{position:sticky;top:0;background:var(--bg);padding:6px 0;min-height:21px;z-index:3;overflow-wrap:anywhere}
table{border-collapse:collapse;margin-top:22px;width:100%}td,th{text-align:left;padding:4px 10px 4px 0;border-top:1px solid color-mix(in srgb,var(--mute) 25%,transparent);overflow-wrap:anywhere}td:first-child,td:nth-child(2){font-variant-numeric:tabular-nums;white-space:nowrap}</style>
<h1>${esc(title)}</h1><p>Wider means more time. Each bar sits under the one that called it. Click a bar to zoom, click the top bar to go back. ${tree.total.toFixed(0)} ms in all.</p>
<div class="key">${legend.map(([k, n]) => `<span><i style="background:var(--${k})"></i>${n}</span>`).join('')}</div><div id="t">Point at a bar for its full name and time.</div><div id="g"></div>
<table><tr><th>Own time</th><th>Share</th><th>Where</th></tr>${top.map(([l, o]) => `<tr><td>${o.ms.toFixed(1)} ms</td><td>${((o.ms / tree.total) * 100).toFixed(1)}%</td><td>${esc(l)}</td></tr>`).join('')}</table>
<script>const R=${JSON.stringify(pack(tree)).replace(/</g, '\\u003c')},g=document.getElementById('g'),t=document.getElementById('t');
function draw(path){g.textContent='';let deep=0;const f=path[path.length-1],say=n=>t.textContent=n[0]+' — '+n[2].toFixed(1)+' ms ('+(n[2]/R[2]*100).toFixed(1)+'%), own '+n[3].toFixed(1)+' ms';
const bar=(n,x,w,d,p)=>{deep=Math.max(deep,d);const e=document.createElement('div');e.style.cssText='left:'+x+'%;width:'+w+'%;top:'+d*20+'px;background:var(--'+n[1]+')';e.textContent=w>2.5?n[0]:'';e.tabIndex=0;e.onmouseenter=e.onfocus=()=>say(n);e.onclick=()=>draw(p);g.append(e)};
path.slice(0,-1).forEach((n,i)=>bar(n,0,100,i,path.slice(0,i+1)));
(function go(n,x,w,d,p){if(w<.08)return;bar(n,x,w,d,p);let k=x;for(const c of n[4]){const cw=w*c[2]/n[2];go(c,k,cw,d+1,[...p,c]);k+=cw}})(f,0,100,path.length-1,path);g.style.height=(deep+1)*20+'px'}
draw([R])</script></html>`);
console.log(`${title}: ${tree.total.toFixed(0)} ms`);
for (const [l, o] of top.slice(0, Number(process.env.TOP ?? 16))) console.log(`${o.ms.toFixed(1).padStart(9)} ms ${((o.ms / tree.total) * 100).toFixed(1).padStart(5)}%  ${l}`);
