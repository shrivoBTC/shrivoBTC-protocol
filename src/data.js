// Pure data helpers (no DOM), shared by the page and the gates.
export const DASH = '-';

const num = v => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

export function fmtPrice(v) {
  const n = num(v);
  if (n === null) return DASH;
  if (n >= 1000) return '$' + n.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (n >= 1) return '$' + n.toFixed(2);
  if (n === 0) return '$0';
  const decimals = Math.min(12, Math.ceil(-Math.log10(n)) + 3);
  return '$' + n.toFixed(decimals);
}

export function fmtUsd(v) {
  const n = num(v);
  if (n === null) return DASH;
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + n.toFixed(0);
}

export function fmtPct(v) {
  const n = num(v);
  if (n === null) return DASH;
  const digits = Math.abs(n) >= 1000 ? 0 : 2;
  return (n > 0 ? '+' : '') + n.toFixed(digits) + '%';
}

export function fmtInt(v) {
  const n = num(v);
  return n === null ? DASH : Math.round(n).toLocaleString('en-US');
}

export function topBoosts(list, count = 10) {
  if (!Array.isArray(list)) throw new Error('unexpected boost list');
  const best = new Map();
  for (const item of list) {
    if (!item || item.chainId !== 'solana' || !item.tokenAddress) continue;
    const prev = best.get(item.tokenAddress);
    if (!prev || (item.totalAmount || 0) > (prev.totalAmount || 0)) best.set(item.tokenAddress, item);
  }
  return [...best.values()].sort((a, b) => (b.totalAmount || 0) - (a.totalAmount || 0)).slice(0, count);
}

// Highest 24h volume wins. Pairs where the token is the base side are preferred,
// because priceUsd always describes the base token.
export function selectPair(pairs, address) {
  const solana = (Array.isArray(pairs) ? pairs : []).filter(p => p && p.chainId === 'solana');
  const asBase = solana.filter(p => p.baseToken && p.baseToken.address === address);
  const pool = asBase.length ? asBase : solana;
  return pool.slice().sort((a, b) => ((b.volume || {}).h24 || 0) - ((a.volume || {}).h24 || 0))[0] || null;
}

export const httpsOnly = u => (typeof u === 'string' && /^https:\/\//i.test(u) ? u : null);

export function normalisePair(pair, address, fallbackImage) {
  const base = (pair && pair.baseToken) || {};
  return {
    address,
    symbol: base.symbol || null,
    name: base.name || null,
    price: num(pair && pair.priceUsd),
    change: num(pair && pair.priceChange && pair.priceChange.h24),
    volume: num(pair && pair.volume && pair.volume.h24),
    liquidity: num(pair && pair.liquidity && pair.liquidity.usd),
    image: httpsOnly(pair && pair.info && pair.info.imageUrl) || httpsOnly(fallbackImage),
    url: httpsOnly(pair && pair.url),
    venue: (pair && pair.dexId) || null,
    quote: (pair && pair.quoteToken && pair.quoteToken.symbol) || null,
  };
}

export const emptyToken = address => normalisePair(null, address, null);

// Rows 2-10: the pinned token never appears twice.
export function boardRows(tokens, ownAddress, count = 9) {
  return tokens.filter(t => !ownAddress || t.address !== ownAddress).slice(0, count);
}

export function backoffDelay(failures) {
  return Math.min(60000, 2000 * 2 ** Math.max(0, failures - 1));
}
