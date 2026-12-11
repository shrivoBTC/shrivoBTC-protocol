// Synthetic register states for tests. They are derived from whatever the current
// register holds, so they keep working after real values are filled in.
// The address is the public wrapped-SOL mint; it is never written to dist/.
const SAMPLE = {
  ca: { value: 'So11111111111111111111111111111111111111112' },
  x: { url: 'https://x.com/example_name' },
  github: { url: 'https://github.com/example/repo' },
};
const withState = (register, state, filled) => {
  const next = { ...register };
  for (const [key, sample] of Object.entries(SAMPLE)) {
    const empty = Object.fromEntries(Object.keys(sample).map(k => [k, '']));
    next[key] = { state, ...(filled ? sample : empty) };
  }
  return next;
};
export const FIXTURES = {
  absent: r => withState(r, 'absent', false),
  stated: r => withState(r, 'stated', true),
  // Values present but not confirmed: must still render inert.
  unconfirmed: r => withState(r, 'unconfirmed', true),
};
export { SAMPLE };
