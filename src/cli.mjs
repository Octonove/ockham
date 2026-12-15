import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

import { hintsFor } from './index/lookup.mjs';
import { checksOn } from './checks.mjs';
import { rulesFor, testsOn } from './session.mjs';
import { describe } from './index/say.mjs';
import { indexPath, refresh } from './index/store.mjs';
import { indexContext, indexOn, listFormat, projectRoot } from './project.mjs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

const HELP = `ockham ${pkg.version}
The smallest change that works, checked.

Usage:
  ockham index [folder]     index a project and show what a session is told about it
  ockham find <words>       what the project in this folder already has for a request
  ockham doctor             show the settings this process sees, without indexing
  ockham --version
  ockham help`;

/**
 * @param {string[]} argv
 * @param {(line: string) => void} [out]
 * @param {Record<string, string | undefined>} [env]
 * @returns {Promise<number>} the exit code
 */
export async function main(argv, out = console.log, env = process.env) {
  const [cmd, ...rest] = argv;
  if (cmd === '--version' || cmd === '-v') {
    out(pkg.version);
    return 0;
  }
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    out(HELP);
    return 0;
  }
  if (cmd === 'doctor') {
    out('Ockham ' + pkg.version + ' · current environment only. Check hook trust and activation in your client.');
    out('Rules: ' + (rulesFor(env, 'full') ? 'on' : 'off'));
    out('Index: ' + (indexOn(env) ? 'on (list: ' + listFormat(env) + ')' : 'off'));
    out('Test guidance: ' + (testsOn(env) ? 'on' : 'off'));
    out('End checks: ' + (checksOn(env).join(', ') || 'off'));
    return 0;
  }
  const root = resolve(cmd === 'index' ? rest[0] ?? '.' : '.');
  if (cmd === 'index' || cmd === 'find') {
    try {
      if (!projectRoot({ cwd: root }, env) || !statSync(root).isDirectory()) throw new Error();
    } catch {
      out('Choose a project directory other than your home or a drive root.');
      return 1;
    }
  }
  if (cmd === 'index') {
    const started = Date.now();
    // Asked for by hand, it is worth waiting for: no time budget to speak of.
    const { index, changed } = refresh(root, { env, budgetMs: 60_000 });
    const files = Object.values(index.files);
    const symbols = files.flatMap((entry) => entry.symbols);
    out(`${root}: ${files.length} source files, ${symbols.length} symbols, ${symbols.filter((symbol) => symbol.exported).length} of them exported.`);
    out(`${changed} file(s) read in ${Date.now() - started} ms. The index is kept in ${indexPath(root, env)}`);
    if (!index.complete) out('Partial index. The file or time limit was reached.');
    const told = indexContext(index, env);
    out(told ? '\n' + told : '\nNo index context to show with these settings.');
    return 0;
  }
  if (cmd === 'find') {
    if (!rest.length) {
      out('Usage: ockham find <words>');
      return 1;
    }
    const { index } = refresh(root, { env, budgetMs: 60_000 });
    const hints = hintsFor(index, rest.join(' '), { limit: 10, loose: true, floor: 2, share: 0.2 });
    for (const found of hints) out(describe(found, { line: true }));
    if (!hints.length) out('Nothing in this project is named after those words.');
    return 0;
  }
  out(`Unknown command: ${cmd}\n\n${HELP}`);
  return 1;
}
