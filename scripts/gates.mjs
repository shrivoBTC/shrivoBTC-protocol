// Release gates. Run after the build; exit code 1 if any gate fails.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { build, loadRegister, PUBLIC_FILES } from './build.mjs';
import { dirtyChunks } from './png.mjs';
import { visibleText, bigrams } from './text.mjs';
import * as V from '../src/views.js';
import * as D from '../src/data.js';
import { COPY } from '../src/copy.js';
import { FIXTURES } from './fixtures.mjs';

const register = await loadRegister();
const read = f => fs.readFileSync(f, 'utf8');
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const html = read('dist/index.html');
const css = read('dist/styles.css');
const js = read('dist/app.js');
const results = [];
const skipped = [];

async function gate(name, fn) {
  try {
    const note = await fn();
    if (note && note.skip) skipped.push(`${name} (${note.skip})`);
    else results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, why: e.message });
  }
}
const must = (cond, why) => { if (!cond) throw new Error(why); };

function references(dir) {
  const page = read(path.join(dir, 'index.html'));
  const sheet = read(path.join(dir, 'styles.css'));
  const script = read(path.join(dir, 'app.js'));
  return [
    ...[...page.matchAll(/\s(?:src|href)="(\.\/[^"]+)"/g)].map(m => m[1]),
    ...[...sheet.matchAll(/url\(["']?(\.\/[^)"']+)["']?\)/g)].map(m => m[1]),
    ...[...script.matchAll(/["'`](\.\/[\w./-]+\.(?:png|svg|woff2|js|css))["'`]/g)].map(m => m[1]),
  ];
}

await gate('dist holds index.html, app.js, styles.css', () => {
  for (const f of ['index.html', 'app.js', 'styles.css']) must(fs.existsSync('dist/' + f), f + ' missing');
});
await gate('every file referenced by dist exists, all paths relative', () => {
  const refs = references('dist');
  must(refs.length >= 10, 'only ' + refs.length + ' references found');
  for (const r of refs) must(fs.existsSync(path.join('dist', r)), 'missing ' + r);
  must(!/\s(?:src|href)="\/(?!\/)/.test(html), 'root-absolute path in index.html');
});
await gate('stripped logo copied into dist and referenced by index.html', () => {
  for (const f of PUBLIC_FILES) must(fs.existsSync('dist/' + f), f + ' missing');
  must(html.includes('src="./logo.png"') && html.includes('src="./logo-64.png"'), 'logo not referenced');
  must(read('public/logo.png') === read('dist/logo.png'), 'dist logo differs from stripped copy');
});
await gate('served images carry no EXIF, XMP, text chunks or editor ids', () => {
  for (const f of [...walk('dist'), ...walk('public')].filter(f => f.endsWith('.png')))
    must(dirtyChunks(fs.readFileSync(f)).length === 0, f + ' has chunks ' + dirtyChunks(fs.readFileSync(f)));
  for (const f of [...walk('dist'), ...walk('public')].filter(f => /\.(png|svg)$/.test(f)))
    must(!/Exif|xpacket|adobe:ns|canva/i.test(fs.readFileSync(f, 'latin1')), f + ' contains metadata text');
});
await gate('no file from brand/ or reference/ reaches dist or public', () => {
  if (!fs.existsSync('brand') && !fs.existsSync('reference')) return { skip: 'private folders not present' };
  const hash = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  const priv = new Set(['brand', 'reference'].filter(d => fs.existsSync(d)).flatMap(walk).map(hash));
  for (const f of [...walk('dist'), ...walk('public')]) must(!priv.has(hash(f)), f + ' is a copy of a private original');
});
await gate('favicon is a 32x32 SVG', () => {
  must(/<svg[^>]+width="32"[^>]+height="32"[^>]+viewBox="0 0 32 32"/.test(read('dist/favicon.svg')), 'wrong size');
});
await gate('colour literals only in src/tokens.css', () => {
  for (const f of walk('src').filter(f => !f.endsWith('tokens.css'))) {
    const hit = read(f).match(/#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b(?![\w-])|\b(?:rgba?|hsla?)\(\s*\d/);
    must(!hit, `${f}: ${hit && hit[0]}`);
  }
});
await gate('register records are well formed', () => {
  for (const [key, r] of Object.entries(register)) must(['stated', 'absent', 'unconfirmed'].includes(r.state), key + ' has state ' + r.state);
  if (register.ca.state === 'stated') must(V.caStated(register.ca), 'ca is stated but not a Solana address');
  for (const k of ['x', 'github']) if (register[k].state === 'stated') must(V.linkStated(register[k]), k + ' is stated without an https url');
});

function checkBranch(page, records) {
  if (V.caStated(records.ca)) {
    must(page.includes(`data-ca="${records.ca.value}"`) && page.includes(`<span class="ca-val">${records.ca.value}</span>`), 'full address not shown');
    must(/<button[^>]+id="ca"/.test(page), 'address is not a copy button');
  } else {
    must(/<div class="ca ca-off" id="ca" aria-disabled="true">/.test(page), 'absent address is not inert');
    must(!page.includes('data-ca='), 'absent address still has copy data');
    const row = /<div class="row own spot" id="own" data-own="absent"[\s\S]*?<\/div>/.exec(page);
    must(row && row[0].includes('./logo-64.png') && row[0].includes('· · · · ·'), 'placeholder row lacks logo or dots');
    must(!/<a [^>]*id="own"/.test(page), 'placeholder row is clickable');
  }
  const header = /<div class="hd-r">[\s\S]*?<\/div>\s*<\/div>/.exec(page)[0];
  for (const key of ['x', 'github']) {
    must(header.includes(`data-social="${key}"`), key + ' icon missing from header');
    const tag = new RegExp(`<(a|span)[^>]*data-social="${key}"[^>]*>`).exec(header);
    if (V.linkStated(records[key])) must(tag[1] === 'a' && tag[0].includes(`href="${records[key].url}"`), key + ' link missing');
    else must(tag[1] === 'span' && !tag[0].includes('href'), key + ' has a link while not stated');
  }
}

await gate('shipped page matches the current register', () => checkBranch(html, register));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shrivo-gate-'));
try {
  for (const [label, records] of [['absent', FIXTURES.absent(register)], ['stated', FIXTURES.stated(register)], ['unconfirmed', FIXTURES.unconfirmed(register)]]) {
    await gate(`branch proof: CA, X, GitHub ${label}`, async () => {
      const out = await build({ outDir: path.join(tmp, label), register: records });
      checkBranch(read(path.join(out, 'index.html')), records);
      for (const r of references(out)) must(fs.existsSync(path.join(out, r)), 'missing ' + r);
    });
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

await gate('handle is derived from the stored URL', () => {
  must(V.handleFrom('x', 'https://x.com/example_name') === '@example_name', 'x handle');
  must(V.handleFrom('github', 'https://github.com/owner/repo') === 'owner/repo', 'github handle');
});
await gate('address scanner: address-shaped strings must match the register', () => {
  const allowed = Object.values(register).filter(r => r.state === 'stated').flatMap(r => [r.value, r.url]).filter(Boolean);
  for (const [file, text] of [['index.html', html], ['app.js', js], ['styles.css', css]]) {
    const found = [
      ...(text.match(/(?<![A-Za-z0-9_])0x[0-9a-fA-F]{40}(?![A-Za-z0-9_])/g) || []),
      ...(text.match(/(?<![A-Za-z0-9_])[1-9A-HJ-NP-Za-km-z]{32,44}(?![A-Za-z0-9_])/g) || []).filter(s => /\d/.test(s) && /[a-z]/.test(s) && /[A-Z]/.test(s)),
    ];
    // The official icon outlines are path data, not addresses.
    const icons = Object.values(V.ICONS).join(' ');
    for (const s of found) must(allowed.some(a => a.includes(s)) || icons.includes(s), `${file}: unregistered ${s}`);
  }
});
await gate('missing liquidity shows a dash, never zero', () => {
  const t = D.normalisePair({ baseToken: { symbol: 'A', name: 'A' }, priceUsd: '1' }, 'a');
  must(t.liquidity === null && D.fmtUsd(t.liquidity) === '-', 'got ' + D.fmtUsd(t.liquidity));
  must(/data-k="liquidity">-</.test(V.tokenRow(t, 2)), 'row does not show dash');
});
await gate('pair selection takes the highest 24h volume', () => {
  const mk = (v, id) => ({ chainId: 'solana', baseToken: { address: 'T' }, volume: { h24: v }, id });
  must(D.selectPair([mk(5, 'low'), mk(50, 'high'), mk(20, 'mid')], 'T').id === 'high', 'wrong pair');
});
await gate('boost list: Solana only, ten, ordered by total', () => {
  const list = Array.from({ length: 15 }, (_, i) => ({ chainId: i % 5 === 0 ? 'base' : 'solana', tokenAddress: 't' + i, totalAmount: i }));
  const top = D.topBoosts(list);
  must(top.length === 10 && top.every(t => t.chainId === 'solana') && top[0].tokenAddress === 't14', 'bad selection');
});
await gate('pinned token is removed from rows 2-10', () => {
  const tokens = Array.from({ length: 10 }, (_, i) => D.emptyToken('t' + i));
  const rows = D.boardRows(tokens, 't3');
  must(rows.length === 9 && !rows.some(r => r.address === 't3'), 'duplicate remains');
  must(D.boardRows(tokens, null).length === 9, 'row count');
});
await gate('market fetch never reads the CA record', () => {
  const main = read('src/main.js');
  const body = main.slice(main.indexOf('async function fetchTrending'), main.indexOf('function visibleTokens'));
  const refresh = main.slice(main.indexOf('async function refreshMarket'), main.indexOf('async function refreshSlot'));
  must(body.length > 100 && refresh.length > 100, 'functions not found');
  must(!/register\.ca|ownAddress|caStated/.test(body + refresh), 'market code depends on CA');
});
await gate('backoff grows and is capped; polling is 60s', () => {
  must(D.backoffDelay(1) === 2000 && D.backoffDelay(3) === 8000 && D.backoffDelay(20) === 60000, 'backoff');
  must(/POLL_MS = 60000/.test(read('src/main.js')), 'poll interval');
  must(/visibilitychange/.test(read('src/main.js')), 'no visibility handling');
});
await gate('pinned row: accent border, pulse, reduced-motion off', () => {
  const src = read('src/styles.css');
  must(/\.row\.own \{ border-left: 2px solid var\(--color-accent\); animation: ownPulse/.test(src), 'style');
  must(/prefers-reduced-motion: reduce\)[\s\S]*animation: none !important[\s\S]*\.row\.own \{ animation: none; \}/.test(src), 'reduced motion');
});
await gate('reveal failsafe timer at 2.2s', () => {
  const m = read('src/main.js');
  must(/FAILSAFE_MS = 2200/.test(m) && /setTimeout\(\(\) => root\.classList\.add\('revealed'\), FAILSAFE_MS\)/.test(m), 'missing');
});
await gate('no ch units', () => {
  for (const f of ['src/styles.css', 'src/tokens.css', 'src/index.html']) must(!/(?<![\w#-])\d*\.?\d+ch\b/.test(read(f)), f);
});

const copyText = [...visibleText(html), ...Object.values(COPY)];
await gate('no dates or timestamps in page copy', () => {
  const bad = /\b(19|20)\d\d\b|\b(january|february|march|april|june|july|august|september|october|november|december)\b|\bas of\b|\bchecked\b|\bupdated\b|\b\d{1,2}:\d{2}\b/i;
  for (const s of copyText) must(!bad.test(s), JSON.stringify(s));
  for (const f of walk('src')) must(!/new Date\(|toLocale(Date|Time)String/.test(read(f)), f + ' formats a date');
});
await gate('no unbuilt claims (agents, audits, quantum, formal proof, coin deploys)', () => {
  const bad = /\bai agents?\b|\baudit(ed|s)?\b|quantum|formal(ly)? verif|deploy your own coin/i;
  for (const s of [...copyText, read('README.md'), read('docs/whitepaper.md')]) must(!bad.test(s), JSON.stringify(s.slice(0, 80)));
});
await gate('no two-word sequence shared with the reference site', () => {
  if (!fs.existsSync('.internal/reference.html')) return { skip: 'private reference snapshot not present' };
  const theirs = bigrams(visibleText(read('.internal/reference.html'), { keepScripts: true }));
  const shared = [...bigrams(copyText)].filter(b => theirs.has(b));
  must(shared.length === 0, shared.length + ' shared: ' + shared.join(', '));
});
await gate('repo hygiene: no assistant files, env files or attribution', () => {
  for (const f of ['CLA' + 'UDE.md', '.cla' + 'ude', 'PROJECT.md']) must(!fs.existsSync(f), f + ' exists');
  must(!fs.readdirSync('.').some(f => f === '.env' || f.startsWith('.env.')), 'env file present');
  const bad = new RegExp(['cla' + 'ude', 'anthro' + 'pic', 'co-authored' + '-by', 'ai[- ]gene' + 'rated', 'generated ' + 'with'].join('|'), 'i');
  const files = ['README.md', 'LICENSE', 'package.json', '.gitignore', ...['src', 'scripts', 'docs', 'public', 'dist'].flatMap(walk)].filter(f => !/\.(png|woff2)$/.test(f));
  for (const f of files) must(!bad.test(read(f)), f);
});
await gate('.gitignore lists private and generated paths', () => {
  const lines = read('.gitignore').split(/\r?\n/);
  for (const l of ['brand/', 'reference/', 'dist/', 'node_modules/', '.env', '.env.*', '.internal/']) must(lines.includes(l), l + ' missing');
});
await gate('README, whitepaper and MIT license present', () => {
  must(/shrivo\.fun/.test(read('README.md')) && /Roadmap/.test(read('docs/whitepaper.md')), 'docs');
  must(/MIT License[\s\S]*Copyright \(c\) 2026 SHRIVO/.test(read('LICENSE')), 'license');
});

for (const r of results) console.log((r.ok ? 'PASS  ' : 'FAIL  ') + r.name + (r.ok ? '' : '\n      ' + r.why));
for (const s of skipped) console.log('SKIP  ' + s);
const failed = results.filter(r => !r.ok).length;
console.log(`\ngates: ${results.length - failed}/${results.length} passed, ${skipped.length} skipped`);
process.exit(failed ? 1 : 0);
