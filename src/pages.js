// Hash routing plus the draft, token and docs views. Hash routes need no server rewrites.
import { COPY } from './copy.js';
import * as D from './data.js';
import * as V from './views.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function parseRoute(hash) {
  if (!hash.startsWith('#/')) return { view: 'home', anchor: hash.slice(1) };
  const [name, arg = ''] = hash.slice(2).split('/');
  if (name === '' ) return { view: 'home', anchor: '' };
  if (name === 'draft' || name === 'docs') return { view: name };
  if (name === 'token' && ADDRESS.test(arg)) return { view: 'token', address: arg };
  return { view: 'missing' };
}

// Draws any picture onto a 24x24 canvas; CSS keeps the pixels hard-edged.
// Drawing works even for cross-origin images, because nothing is read back.
export function drawMosaic(canvas, img) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const k = canvas.width / Math.max(img.naturalWidth, img.naturalHeight);
  const w = img.naturalWidth * k, h = img.naturalHeight * k;
  ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
}

export function initPages({ register, getJSON, toast, copyText, lookup }) {
  let current = parseRoute(location.hash);

  /* ---------- token view ---------- */
  let shown = null;
  let artFor = '';
  const step = (id, state) => {
    const li = $('#' + id);
    li.className = state;
    $('em', li).textContent = state === 'done' ? COPY.done : state === 'now' ? COPY.working : '';
  };

  function paintToken(address, token, rank, failed) {
    const t = token || D.emptyToken(address);
    $('#t-symbol').textContent = t.symbol ? '$' + t.symbol : D.DASH;
    $('#t-name').textContent = t.name || '';
    $('#t-price').textContent = D.fmtPrice(t.price);
    $('#t-change').textContent = D.fmtPct(t.change);
    $('#t-change').classList.toggle('hot', t.change > 0);
    $('#t-volume').textContent = D.fmtUsd(t.volume);
    $('#t-liquidity').textContent = D.fmtUsd(t.liquidity);
    $('#t-venue').textContent = t.venue || D.DASH;
    $('#t-quote').textContent = t.quote || D.DASH;
    $('#t-rank').textContent = rank ? '#' + rank : D.DASH;
    $('#t-addr').textContent = address;
    const chip = $('#t-chip');
    chip.textContent = token ? COPY.chipLive : failed ? COPY.chipFailed : COPY.chipLoading;
    chip.classList.toggle('work', !token && !failed);
    chip.classList.toggle('lit', !!token);

    const dex = $('#t-dex');
    if (t.url) dex.href = t.url; else dex.removeAttribute('href');
    dex.classList.toggle('off', !t.url);
    const scan = $('#t-scan');
    if (register.explorer.state === 'stated') scan.href = `${register.explorer.url}/token/${address}`;
    scan.classList.toggle('off', register.explorer.state !== 'stated');

    step('st-data', token ? 'done' : 'now');

    const key = address + '|' + (t.image || '');
    if (key === artFor) return;
    artFor = key;
    $('#t-logo').innerHTML = V.logoTile([t.image], t.symbol).replace(/^<span class="logo">|<\/span>$/g, '');
    $('#t-logo').classList.remove('has-img');
    $('#t-mosaic-name').textContent = t.symbol ? '$' + t.symbol : D.DASH;
    const canvas = $('#t-mosaic');
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    step('st-art', t.image ? 'now' : 'later');
    if (!t.image) return;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => { if (artFor === key) { drawMosaic(canvas, img); step('st-art', 'done'); } };
    img.onerror = () => { if (artFor === key) step('st-art', 'later'); };
    img.src = t.image;
  }

  async function showToken(address) {
    shown = address;
    const known = lookup(address);
    paintToken(address, known.token, known.rank, false);
    if (known.token || register.market.state !== 'stated') return;
    try {
      const pair = D.selectPair(await getJSON(`${register.market.url}/tokens/v1/solana/${address}`), address);
      if (shown !== address) return;
      if (!pair) throw new Error('no pair');
      paintToken(address, D.normalisePair(pair, address, null), null, false);
    } catch (e) {
      if (shown === address) paintToken(address, null, null, true);
    }
  }

  $('#t-addr').addEventListener('click', () => copyText($('#t-addr').textContent, COPY.mintCopied));

  /* ---------- draft view: everything stays in this tab ---------- */
  const draft = { art: null };
  const sync = () => {
    $('#p-name').textContent = $('#d-name').value.trim() || COPY.draftName;
    $('#p-symbol').textContent = '$' + ($('#d-symbol').value || COPY.draftTicker);
    const story = $('#d-story').value.trim();
    $('#p-story').textContent = story;
    $('#p-story').hidden = !story;
  };
  $('#d-name').addEventListener('input', sync);
  $('#d-story').addEventListener('input', sync);
  $('#d-symbol').addEventListener('input', e => {
    e.target.value = e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    sync();
  });
  const useArt = file => {
    if (!file) return;
    if (!/^image\//.test(file.type)) return toast(COPY.badFile);
    if (file.size > 15e6) return toast(COPY.bigFile);
    const url = URL.createObjectURL(file);
    const pv = $('#dpv');
    pv.innerHTML = '<span class="sp"></span>';
    const img = new Image();
    img.onload = () => {
      draft.art = img;
      pv.textContent = '';
      pv.style.backgroundImage = $('#p-logo').style.backgroundImage = `url("${url}")`;
      drawMosaic($('#p-mosaic'), img);
      $('#p-note').textContent = COPY.mosaicReady;
      $('#ddrop-title').textContent = COPY.replaceArt;
      $('#d-save').disabled = false;
    };
    img.onerror = () => { pv.textContent = '+'; URL.revokeObjectURL(url); toast(COPY.badFile); };
    img.src = url;
  };
  $('#dfile').addEventListener('change', e => { useArt(e.target.files[0]); e.target.value = ''; });
  const drop = $('#ddrop');
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); useArt(e.dataTransfer.files[0]); });
  $('#d-save').addEventListener('click', () => {
    if (!draft.art) return;
    const out = document.createElement('canvas');
    out.width = out.height = 960;
    const x = out.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage($('#p-mosaic'), 0, 0, 960, 960);
    out.toBlob(blob => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'shrivo-card.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast(COPY.saved);
    }, 'image/png');
  });

  /* ---------- router ---------- */
  function show(scroll) {
    current = parseRoute(location.hash);
    $$('[data-view]').forEach(el => { el.hidden = el.dataset.view !== current.view; });
    shown = null;
    if (current.view === 'token') showToken(current.address);
    $$('#nav a').forEach(a => { if (a.getAttribute('href').startsWith('#/')) a.classList.toggle('on', a.getAttribute('href') === '#/' + current.view); });
    if (!scroll) return;
    const target = current.view === 'home' && current.anchor && current.anchor !== 'top' ? document.getElementById(current.anchor) : null;
    if (target) target.scrollIntoView();
    else window.scrollTo({ top: 0, behavior: 'instant' });
  }
  addEventListener('hashchange', () => show(true));
  show(location.hash.length > 1);

  return {
    // Called after each market refresh so an open token view follows along.
    refresh() {
      if (current.view !== 'token') return;
      const known = lookup(current.address);
      if (known.token) paintToken(current.address, known.token, known.rank, false);
    },
  };
}
