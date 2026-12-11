// Every external fact lives here, one record each.
// state: 'stated' | 'absent' | 'unconfirmed'. Anything not 'stated' renders inert.
// To go live, edit these records only:
//   ca:     { state: 'stated', value: '<mint address>' }
//   x:      { state: 'stated', url: 'https://x.com/<name>' }
//   github: { state: 'stated', url: 'https://github.com/<owner>/<repo>' }
export const register = {
  ca: { state: 'absent', value: '' },
  x: { state: 'absent', url: '' },
  github: { state: 'absent', url: '' },

  domain: { state: 'stated', url: 'https://shrivo.fun' },
  market: { state: 'stated', url: 'https://api.dexscreener.com', site: 'https://dexscreener.com' },
  pumpfun: { state: 'stated', url: 'https://frontend-api.pump.fun', site: 'https://pump.fun' },
  rpc: { state: 'stated', url: 'https://solana-rpc.publicnode.com', site: 'https://publicnode.com' },
  explorer: { state: 'stated', url: 'https://solscan.io' },
};
