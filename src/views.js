// HTML builders. Used at build time (static shell) and in the browser (rows).
import { DASH, fmtPrice, fmtUsd, fmtPct } from './data.js';
import { COPY } from './copy.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const caStated = r => !!r && r.state === 'stated' && BASE58.test(r.value || '');
export const linkStated = r => !!r && r.state === 'stated' && /^https:\/\/[^\s"'<>]+$/.test(r.url || '');

// The record stores the URL; the handle is derived from it.
export function handleFrom(kind, url) {
  const parts = new URL(url).pathname.split('/').filter(Boolean);
  if (!parts.length) return new URL(url).hostname;
  return kind === 'x' ? '@' + parts[0] : parts.slice(0, 2).join('/');
}

// Official marks. X: logo.svg from the X brand toolkit. GitHub: primer/octicons mark-github-24.
export const ICONS = {
  x: '<svg viewBox="0 0 1200 1227" aria-hidden="true"><path d="M714.163 519.284L1160.89 0H1055.03L667.137 450.887L357.328 0H0L468.492 681.821L0 1226.37H105.866L515.491 750.218L842.672 1226.37H1200L714.137 519.284H714.163ZM569.165 687.828L521.697 619.934L144.011 79.6944H306.615L611.412 515.685L658.88 583.579L1055.08 1150.3H892.476L569.165 687.854V687.828Z"/></svg>',
  github: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.226 17.284c-2.965-.36-5.054-2.493-5.054-5.256 0-1.123.404-2.336 1.078-3.144-.292-.741-.247-2.314.09-2.965.898-.112 2.111.36 2.83 1.01.853-.269 1.752-.404 2.853-.404 1.1 0 1.999.135 2.807.382.696-.629 1.932-1.1 2.83-.988.315.606.36 2.179.067 2.942.72.854 1.101 2 1.101 3.167 0 2.763-2.089 4.852-5.098 5.234.763.494 1.28 1.572 1.28 2.807v2.336c0 .674.561 1.056 1.235.786 4.066-1.55 7.255-5.615 7.255-10.646C23.5 6.188 18.334 1 11.978 1 5.62 1 .5 6.188.5 12.545c0 4.986 3.167 9.12 7.435 10.669.606.225 1.19-.18 1.19-.786V20.63a2.9 2.9 0 0 1-1.078.224c-1.483 0-2.359-.808-2.987-2.313-.247-.607-.517-.966-1.034-1.033-.27-.023-.359-.135-.359-.27 0-.27.45-.471.898-.471.652 0 1.213.404 1.797 1.235.45.651.921.943 1.483.943.561 0 .92-.202 1.437-.719.382-.381.674-.718.944-.943"/></svg>',
};
const SOCIAL = [['x', 'X'], ['github', 'GitHub']];

export function socialIcons(register) {
  return SOCIAL.map(([key, label]) => {
    const r = register[key];
    if (linkStated(r))
      return `<a class="soc" data-social="${key}" href="${esc(r.url)}" target="_blank" rel="noopener" aria-label="${label}: ${esc(handleFrom(key, r.url))}">${ICONS[key]}</a>`;
    return `<span class="soc is-off" data-social="${key}" role="img" aria-disabled="true" aria-label="${label}: ${COPY.soon}">${ICONS[key]}</span>`;
  }).join('');
}

export function footSocial(register) {
  return SOCIAL.map(([key, label]) => {
    const r = register[key];
    return linkStated(r)
      ? `<a class="ft-link" href="${esc(r.url)}" target="_blank" rel="noopener">${label} ${esc(handleFrom(key, r.url))}</a>`
      : `<span class="ft-link is-off" aria-disabled="true">${label} · ${COPY.soon}</span>`;
  }).join('');
}

export function footSources(register) {
  return [['market', 'DexScreener'], ['pumpfun', 'pump.fun'], ['rpc', 'PublicNode']].map(([key, label]) => {
    const r = register[key];
    return r && r.state === 'stated' && r.site
      ? `<a class="ft-link" href="${esc(r.site)}" target="_blank" rel="noopener">${label}</a>`
      : `<span class="ft-link is-off" aria-disabled="true">${label}</span>`;
  }).join('');
}

export function caSlot(record) {
  if (caStated(record))
    return `<button type="button" class="ca ca-live" id="ca" data-ca="${esc(record.value)}" aria-label="${COPY.caCopyLabel}">
      <span class="ca-tag">${COPY.caTag}</span><span class="ca-val">${esc(record.value)}</span><span class="ca-act" id="ca-act" aria-live="polite">${COPY.copy}</span></button>`;
  return `<div class="ca ca-off" id="ca" aria-disabled="true"><span class="ca-tag">${COPY.caTag}</span><span class="ca-val">${COPY.caSoon}</span></div>`;
}

export function footCa(record) {
  return caStated(record)
    ? `<button type="button" class="ft-ca" data-copy="${esc(record.value)}">${COPY.caTag} ${esc(record.value)}</button>`
    : '';
}

export function logoTile(sources, symbol) {
  const list = sources.filter(Boolean);
  const letter = esc(([...String(symbol || '?')][0] || '?').toUpperCase());
  const img = list.length
    ? `<img src="${esc(list[0])}" data-next="${esc(list.slice(1).join(' '))}" alt="" width="40" height="40" decoding="async" referrerpolicy="no-referrer">`
    : '';
  return `<span class="logo"><b aria-hidden="true">${letter}</b>${img}</span>`;
}

const cell = (key, label, value, extra = '') => `<span class="c c-${key} ${extra}"><i>${label}</i><span data-k="${key}">${value}</span></span>`;
const trend = v => (v === null || v === undefined ? '' : v > 0 ? 'up' : v < 0 ? 'down' : '');

function rowBody(rank, tile, symbol, name, values, change) {
  return `<span class="c-rank">${rank}</span>${tile}
    <span class="c-id"><b data-k="symbol">${esc(symbol)}</b><small data-k="name">${esc(name)}</small></span>
    ${cell('price', COPY.colPrice, values.price)}
    ${cell('change', COPY.colChange, values.change, trend(change))}
    ${cell('volume', COPY.colVolume, values.volume)}
    ${cell('liquidity', COPY.colLiquidity, values.liquidity)}`;
}

export const tokenValues = t => ({ price: fmtPrice(t.price), change: fmtPct(t.change), volume: fmtUsd(t.volume), liquidity: fmtUsd(t.liquidity) });

export function tokenRow(t, rank) {
  const body = rowBody(rank, logoTile([t.image], t.symbol), t.symbol || DASH, t.name || DASH, tokenValues(t), t.change);
  return t.url
    ? `<a class="row spot" data-address="${esc(t.address)}" href="#/token/${esc(t.address)}">${body}</a>`
    : `<div class="row spot" data-address="${esc(t.address)}">${body}</div>`;
}

const DOTS = '· · · · ·';
const waiting = { price: DOTS, change: DOTS, volume: DOTS, liquidity: DOTS };

// Row #1. CA absent: brand placeholder. CA stated: live figures once they arrive.
export function ownRow(record, token, { failed = false, pumpImage = null } = {}) {
  const brand = './logo-64.png';
  if (!caStated(record))
    return `<div class="row own spot" id="own" data-own="absent" aria-disabled="true">${rowBody(1, logoTile([brand], 'S'), 'SHRIVO', COPY.ownAbsent, waiting, null)}</div>`;
  if (!token) {
    const values = failed ? { price: DASH, change: DASH, volume: DASH, liquidity: DASH } : waiting;
    return `<div class="row own spot" id="own" data-own="${failed ? 'error' : 'loading'}">${rowBody(1, logoTile([brand], 'S'), 'SHRIVO', failed ? COPY.ownError : COPY.ownLoading, values, null)}</div>`;
  }
  const tile = logoTile([pumpImage, token.image, brand], token.symbol);
  const body = rowBody(1, tile, token.symbol || 'SHRIVO', token.name || 'SHRIVO', tokenValues(token), token.change);
  return token.url
    ? `<a class="row own spot" id="own" data-own="live" href="#/token/${esc(record.value)}">${body}</a>`
    : `<div class="row own spot" id="own" data-own="live">${body}</div>`;
}

export function skeletonRows(n = 9) {
  return Array.from({ length: n }, (_, i) => `<div class="row skel" style="--i:${i}" aria-hidden="true"><span class="c-rank">${i + 2}</span><span class="logo"></span><span class="bar"></span></div>`).join('');
}
