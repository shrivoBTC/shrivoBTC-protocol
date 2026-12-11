// Visible-copy extraction and two-word sequence sets.
export function visibleText(html, { keepScripts = false } = {}) {
  let s = html.replace(/<style[\s\S]*?<\/style>/gi, '\n').replace(/<svg[\s\S]*?<\/svg>/gi, '\n');
  if (!keepScripts) s = s.replace(/<script[\s\S]*?<\/script>/gi, '\n');
  const attrs = [...s.matchAll(/\s(?:aria-label|title|alt|placeholder|content)="([^"]*)"/g)].map(m => m[1])
    .filter(v => /\s/.test(v) && !/width=device/.test(v));
  const body = s.replace(/<[^<>]*>/g, '\n').replace(/&times;/g, ' ').replace(/&middot;/g, '·').replace(/&copy;/g, ' ');
  return [...body.split('\n'), ...attrs].map(t => t.trim()).filter(Boolean);
}

export function bigrams(segments) {
  const set = new Set();
  for (const segment of segments) {
    for (const part of segment.toLowerCase().split(/[.!?;:,|·()[\]{}<>="`\/\\]+/)) {
      const words = part.match(/[a-z0-9]+(?:'[a-z]+)?/g) || [];
      for (let i = 1; i < words.length; i++) set.add(words[i - 1] + ' ' + words[i]);
    }
  }
  return set;
}
