import { register } from './register.js';
import { COPY } from './copy.js';
import * as D from './data.js';
import * as V from './views.js';
import { initPages, drawMosaic } from './pages.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const calm = () => reduced.matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const FAILSAFE_MS = 2200;
const POLL_MS = 60000;

/* ---------- spring: damped oscillator solved numerically, exported as a CSS linear() curve ---------- */
function spring({ stiffness = 90, damping = 15, mass = 1 } = {}) {
  const dt = 1 / 240;
  const samples = [0];
  let x = 0, v = 0, t = 0;
  while (t < 3 && (Math.abs(1 - x) > 0.001 || Math.abs(v) > 0.01)) {
    v += ((-stiffness * (x - 1) - damping * v) / mass) * dt;
    x += v * dt;
    t += dt;
    samples.push(x);
  }
  const points = 48;
  const curve = Array.from({ length: points + 1 }, (_, i) => samples[Math.round((i / points) * (samples.length - 1))].toFixed(4));
  curve[points] = '1';
  return { easing: `linear(${curve.join(',')})` };
}

/* ---------- reveal, with a timer failsafe that needs neither observers nor animation frames ---------- */
function reveal() {
  if (calm()) return;
  const s = spring();
  if (window.CSS && CSS.supports('animation-timing-function', s.easing)) {
    root.style.setProperty('--spring', s.easing);
  }
  root.classList.add('motion');
  setTimeout(() => root.classList.add('revealed'), FAILSAFE_MS);
  setTimeout(() => $$('#hero [data-r]').forEach(el => el.classList.add('in')), 30);
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in');
    io.unobserve(e.target);
  }), { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  $$('[data-r]').filter(el => !el.closest('#hero')).forEach(el => io.observe(el));
}

/* ---------- header, progress, parallax, spotlight, menu ---------- */
function chrome() {
  const hd = $('#hd'), bar = $('#progress'), hero = $('#hero');
  const layers = $$('[data-depth]');
  const links = $$('#nav a').filter(a => !a.getAttribute('href').startsWith('#/'));
  let px = 0, py = 0, queued = false;
  const paint = () => {
    queued = false;
    const y = window.scrollY;
    const max = root.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
    hd.classList.toggle('solid', y > 10);
    let current = null;
    for (const a of links) {
      const target = $(a.getAttribute('href'));
      if (target && target.getBoundingClientRect().top < innerHeight * 0.45) current = a;
    }
    links.forEach(a => a.classList.toggle('on', a === current));
    if (!calm() && y < hero.offsetHeight) {
      for (const el of layers) {
        const d = Number(el.dataset.depth);
        el.style.transform = `translate3d(${(px * d * 40).toFixed(1)}px, ${(py * d * 40 + y * d * 0.5).toFixed(1)}px, 0)`;
      }
    }
  };
  const request = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', request);
  if (finePointer) {
    hero.addEventListener('pointermove', e => {
      px = e.clientX / innerWidth - 0.5;
      py = e.clientY / innerHeight - 0.5;
      request();
    }, { passive: true });
    document.addEventListener('pointermove', e => {
      const el = e.target.closest && e.target.closest('.spot');
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', e.clientX - r.left + 'px');
      el.style.setProperty('--my', e.clientY - r.top + 'px');
    }, { passive: true });
  }
  paint();

  const menu = $('#menu'), drawer = $('#drawer');
  const setMenu = open => {
    drawer.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };
  menu.addEventListener('click', () => setMenu(!drawer.classList.contains('open')));
  drawer.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

  // The header height changes when the address wraps; anchors and the drawer follow it.
  const measure = () => root.style.setProperty('--head', hd.offsetHeight + 'px');
  measure();
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(hd);
}

let toastTimer = 0;
function toast(message) {
  const t = $('#toast');
  t.textContent = message;
  t.hidden = true;
  void t.offsetWidth;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
}

/* ---------- copying ---------- */
async function copyText(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    toast(message);
    return true;
  } catch (e) {
    toast(text);
    return false;
  }
}

/* ---------- contract address ---------- */
function contract() {
  $$('[data-copy]').forEach(b => b.addEventListener('click', () => copyText(b.dataset.copy, COPY.caCopied)));
  const el = $('#ca');
  if (!el || !V.caStated(register.ca)) return;
  const act = $('#ca-act');
  let timer = 0;
  el.addEventListener('click', async () => {
    const ok = await copyText(register.ca.value, COPY.caCopied);
    if (!ok) {
      const range = document.createRange();
      range.selectNodeContents($('.ca-val', el));
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    }
    act.textContent = ok ? COPY.copied : COPY.copyFailed;
    el.classList.toggle('ok', ok);
    clearTimeout(timer);
    timer = setTimeout(() => { act.textContent = COPY.copy; el.classList.remove('ok'); }, 1400);
  });
}

/* ---------- broken images walk the fallback chain, ending on the letter tile ---------- */
document.addEventListener('error', e => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.closest('.logo')) return;
  const next = (img.dataset.next || '').split(' ').filter(Boolean);
  if (next.length) {
    img.dataset.next = next.slice(1).join(' ');
    img.src = next[0];
  } else img.remove();
}, true);

const loaded = img => { const tile = img.closest && img.closest('.logo'); if (tile) tile.classList.add('has-img'); };
document.addEventListener('load', e => { if (e.target instanceof HTMLImageElement) loaded(e.target); }, true);
// Pictures in the static shell may have loaded before this script ran.
$$('.logo img').forEach(img => { if (img.complete && img.naturalWidth) loaded(img); });

/* ---------- hovering a row crossfades its logo into a mosaic of itself ---------- */
if (finePointer) document.addEventListener('pointerover', e => {
  const row = e.target.closest && e.target.closest('.row');
  const tile = row && $('.logo.has-img', row);
  const img = tile && $('img', tile);
  if (!img || $('canvas', tile) || !img.naturalWidth) return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 10;
  drawMosaic(canvas, img);
  tile.append(canvas);
});

/* ---------- numbers that count to their new value and flash ---------- */
const running = new WeakMap();
function countTo(el, from, to, format) {
  const final = format(to);
  if (el.textContent === final) return;
  const job = running.get(el);
  if (job) { cancelAnimationFrame(job.raf); clearTimeout(job.timer); }
  if (calm() || from === null || to === null || from === undefined) { el.textContent = final; return; }
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
  const start = performance.now();
  const next = {};
  const step = now => {
    const k = Math.min(1, (now - start) / 900);
    el.textContent = k < 1 ? format(from + (to - from) * (1 - Math.pow(1 - k, 4))) : final;
    if (k < 1) next.raf = requestAnimationFrame(step);
  };
  next.raf = requestAnimationFrame(step);
  next.timer = setTimeout(() => { cancelAnimationFrame(next.raf); el.textContent = final; }, 1200);
  running.set(el, next);
}
const FORMATS = { price: D.fmtPrice, change: D.fmtPct, volume: D.fmtUsd, liquidity: D.fmtUsd };

function updateRow(el, token) {
  const before = el._token || {};
  for (const key of Object.keys(FORMATS)) {
    countTo($(`[data-k="${key}"]`, el), before[key] ?? null, token[key], FORMATS[key]);
  }
  const change = $('.c-change', el);
  change.classList.toggle('up', token.change > 0);
  change.classList.toggle('down', token.change < 0);
  el._token = token;
}

function elementFrom(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

/* ---------- market ---------- */
async function getJSON(url, timeout = 10000, options = {}) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout);
  try {
    const res = await fetch(url, { ...options, signal: abort.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally { clearTimeout(timer); }
}

const market = { tokens: [], loaded: false, sort: 'boost', query: '', elements: new Map(), timer: 0, failures: 0, busy: false };
const ownAddress = () => (V.caStated(register.ca) ? register.ca.value : null);

function feed(state) {
  const pill = $('#pill');
  pill.dataset.feed = state;
  $('#pill-text').textContent = { wait: COPY.feedWait, live: COPY.feedLive, stale: COPY.feedStale, off: COPY.feedOff }[state];
}

function showError(message) {
  const el = $('#feed-error');
  el.textContent = message || '';
  el.hidden = !message;
}

async function fetchTrending() {
  const base = register.market.url;
  const top = D.topBoosts(await getJSON(base + '/token-boosts/top/v1'));
  if (!top.length) throw new Error('no Solana boosts');
  const previous = new Map(market.tokens.map(t => [t.address, t]));
  let answered = 0;
  const tokens = await Promise.all(top.map(async boost => {
    const address = boost.tokenAddress;
    try {
      const pair = D.selectPair(await getJSON(`${base}/tokens/v1/solana/${encodeURIComponent(address)}`), address);
      if (!pair) throw new Error('no pair');
      answered++;
      return D.normalisePair(pair, address, boost.icon);
    } catch (e) {
      return previous.get(address) || D.emptyToken(address);
    }
  }));
  if (!answered) throw new Error('no token details');
  return tokens;
}

function visibleTokens() {
  let list = D.boardRows(market.tokens, ownAddress());
  if (market.sort !== 'boost') list = list.slice().sort((a, b) => (b[market.sort] ?? -Infinity) - (a[market.sort] ?? -Infinity));
  const q = market.query.trim().toLowerCase();
  if (q) list = list.filter(t => `${t.symbol || ''} ${t.name || ''}`.toLowerCase().includes(q));
  return list;
}

function renderRows() {
  if (!market.loaded) return;
  const box = $('#rows');
  const list = visibleTokens();
  const keep = new Set(list.map(t => market.elements.get(t.address)));
  // Drops filtered rows, skeletons, dash rows and the empty notice in one pass.
  [...box.children].forEach(n => { if (!keep.has(n)) n.remove(); });
  let added = 0;
  list.forEach((token, i) => {
    let el = market.elements.get(token.address);
    const identity = [token.symbol, token.name, token.image, token.url].join('|');
    if (!el || el._identity !== identity) {
      const fresh = elementFrom(V.tokenRow(token, i + 2));
      fresh._identity = identity;
      fresh._token = token;
      if (el) el.replaceWith(fresh);
      else if (!calm()) {
        fresh.classList.add('fresh');
        fresh.style.setProperty('--i', added++);
        const done = () => fresh.classList.remove('fresh');
        fresh.addEventListener('animationend', e => { if (e.target === fresh) done(); });
        setTimeout(done, FAILSAFE_MS);
      }
      el = fresh;
      market.elements.set(token.address, el);
    } else updateRow(el, token);
    $('.c-rank', el).textContent = i + 2;
    if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null);
  });
  if (!list.length) {
    const empty = elementFrom(`<div class="board-empty"><h3>${COPY.noMatchTitle}</h3><p>${COPY.noMatch}</p><button type="button" class="bt sm gd">${COPY.clearFilter}</button></div>`);
    $('button', empty).addEventListener('click', () => {
      market.query = '';
      $('#q').value = '';
      renderRows();
    });
    box.append(empty);
  }
}

function renderTicker() {
  const track = $('#ticker');
  const items = market.tokens.filter(t => t.symbol).map(t =>
    `<span class="tick"><b>${V.esc(t.symbol)}</b><span>${D.fmtPrice(t.price)}</span><em class="${t.change > 0 ? 'up' : ''}">${D.fmtPct(t.change)}</em></span>`).join('');
  if (!items) return;
  // Two identical halves make the loop seamless; reduced motion shows one, scrollable.
  track.innerHTML = calm() ? items : `<span style="display:contents">${items}</span><span style="display:contents" aria-hidden="true">${items}</span>`;
  track.classList.toggle('run', !calm());
}

function renderStats() {
  const list = market.tokens;
  const volumes = list.map(t => t.volume).filter(v => v !== null);
  const changes = list.map(t => t.change).filter(v => v !== null);
  setStat('s-count', list.length || null, D.fmtInt);
  setStat('s-volume', volumes.length ? volumes.reduce((a, b) => a + b, 0) : null, D.fmtUsd);
  setStat('s-up', changes.length ? changes.filter(c => c > 0).length : null, D.fmtInt);
}
function setStat(id, value, format) {
  const el = document.getElementById(id);
  countTo(el, el._value ?? null, value, format);
  el._value = value;
}

async function refreshMarket() {
  if (register.market.state !== 'stated') {
    feed('off');
    showError(COPY.noSource);
    $('#rows').innerHTML = '';
    return POLL_MS;
  }
  try {
    market.tokens = await fetchTrending();
    market.loaded = true;
    market.failures = 0;
    feed('live');
    showError('');
    renderRows();
    renderTicker();
    renderStats();
    pages.refresh();
    queueHeroArt();
    return POLL_MS;
  } catch (e) {
    market.failures++;
    feed('stale');
    if (market.loaded) showError(COPY.errStale);
    else {
      showError(COPY.errEmpty);
      $('#rows').innerHTML = Array.from({ length: 9 }, (_, i) => V.tokenRow(D.emptyToken(''), i + 2)).join('');
    }
    return D.backoffDelay(market.failures);
  }
}

async function refreshSlot() {
  if (register.rpc.state !== 'stated') return;
  try {
    const body = await getJSON(register.rpc.url, 8000, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getSlot' }) });
    if (Number.isFinite(body.result)) setStat('s-slot', body.result, D.fmtInt);
  } catch (e) { /* the last good slot stays */ }
}

/* ---------- pinned row: follows the CA record only ---------- */
const own = { token: null, pumpImage: null, html: '', failures: 0 };

function renderOwn(failed = false) {
  const html = V.ownRow(register.ca, own.token, { failed, pumpImage: own.pumpImage });
  const current = $('#own');
  const identity = own.token ? [own.token.symbol, own.token.name, own.token.image, own.token.url, own.pumpImage].join('|') : html;
  if (own.html === identity && own.token) updateRow(current, own.token);
  else {
    const next = elementFrom(html);
    next._token = own.token;
    current.replaceWith(next);
    own.html = identity;
  }
}

// Optional extra. It is never awaited by the row and never reports an error.
function refreshPumpImage(ca) {
  if (register.pumpfun.state !== 'stated') return;
  getJSON(`${register.pumpfun.url}/coins/${ca}`, 6000)
    .then(coin => {
      const image = D.httpsOnly(coin && coin.image_uri);
      if (image && image !== own.pumpImage) {
        own.pumpImage = image.replace(/ /g, '%20');
        if (own.token) renderOwn();
      }
    })
    .catch(() => {});
}

async function refreshOwn() {
  const ca = ownAddress();
  if (!ca || register.market.state !== 'stated') return POLL_MS;
  refreshPumpImage(ca);
  try {
    const body = await getJSON(`${register.market.url}/latest/dex/tokens/${ca}`);
    const pair = D.selectPair(body && body.pairs, ca);
    if (!pair) throw new Error('no pair yet');
    own.token = D.normalisePair(pair, ca, null);
    own.failures = 0;
    renderOwn();
    return POLL_MS;
  } catch (e) {
    own.failures++;
    if (!own.token) renderOwn(true);
    return D.backoffDelay(own.failures);
  }
}

/* Each source polls on its own clock: paused while hidden, immediate on return. */
function poller(task) {
  let timer = 0, busy = false;
  const run = async () => {
    clearTimeout(timer);
    if (busy || document.hidden) return;
    busy = true;
    let delay = POLL_MS;
    try { delay = await task(); } finally { busy = false; }
    if (!document.hidden) timer = setTimeout(run, delay || POLL_MS);
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else run(); });
  // A tab that loads hidden still gets one first read.
  if (document.hidden) task();
  else run();
}

function board() {
  $$('.tabs button').forEach(b => b.addEventListener('click', () => {
    market.sort = b.dataset.sort;
    $$('.tabs button').forEach(x => {
      x.classList.toggle('on', x === b);
      x.setAttribute('aria-pressed', String(x === b));
    });
    renderRows();
  }));
  let typing = 0;
  $('#q').addEventListener('input', e => {
    market.query = e.target.value;
    clearTimeout(typing);
    typing = setTimeout(renderRows, 120);
  });
  poller(refreshMarket);
  poller(refreshOwn);
  poller(async () => { await refreshSlot(); return POLL_MS; });
}

/* ---------- tiles ---------- */
const N = 24;
const ink = {};
const cssColor = name => getComputedStyle(root).getPropertyValue(name).trim();

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Centre-contain the picture on a 24x24 grid; transparent cells stay empty.
function tilesFrom(img) {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d', { willReadFrequently: true });
  const k = N / Math.max(img.naturalWidth, img.naturalHeight);
  const w = img.naturalWidth * k, h = img.naturalHeight * k;
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, (N - w) / 2, (N - h) / 2, w, h);
  const d = x.getImageData(0, 0, N, N).data;
  return Array.from({ length: N * N }, (_, i) => {
    const [r, g, b, a] = d.subarray(i * 4, i * 4 + 4);
    if (a < 48) return null;
    return { rgb: `rgba(${r},${g},${b},${(a / 255).toFixed(2)})`, hex: '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('') };
  });
}

function drawCell(ctx, size, i, tile, alpha = 1) {
  const s = size / N, gap = Math.max(1, Math.round(s * 0.1));
  const x = (i % N) * s, y = Math.floor(i / N) * s;
  ctx.globalAlpha = 1;
  ctx.fillStyle = ink.block;
  ctx.fillRect(x, y, s, s);
  ctx.globalAlpha = tile ? alpha : 0.05;
  if (tile && tile.art) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tile.art, tile.sx, tile.sy, 1, 1, x + gap / 2, y + gap / 2, s - gap, s - gap);
  } else {
    ctx.fillStyle = tile ? tile.rgb : ink.fg;
    ctx.fillRect(x + gap / 2, y + gap / 2, s - gap, s - gap);
  }
  ctx.globalAlpha = 1;
}
function drawAll(canvas, tiles) {
  const ctx = canvas.getContext('2d');
  tiles.forEach((t, i) => drawCell(ctx, canvas.width, i, t));
}
// Two wave sources lighting a lattice of squares. Painted once per size; CSS drifts it.
function field() {
  const canvas = $('#field');
  const paint = () => {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const S = 18, k = 0.045, y0 = H * 0.38;
    for (let y = S / 2; y < H; y += S) {
      for (let x = S / 2; x < W; x += S) {
        const v = Math.cos(k * Math.hypot(x - (W / 2 - 140), y - y0)) + Math.cos(k * Math.hypot(x - (W / 2 + 140), y - y0));
        const i = (v * v) / 4;
        if (i < 0.08) continue;
        ctx.globalAlpha = i > 0.82 ? (i - 0.82) * 1.4 : i * 0.2;
        ctx.fillStyle = i > 0.82 ? ink.fg : ink.accent;
        ctx.fillRect(x - 6, y - 6, 12, 12);
      }
    }
  };
  paint();
  let wait = 0;
  addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(paint, 200); });
}

const onScreen = el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };

// Board logos join the hero rotation. Their host forbids pixel reads, so each logo is
// shrunk to 24x24 and its pixels are copied across with drawImage, never read back.
function tilesOf(img) {
  const small = document.createElement('canvas');
  small.width = small.height = N;
  drawMosaic(small, img);
  return Array.from({ length: N * N }, (_, i) => ({ art: small, sx: i % N, sy: Math.floor(i / N) }));
}

const heroQueue = [];
const heroSeen = new Set();
function queueHeroArt() {
  if (calm()) return;
  for (const t of market.tokens.slice(0, 4)) {
    if (!t.image || !t.symbol || heroSeen.has(t.address)) continue;
    heroSeen.add(t.address);
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => heroQueue.push({ name: '$' + t.symbol, tiles: tilesOf(img) });
    img.src = t.image;
  }
}

// Hero block: hold, dissolve, shuffle, paint upward, next picture. Only changed cells
// are redrawn, and nothing is drawn while it holds, is off screen or the tab is hidden.
function heroBlock(brand) {
  const canvas = $('#hblock');
  drawAll(canvas, brand);
  if (calm()) return;
  const ctx = canvas.getContext('2d');
  const scan = $('#scan');
  let tiles = brand, turn = 0;
  let solid = tiles.filter(Boolean);
  const next = () => {
    const pool = [{ name: COPY.gridLabel, tiles: brand }, ...heroQueue];
    const item = pool[++turn % pool.length];
    tiles = item.tiles;
    solid = tiles.filter(Boolean);
    $('#hname').textContent = item.name;
  };
  const T = { done: 3800, dissolve: 900, shuffle: 1600, paint: 2100 };
  const NEXT = { done: 'dissolve', dissolve: 'shuffle', shuffle: 'paint', paint: 'done' };
  const LABEL = { done: COPY.phaseDone, dissolve: COPY.phaseFade, shuffle: COPY.phaseShuffle, paint: COPY.phasePaint };
  let phase = 'done', elapsed = 0, painted = 0;
  const TICK = 50;
  setInterval(() => {
    if (document.hidden || !onScreen(canvas)) return;
    elapsed += TICK;
    if (phase === 'dissolve' || phase === 'shuffle') {
      for (let n = 0; n < 28; n++) {
        const i = (Math.random() * N * N) | 0;
        drawCell(ctx, canvas.width, i, Math.random() < 0.55 ? solid[(Math.random() * solid.length) | 0] : null, 0.2 + Math.random() * 0.5);
      }
    } else if (phase === 'paint') {
      const target = Math.min(N, Math.ceil((elapsed / T.paint) * N));
      for (; painted < target; painted++) {
        const row = N - 1 - painted;
        for (let c = 0; c < N; c++) drawCell(ctx, canvas.width, row * N + c, tiles[row * N + c]);
      }
      scan.style.transform = `translateY(${((1 - Math.min(1, elapsed / T.paint)) * canvas.clientHeight).toFixed(1)}px)`;
    }
    if (elapsed >= T[phase]) {
      if (phase === 'paint') drawAll(canvas, tiles);
      phase = NEXT[phase];
      elapsed = 0;
      painted = 0;
      if (phase === 'shuffle') next();
      scan.classList.toggle('on', phase === 'paint');
      $('#hphase').textContent = LABEL[phase];
    }
  }, TICK);
}

function stepArt(tiles) {
  $$('[data-stage]').forEach(canvas => {
    const stage = Number(canvas.dataset.stage), ctx = canvas.getContext('2d');
    tiles.forEach((t, i) => {
      const row = Math.floor(i / N), col = i % N;
      if (stage === 0) drawCell(ctx, canvas.width, i, (row > 8 && row < 15 && col > 8 && col < 15) ? t : null, 0.5);
      else if (stage === 1) drawCell(ctx, canvas.width, i, row >= 12 ? t : null);
      else if (stage === 2) drawCell(ctx, canvas.width, i, t);
      else drawCell(ctx, canvas.width, i, t, 0.25);
    });
  });
}

function painter(brandTiles) {
  const canvas = $('#dcv'), ctx = canvas.getContext('2d'), log = $('#log');
  let tiles = brandTiles, timer = 0, again = 0;
  const rowLine = n => `<div class="rowdone"><i></i><span>${COPY.row} ${String(n).padStart(2, '0')} ${COPY.rowFilled}</span><b>${N}</b></div>`;
  const line = (i, t) => `<div><i style="background:${t ? t.rgb : 'transparent'}"></i><span>${COPY.row} ${String(N - Math.floor(i / N)).padStart(2, '0')} · ${COPY.col} ${String((i % N) + 1).padStart(2, '0')}</span><b>${t ? t.hex : '·'}</b></div>`;
  // Bottom row first.
  const order = [];
  for (let row = N - 1; row >= 0; row--) for (let c = 0; c < N; c++) order.push(row * N + c);
  const progress = k => {
    $('#dcount').textContent = k;
    $('#drow').textContent = Math.floor(k / N);
  };
  const complete = () => {
    clearInterval(timer);
    clearTimeout(again);
    drawAll(canvas, tiles);
    log.innerHTML = order.filter(i => tiles[i]).slice(-26).map(i => line(i, tiles[i])).join('');
    progress(N * N);
  };
  const play = () => {
    clearInterval(timer);
    clearTimeout(again);
    if (calm()) return complete();
    ctx.fillStyle = ink.block;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    log.innerHTML = '';
    let k = 0;
    timer = setInterval(() => {
      if (document.hidden || !onScreen(canvas)) return;
      let html = '';
      for (let n = 0; n < 3 && k < order.length; n++, k++) {
        drawCell(ctx, canvas.width, order[k], tiles[order[k]]);
        if (tiles[order[k]]) html += line(order[k], tiles[order[k]]);
        if ((k + 1) % N === 0) html += rowLine((k + 1) / N);
      }
      log.insertAdjacentHTML('beforeend', html);
      while (log.children.length > 26) log.firstChild.remove();
      progress(k);
      if (k >= order.length) {
        clearInterval(timer);
        again = setTimeout(play, 3800);
      }
    }, 40);
  };
  complete();
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) { io.disconnect(); play(); }
    }, { threshold: 0.35 });
    io.observe(canvas);
  }

  const use = async file => {
    if (!file) return;
    if (!/^image\//.test(file.type)) return toast(COPY.badFile);
    if (file.size > 15e6) return toast(COPY.bigFile);
    const url = URL.createObjectURL(file);
    try {
      tiles = tilesFrom(await loadImage(url));
      $('#dname').textContent = file.name;
      toast(COPY.loaded);
      play();
    } catch (e) { toast(COPY.badFile); } finally { URL.revokeObjectURL(url); }
  };
  $('#file').addEventListener('change', e => { use(e.target.files[0]); e.target.value = ''; });
  const drop = $('#drop');
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); use(e.dataTransfer.files[0]); });
  $('#reset').addEventListener('click', () => { tiles = brandTiles; $('#dname').textContent = 'SHRIVO mark'; play(); });
  $('#save').addEventListener('click', () => {
    const out = document.createElement('canvas');
    out.width = out.height = 960;
    drawAll(out, tiles);
    out.toBlob(blob => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'shrivo-block.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(COPY.saved);
    }, 'image/png');
  });
}

function counters() {
  if (calm() || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    const el = e.target, n = Number(el.dataset.n), suffix = el.dataset.suffix || '', start = performance.now();
    const final = n + suffix;
    const step = now => {
      const k = Math.min(1, (now - start) / 1600);
      el.textContent = Math.round(n * (1 - Math.pow(1 - k, 4))) + suffix;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { el.textContent = final; }, FAILSAFE_MS);
  }), { threshold: 0.6 });
  $$('[data-n]').forEach(el => io.observe(el));
}

/* ---------- boot ---------- */
reveal();
chrome();
contract();
counters();
if (V.caStated(register.ca)) renderOwn();
ink.block = cssColor('--color-block');
ink.fg = cssColor('--color-fg');
ink.accent = cssColor('--color-accent');
field();
const pages = initPages({
  register,
  getJSON,
  toast,
  copyText,
  lookup(address) {
    const rows = D.boardRows(market.tokens, ownAddress());
    const i = rows.findIndex(t => t.address === address);
    if (i >= 0) return { token: rows[i].symbol ? rows[i] : null, rank: i + 2 };
    if (address === ownAddress() && own.token) return { token: own.token, rank: 1 };
    return { token: null, rank: null };
  },
});
board();
loadImage('./logo.png').then(img => {
  const tiles = tilesFrom(img);
  heroBlock(tiles);
  stepArt(tiles);
  painter(tiles);
}).catch(() => {});
