// Builds the static site into dist/. build({ outDir, register }) lets the gates
// render other register states without touching src/register.js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(root, ...p);

export const PUBLIC_FILES = ['logo.png', 'logo-64.png', 'touch.png', 'favicon.svg'];
export const FONTS = [
  ['chakra-petch', [600, 700]],
  ['bai-jamjuree', [400, 500, 600]],
  ['jetbrains-mono', [400, 500]],
];

export async function loadRegister() {
  return (await import(pathToFileURL(at('src/register.js')).href)).register;
}

export async function build({ outDir = at('dist'), register } = {}) {
  const records = register || (await loadRegister());
  const views = await import(pathToFileURL(at('src/views.js')).href);

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(path.join(outDir, 'fonts'), { recursive: true });

  await esbuild.build({
    entryPoints: [at('src/main.js')],
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2020',
    charset: 'utf8',
    outfile: path.join(outDir, 'app.js'),
    logLevel: 'warning',
    plugins: register ? [{
      name: 'register-override',
      setup(b) {
        b.onLoad({ filter: /[\\/]src[\\/]register\.js$/ }, () => ({ contents: 'export const register = ' + JSON.stringify(register), loader: 'js' }));
      },
    }] : [],
  });

  const tokens = fs.readFileSync(at('src/tokens.css'), 'utf8');
  const css = tokens + '\n' + fs.readFileSync(at('src/styles.css'), 'utf8');
  const min = await esbuild.transform(css, { loader: 'css', minify: true, target: ['chrome111', 'safari16.2', 'firefox113'] });
  fs.writeFileSync(path.join(outDir, 'styles.css'), min.code);

  const theme = /--brand-black:\s*(#[0-9a-f]{6})/i.exec(tokens)[1];
  const slots = {
    THEME: theme,
    DOMAIN: records.domain.state === 'stated' ? views.esc(records.domain.url) : '',
    CA: views.caSlot(records.ca),
    SOCIAL: views.socialIcons(records),
    OWNROW: views.ownRow(records.ca, null),
    SKELETONS: views.skeletonRows(),
    SOURCES: views.footSources(records),
    FOOTSOCIAL: views.footSocial(records),
    FOOTCA: views.footCa(records.ca),
  };
  const html = fs.readFileSync(at('src/index.html'), 'utf8').replace(/\{\{(\w+)\}\}/g, (m, key) => {
    if (!(key in slots)) throw new Error('unknown template slot ' + key);
    return slots[key];
  });
  fs.writeFileSync(path.join(outDir, 'index.html'), html);

  // The stripped logo copies, explicitly. A missing one stops the build.
  for (const file of PUBLIC_FILES) fs.copyFileSync(at('public', file), path.join(outDir, file));
  for (const [family, weights] of FONTS) {
    for (const w of weights) {
      const name = `${family}-latin-${w}-normal.woff2`;
      fs.copyFileSync(at('node_modules/@fontsource', family, 'files', name), path.join(outDir, 'fonts', name));
    }
    fs.copyFileSync(at('node_modules/@fontsource', family, 'LICENSE'), path.join(outDir, 'fonts', `${family}-LICENSE.txt`));
  }
  return outDir;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await build();
  console.log('build: wrote dist/');
}
