# SHRIVO

**Any logo, squared up.**

[![Live site](https://img.shields.io/badge/live-shrivo.fun-fb7600)](https://shrivo.fun)
![Chain](https://img.shields.io/badge/chain-Solana-000000)

**Contract address:** coming soon

## Overview

SHRIVO is a small static website with two working parts: a tile painter that rebuilds any picture as a 24 × 24 block inside your browser, and a live board of boosted Solana tokens using public DexScreener data.

## Features

Working today:

- Tile painter: pick or drop an image, watch it assemble, save it as a PNG. The file never leaves your device.
- Token board: top boosted Solana tokens with price, 24h change, volume and liquidity, refreshed every 60 seconds.
- Price ticker built from the same data.
- A pinned row and a copyable address bar, ready for the SHRIVO token once its address is published.
- Reduced-motion support.

Not built yet:

- Minting artwork on Solana (soon)
- Wallet connection (soon)

## Links

- Website: https://shrivo.fun
- X: coming soon
- GitHub: coming soon
- Whitepaper: [docs/whitepaper.md](docs/whitepaper.md)

## Development

```
npm install
npm run build     # builds dist/ and runs every check
npm run serve     # http://localhost:4517
```

Deploy the `dist/` folder as a static site.

The contract address, X link and GitHub link are records in [src/register.js](src/register.js). Set a record's `state` to `stated`, fill in its value, and rebuild.

`npm run assets` regenerates the web copies of the logo from the private `brand/` folder; the results in `public/` are what the build uses.

## License

MIT. See [LICENSE](LICENSE). Fonts are distributed under the SIL Open Font License.
