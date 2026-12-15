// Narrow second pass for edits too small for the line matcher. Called at the end
// of a task, when both sides of the edit and the resolved import graph are known.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tokens } from './copies.mjs';

/** @typedef {import('./store.mjs').Index} Index
 * @typedef {{file: string, before: string | null, after: string}} Change
 * @typedef {{names: string[], accepts?: (file: string) => boolean, matches: (line: string) => boolean}} Probe
 */

// Keep line numbers. Quoted examples, block comments and literal template text
// must not look like code. Keep short separators and interpolations for formatters.
const LITERAL = /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g;
/** @param {string} source */
export function evidence(source) {
  return source.replace(LITERAL, (part) => {
    if (part.startsWith('/')) return ' ' + part.replace(/[^\n]/g, '');
    if (part.startsWith('`') && part.includes('${')) return part;
    return /^['"][-_@./, ]?['"]$/.test(part) ? part : '""' + part.replace(/[^\n]/g, '');
  });
}

/** A read budget shared across all the changes examined by a check. @param {string} root */
export function reader(root) {
  /** @type {Map<string, {raw: string[], lines: string[]} | null>} */
  const cache = new Map();
  return (/** @type {string} */ file) => {
    if (!cache.has(file)) {
      if (cache.size >= 24) return null;
      try {
        const source = readFileSync(join(root, file), 'utf8');
        cache.set(file, { raw: source.split(/\r?\n/), lines: evidence(source).split(/\r?\n/) });
      } catch {
        cache.set(file, null);
      }
    }
    return cache.get(file);
  };
}

/** @param {Index} index @param {Change} change @returns {Probe[]} */
function probes(index, { file, before, after }) {
  const entry = index.files[file];
  if (!before || !entry || before.length > 300_000 || after.length > 300_000) return [];
  const compact = (/** @type {string} */ s) => evidence(s).split(/\r?\n/).map(line => tokens(line).join(' ').replace(/ ;$/, ''));
  const old = compact(before);
  const next = compact(after);
  const kept = new Set(next);
  const was = new Set(old);
  const edits = next.filter(line => !was.has(line)).join('\n');
  if (!edits) return [];
  /** @type {Probe[]} */
  const out = [];
  // A shared spelling is weak. Require the same exporting module.
  function provider(name) {
    const origins = entry.imports.filter(path => index.files[path]?.symbols.some(s => s.exported && s.name === name));
    return origins.length === 1 ? origins[0] : null;
  }
  for (const line of old.filter(line => line && line.length <= 2000 && !kept.has(line)).slice(0, 12)) {
    // Boundary changed in a guard but the same comparison is in a ternary.
    const cmp = line.match(/\b([a-zA-Z_]\w{2,}) \. (\w{3,}) ([<>]=?) ([a-zA-Z_]\w{2,})\b(?= [)?&|;]|$)/);
    if (cmp) {
      const [term, owner, prop, op, rhs] = cmp;
      const revised = term.replace(' ' + op + ' ', ' ' + (op.length === 1 ? op + '=' : op[0]) + ' ');
      if (edits.includes(revised) && !next.some(s => s.includes(term))) {
        out.push({ names: [owner, prop, rhs], matches: s => (' ' + s + ' ').includes(' ' + term + ' ') });
      }
    }

    // An imported function now receives a different numeric argument. The
    // other call can build its first argument differently, even with new Date().
    const call = line.match(/\b([A-Za-z_]\w{3,}) \( (\w+) , (\d+) \)/);
    if (call) {
      const [term, name, arg, value] = call;
      const origin = provider(name);
      const revised = edits.match(new RegExp(`\\b${name} \\( ${arg} , (\\d+) \\)`));
      if (origin && revised && revised[1] !== value && !next.some(s => s.includes(term))) {
        const other = new RegExp(`(?:^| )${name} \\( [^,;]+ , ${value} \\)`);
        out.push({ names: [name], accepts: f => index.files[f].imports.includes(origin), matches: s => other.test(s) });
      }
    }

    // A caller normalises a field before passing it on. Other callers that
    // pass that same field straight to the shared function may still need it.
    const input = line.match(/\b([a-zA-Z_]\w{3,}) \( (\w+) \. (\w{3,}) \)/);
    if (input) {
      const [term, name, row, field] = input;
      const origin = provider(name);
      const wrapped = new RegExp(`\\b${name} \\( (?:String \\( )?${row} \\. ${field} (?:\\) )?\\. (?:replace|trim|normalize|toLowerCase|toUpperCase) \\(`);
      if (origin && wrapped.test(edits) && !next.some(s => s.includes(term))) {
        const other = new RegExp(`\\b${name} \\( \\w+ \\. ${field} \\)`);
        out.push({ names: [name, field], accepts: f => index.files[f].imports.includes(origin), matches: s => other.test(s) });
      }
    }

    // A predicate now folds both sides to the same case. Bind the property,
    // equality, collection and former trim rather than the callback's names.
    const pred = line.match(/\b(\w{3,}) \. (find|some|filter) \( .*?=> (\w+) \. (\w{3,}) === (\w+) \. trim \( \)/);
    if (pred) {
      const [term, list, method, , field] = pred;
      for (const fold of ['toLowerCase', 'toUpperCase']) {
        const op = ' . ' + fold + ' ( )';
        if (!edits.includes(term.replace(' === ', op + ' === ') + op)) continue;
        const oldTest = new RegExp(`\\b${list} \\. ${method} \\( .*?=> \\w+ \\. ${field} === \\w+ \\. trim \\( \\) \\)`);
        out.push({ names: [list, field], matches: s => oldTest.test(s) });
      }
    }

    // A Map key has gained a transformation between trim and set. Require
    // the same store and input, with a matching read using the old key.
    const key = line.match(/^const (\w+) = (\w{3,}) \. trim \( \)$/);
    if (key) {
      const [, binding, input] = key;
      const writer = old.find(s => s.includes(' . set ( ' + binding + ' ,'));
      const store = writer?.match(/^(\w{3,}) \. set /)?.[1];
      const alias = edits.match(new RegExp(`const (\\w+) = ${input} \\. trim \\( \\)`))?.[1];
      if (store && writer && kept.has(writer) && alias && edits.split('\n').some(s =>
        s.startsWith('const ' + binding + ' = ') && s.includes(' ' + alias + ' . replace ( '))) {
        const read = ` ${store} . get ( ${input} . trim ( ) )`;
        out.push({ names: [store, input], matches: s => (' ' + s).includes(read) });
      }
    }

    // A named numeric policy survives as arithmetic in a different module.
    const c = line.match(/^(?:export )?const (\w+) = (\d+(?: \* \d+)*)$/);
    if (!c) continue;
    const [, name, value] = c;
    const revised = edits.match(new RegExp(`(?:^|\\n)(?:export )?const ${name} = (\\d+(?: \\* \\d+)*)(?:\\n|$)`));
    if (!revised || revised[1] === value) continue;
    for (const use of old) {
      if (!kept.has(use)) continue;
      const limit = use.match(/\b(\w{3,}) \. (\w{3,}) [<>]=? (\w+)\b/);
      if (limit?.[3] === name && value.includes(' * ')) {
        const term = limit[0].slice(0, -name.length) + value;
        out.push({ names: [limit[1], limit[2]], matches: s => [' ;', ' )'].some(end => (' ' + s + ' ;').includes(' ' + term + end)) });
      }
      // A slice size and a ceiling divisor are related only when a third
      // module imports both halves of the pagination calculation.
      if (/^\d{2,}$/.test(value) && use.includes(' . slice ( ') && use.includes(' + ' + name + ' )')
        && old.some(s => s.endsWith(' * ' + name))) {
        const siblings = new Set(Object.values(index.files).filter(e => !e.test && e.imports.includes(file)).flatMap(e => e.imports));
        const count = new RegExp(`Math \\. ceil \\( (?:[\\w.]*[Tt]otal|[\\w.]*[Cc]ount|\\w+ \\. length) / ${value} \\)`);
        out.push({ names: ['ceil'], accepts: f => siblings.has(f), matches: s => count.test(s) });
      }
    }
  }
  return out;
}

/** @param {Index} index @param {string} root @param {Change[]} changes */
export function relatedCopies(index, root, changes) {
  const read = reader(root);
  const changed = new Set(changes.map(c => c.file));
  /** @type {{file: string, line: number, text: string}[]} */
  const found = [];
  for (const change of changes) {
    const rules = probes(index, change);
    if (!rules.length) continue;
    for (const [file, entry] of Object.entries(index.files)) {
      if (entry.test || changed.has(file) || entry.imports.includes(change.file)
        || index.files[change.file].imports.includes(file)) continue;
      const candidates = rules.filter(rule => rule.names.every(n => entry.names.includes(n)) && (!rule.accepts || rule.accepts(file)));
      if (!candidates.length) continue;
      const source = read(file);
      if (!source) continue;
      const at = source.lines.findIndex(line => {
        if (!line.trim() || line.length > 2000) return false;
        const s = tokens(line).join(' ');
        return candidates.some(p => p.matches(s));
      });
      if (at >= 0 && !found.some(hit => hit.file === file && hit.line === at + 1)) found.push({ file, line: at + 1, text: source.raw[at].trim().slice(0, 160) });
      if (found.length === 2) return found;
    }
  }
  return found;
}
