// Which files of a project are worth indexing.
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';

export const SOURCE = /\.(?:m?js|cjs|jsx|ts|mts|cts|tsx)$/;
const NOT_SOURCE = /\.d\.[cm]?ts$|\.min\.[cm]?js$|\.bundle\.js$/;
const TEST = /(?:^|\/)(?:tests?|__tests__|__mocks__|spec|specs|e2e|fixtures)\/|\.(?:test|spec)\.[^./]+$/;
// Folders that hold what was installed or built, not what was written.
const SKIP = new Set(['node_modules', 'bower_components', 'vendor', 'dist', 'build', 'out', 'coverage', 'target', 'tmp', 'temp']);

/** @param {string} rel  a path with forward slashes */
export const isTest = (rel) => TEST.test(rel);

/** @param {string} name */
const key = (name) => process.platform === 'win32' ? name.toLowerCase() : name;

/** Root-relative paths, or bare names at any depth. No wildcards or shell expansion.
 * @param {string} root */
function exclusions(root) {
  const file = join(root, '.ockhamignore');
  const ignored = new Set();
  try {
    const stat = lstatSync(file);
    if (stat.isFile() && stat.size <= 64 * 1024) {
      for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
        const path = raw.trim().replace(/\\/g, '/').replace(/\/+$/, '');
        if (path && !path.startsWith('#')) ignored.add(key(path.replace(/^\.\//, '/')));
      }
    }
  } catch {
    // No readable exclusions.
  }
  return (/** @type {string} */ name, /** @type {string} */ rel, /** @type {boolean} */ dir) =>
    ignored.has(key(name)) || ignored.has(key(rel)) || ignored.has('/' + key(rel)) ||
    (dir ? name.startsWith('.') || SKIP.has(key(name)) || /^(?:backups|_bak-\d{8}(?:[-_].*)?)$/i.test(name)
      : !SOURCE.test(name) || NOT_SOURCE.test(name));
}

/** The same boundaries for direct writes as for the directory walk, including new files.
 * @param {string} root @param {string} target */
export function sourcePath(root, target) {
  if (!target || target.includes('\0')) return null;
  const file = relative(root, resolve(root, target));
  if (!file || isAbsolute(file)) return null;
  const parts = file.replace(/\\/g, '/').split('/');
  if (parts.includes('..')) return null;
  const skip = exclusions(root);
  let rel = '';
  for (const [i, name] of parts.entries()) {
    const dir = i < parts.length - 1;
    rel = rel ? rel + '/' + name : name;
    if (skip(name, rel, dir)) return null;
    const path = join(root, rel);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (stat && (dir ? !stat.isDirectory() : !stat.isFile())) return null;
    if (dir && existsSync(join(path, '.git'))) return null;
  }
  return rel;
}

/**
 * The source files under `root`, as paths from it with forward slashes, in a fixed order.
 * Folders whose name starts with a dot are left out, and so are links: a link can lead
 * back to where the walk came from.
 * @param {string} root
 * @param {{ maxFiles?: number }} [limits]
 * @returns {{ files: string[], truncated: boolean }}
 */
export function sourceFiles(root, { maxFiles = 20_000 } = {}) {
  /** @type {string[]} */
  const files = [];
  const pending = [''];
  const skip = exclusions(root);
  while (pending.length) {
    const dir = /** @type {string} */ (pending.pop());
    let entries;
    try {
      entries = readdirSync(join(root, dir), { withFileTypes: true });
    } catch {
      continue;                                               // a folder that cannot be read is not ours to index
    }
    if (dir && entries.some((entry) => key(entry.name) === '.git')) continue;
    for (const entry of entries) {
      const rel = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink() || skip(entry.name, rel, entry.isDirectory())) continue;
      if (entry.isDirectory()) pending.push(rel);
      else if (entry.isFile()) {
        if (files.length >= maxFiles) return { files: files.sort(), truncated: true };
        files.push(rel);
      }
    }
  }
  return { files: files.sort(), truncated: false };
}
