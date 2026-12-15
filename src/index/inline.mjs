// An inline implementation can have no name of its own. Look for an operation
// introduced in one function, then corroborate it inside a shared export.
// The agent should compare the two policies, never assume they are equivalent.
import { extract } from './extract.mjs';
import { evidence, reader } from './related.mjs';

/** @typedef {import('./store.mjs').Index} Index
 * @typedef {import('./extract.mjs').Sym} Sym
 * @typedef {{label: string, name: RegExp, accepts: (body: string) => boolean}} Signal
 */

/** Both passes see a single declaration, bounded even in generated code.
 * @param {string[]} lines @param {Sym[]} symbols @param {number} at */
function bodyOf(lines, symbols, at) {
  const start = symbols[at].line - 1;
  const end = Math.min(start + 48, (symbols[at + 1]?.line ?? Infinity) - 1);
  return lines.slice(start, end).join('\n').slice(0, 4096);
}

/** @param {string} code @returns {Signal[]} */
function signals(code) {
  /** @type {Signal[]} */
  const out = [];
  const separator = code.match(/\.toLowerCase\(\)\s*\.replace\(\s*\/[^/\n]{1,80}\/[giu]*g[iu]*\s*,\s*['"]([-_])['"]\s*\)/);
  if (separator) {
    out.push({ label: 'slug', name: /slug|kebab|urlId/i, accepts: body =>
      /\.toLowerCase\(\)/.test(body) && [...body.matchAll(/\.replace\([^,\n]+,\s*['"]([-_])['"]\)/g)].some(m => m[1] === separator[1]) });
  }

  const currency = code.match(/\b(\w+)\s*\/\s*(10+)\s*\)\.toFixed\(\d+\)[^;\n]{0,80}\}\s*(\p{Sc})/u);
  if (currency) {
    const [, units, factor, sign] = currency;
    const scale = new RegExp(`[/%]\\s*${factor}\\b`);
    out.push({ label: 'currency', name: /money|price|currency|amount|cash/i, accepts: body =>
      body.includes(sign) && scale.test(body) && new RegExp(`\\b${units}\\b`).test(body) && /\.(?:padStart|toFixed)\(/.test(body) });
  }

  const time = code.match(/Math\.floor\(\s*([\w.]+)\s*\/\s*(\d{2,})\s*\)/);
  if (time && code.includes('${') && code.replace(/\s+/g, '').includes(time[1] + '%' + time[2])) {
    const divisor = time[2];
    out.push({ label: 'duration', name: /duration|elapsed|interval|runtime/i, accepts: body =>
      body.includes('${') && body.includes('Math.floor(') && new RegExp(`%\\s*${divisor}\\b`).test(body) });
  }

  // The three fields rendered must be the same ones that came out of
  // splitting the date. A separate three-part identifier is not evidence.
  const parts = code.match(/\[\s*(\w+)\s*,\s*(\w+)\s*,\s*(\w+)\s*\]\s*=\s*[\w.]+\.slice\(\s*0,\s*10\s*\)\.split\(\s*['"]-['"]\)/);
  const stamp = code.match(/\$\{(\w+)\}([./-])\$\{(\w+)\}\2\$\{(\w+)\}/);
  if (parts && stamp && [stamp[1], stamp[3], stamp[4]].sort().join() === parts.slice(1).sort().join()) {
    out.push({ label: 'date', name: /(?:format|print|display|render).*date|date.*(?:format|label)/i,
      accepts: body => /\bDate\b/.test(body) && /\.(?:formatToParts|toLocaleDateString|getFullYear)\(/.test(body) });
  }

  // Check the *validator*, not a nearby address normaliser.
  if (/\/\^[^/\n]{1,100}@[^/\n]{1,100}\$\/[iu]*\.test\(\s*[\w.]+\s*\)/.test(code) && /\b(?:throw|return false)\b/.test(code)) {
    out.push({ label: 'email', name: /(?:is|valid|check|assert).*e?mail/i, accepts: body =>
      /\.test\(/.test(body) && body.includes('@') && /\breturn\b/.test(body) });
  }

  // A retry has a bounded counter and returns on success. A batch that
  // catches errors for each item should keep processing the other items.
  if (/\bfor\s*\(\s*let\s+(\w+)\s*=\s*\d+\s*;\s*\1\s*<=?\s*\d+\s*;\s*\1\+\+\s*\)\s*\{\s*try\s*\{\s*return\s+await\b/.test(code)
    && /\bcatch\s*[(\{]/.test(code) && /\bthrow\s+\w+/.test(code)) {
    out.push({ label: 'retry', name: /retry|backoff/i, accepts: body =>
      /\b(?:for|while)\s*\(/.test(body) && /\bcatch\s*[(\{]/.test(body) && /\breturn\s+await\b/.test(body) });
  }
  return out;
}

/** @param {Index} index @param {string} root
 * @param {{file:string, before:string|null, after:string}[]} changes
 * @param {Set<string>} [told] */
export function inlineTwins(index, root, changes, told) {
  const read = reader(root);
  const mine = new Set(changes.map(c => c.file));
  /** @type {Set<string> | undefined} */
  let used;
  /** @type {{check:string, file:string, names:string[], inline:boolean, twin:string}[]} */
  const found = [];
  for (const { file, before, after } of changes) {
    if (!index.files[file] || after.length > 300_000) continue;
    const old = evidence(before ?? '');
    const next = evidence(after);
    const oldLines = old.split(/\r?\n/);
    const previous = extract(old).symbols;
    const byName = new Map(previous.map((s, i) => [s.name, i]));
    const lines = next.split(/\r?\n/);
    const symbols = extract(next).symbols;
    for (const [at, fn] of symbols.entries()) {
      if (fn.kind !== 'function') continue;
      const body = bodyOf(lines, symbols, at);
      const fresh = signals(body);
      if (!fresh.length) continue;
      const prior = byName.get(fn.name);
      const had = prior === undefined ? [] : signals(bodyOf(oldLines, previous, prior));
      for (const signal of fresh) {
        if (had.some(s => s.label === signal.label)) continue;
        used ??= new Set(Object.values(index.files).filter(f => !f.test).flatMap(f => f.imports));
        const hits = [];
        let candidates = 0;
        for (const other of used) {
          if (candidates > 24) break;
          const entry = index.files[other];
          if (!entry || mine.has(other) || entry.test || index.files[file].imports.includes(other)) continue;
          for (const [i, symbol] of entry.symbols.entries()) {
            if (!symbol.exported || symbol.kind !== 'function' || !signal.name.test(symbol.name)) continue;
            if (next.includes(symbol.name) || told?.has(`twin:${file}#${symbol.name}`)) continue;
            if (++candidates > 24) break;
            const source = read(other);
            // Do not announce a unique match if another candidate could not be inspected.
            if (!source) return found;
            if (signal.accepts(bodyOf(source.lines, entry.symbols, i))) {
              hits.push(`\`${symbol.name}\` in ${other}:${symbol.line}`);
            }
          }
        }
        // Conflicting helpers need human context. Don't pick one arbitrarily.
        if (candidates <= 24 && hits.length === 1) found.push({ check: 'twin', file, names: [fn.name], inline: true, twin: hits[0] });
        if (found.length === 2) return found;
      }
    }
  }
  return found;
}
