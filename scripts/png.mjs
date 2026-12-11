// Minimal PNG chunk tools.
const KEEP = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND']);

export function pngChunks(buf) {
  const out = [];
  for (let p = 8; p + 12 <= buf.length;) {
    const len = buf.readUInt32BE(p);
    out.push({ type: buf.toString('latin1', p + 4, p + 8), bytes: buf.subarray(p, p + 12 + len) });
    p += 12 + len;
  }
  return out;
}

export function cleanPng(buf) {
  return Buffer.concat([buf.subarray(0, 8), ...pngChunks(buf).filter(c => KEEP.has(c.type)).map(c => c.bytes)]);
}

export function dirtyChunks(buf) {
  return pngChunks(buf).map(c => c.type).filter(t => !KEEP.has(t));
}
