// Mutation harness. Each mutant is made from the record as it is right now
// (read at runtime), never by matching source text, so it works in any state.
// A mutant is "killed" when the rendered output visibly follows the change.
import { loadRegister } from './build.mjs';
import { SAMPLE } from './fixtures.mjs';
import * as V from '../src/views.js';

const register = await loadRegister();
const render = r => ({ ca: V.caSlot(r.ca), own: V.ownRow(r.ca, null), social: V.socialIcons(r), foot: V.footSocial(r) });

// What a viewer can interact with, per record.
function live(key, out) {
  if (key === 'ca') return out.ca.includes('data-ca=');
  return new RegExp(`<a [^>]*data-social="${key}"[^>]*href=`).test(out.social);
}
const isLive = (key, record) => (key === 'ca' ? V.caStated(record) : V.linkStated(record));

const mutants = [];
for (const key of ['ca', 'x', 'github']) {
  const current = register[key];
  const field = key === 'ca' ? 'value' : 'url';
  const filled = current[field] || SAMPLE[key][field];
  const flipped = isLive(key, current)
    ? { ...current, state: 'absent' }
    : { ...current, state: 'stated', [field]: filled };
  mutants.push({ name: `${key}: flip ${current.state} -> ${flipped.state}`, key, record: flipped, expect: !isLive(key, current) });
  mutants.push({ name: `${key}: unconfirmed with a value`, key, record: { state: 'unconfirmed', [field]: filled }, expect: false });
  mutants.push({ name: `${key}: stated but empty`, key, record: { state: 'stated', [field]: '' }, expect: false });
  mutants.push({ name: `${key}: stated but malformed`, key, record: { state: 'stated', [field]: key === 'ca' ? 'not-an-address' : 'javascript:alert(1)' }, expect: false });
}

let killed = 0;
for (const m of mutants) {
  const out = render({ ...register, [m.key]: m.record });
  let ok = live(m.key, out) === m.expect;
  if (m.key === 'ca') ok = ok && out.own.includes('data-own="absent"') === !m.expect;
  // Changing one record must not disturb the others.
  const base = render(register);
  if (m.key === 'ca') ok = ok && out.social === base.social;
  else ok = ok && out.ca === base.ca && out.own === base.own;
  if (ok) killed++;
  console.log((ok ? 'KILLED    ' : 'SURVIVED  ') + m.name);
}
console.log(`\nmutants: ${killed}/${mutants.length} killed`);
process.exit(killed === mutants.length ? 0 : 1);
