// The Ledge file format. Every page is its own Markdown file in ~/Ledge, so Ledge, Scraps and Open Mic never write to the same file.
import { writeAtomic } from './kit.js';

export const ROOT = '~/Ledge';
/** kind -> folder. */
export const FOLDERS = { page: 'Pages', list: 'Pages', saved: 'Read Later', journal: 'Journal' };

/**
 * @typedef {Object} Page
 * @property {string} id        six characters, a-z0-9
 * @property {'page'|'list'|'saved'|'journal'} kind   'list' is a table or board whose rows are pages with parent = its id
 * @property {string} title
 * @property {string|null} parent
 * @property {number} order
 * @property {string} created   ISO
 * @property {string} updated   ISO
 * @property {string[]} tags
 * @property {string|null} url       saved pages only
 * @property {boolean} done          saved pages: read
 * @property {Column[]} columns      lists only
 * @property {'table'|'board'} view  lists only
 * @property {Object<string, string|number|boolean>} cells   rows of a list: column id to value
 * @property {string|null} trashed   ISO, or null
 * @property {string} body           Markdown
 *
 * @typedef {{id:string, name:string, type:'text'|'number'|'date'|'check'|'select'|'url', options?:string[]}} Column
 */

const DEFAULTS = { kind: 'page', title: '', parent: null, order: 0, tags: [], url: null, done: false, columns: [], view: 'table', cells: {}, trashed: null };

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join('');

/** @returns {Page} */
export function newPage(fields = {}) {
  const now = new Date().toISOString();
  return { id: newId(), created: now, updated: now, body: '', ...structuredClone(DEFAULTS), ...{ order: Date.now() }, ...fields };
}

/** Front matter holds one `key: <JSON>` line per field that differs from its default, which is also valid YAML. */
export function toFile(p) {
  const lines = ['id', 'title', 'kind', 'parent', 'order', 'created', 'updated', 'tags', 'url', 'done', 'columns', 'view', 'cells', 'trashed']
    .filter((k) => ['id', 'title', 'created', 'updated', 'order'].includes(k) || JSON.stringify(p[k]) !== JSON.stringify(DEFAULTS[k]))
    .map((k) => `${k}: ${JSON.stringify(p[k])}`);
  return `---\n${lines.join('\n')}\n---\n\n${cleanBody(p.body)}\n`;
}

/** Drops blank lines around the text. Leading spaces of the first line stay: they can mean a code block. */
export const cleanBody = (s) => s.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/^(?:[ \t]*\n)+/, '').replace(/[ \t\n]+$/, '');

/** Reads any Markdown file. One without our front matter (made by hand or by another app) becomes a page titled by its file name, with an id derived from the path. */
export function fromFile(text, path, stat) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  const f = {}, raw = {};
  if (m) for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(':'); if (i < 1) continue;
    const k = line.slice(0, i).trim(), v = line.slice(i + 1).trim();
    raw[k] = v;
    try { f[k] = JSON.parse(v); } catch { f[k] = v; }
  }
  const name = path.split('/').pop().replace(/\.md$/, '');
  const iso = (x, ms) => (typeof x === 'string' && !isNaN(Date.parse(x)) ? x : new Date(ms || Date.now()).toISOString());
  const folderKind = Object.keys(FOLDERS).find((k) => path.includes(`/${FOLDERS[k]}/`)) || 'page';
  return {
    ...structuredClone(DEFAULTS),
    id: /^[a-z0-9]{6}$/.test(f.id) ? f.id : hash(path),
    kind: f.kind in FOLDERS ? f.kind : folderKind,
    title: typeof f.title === 'string' ? f.title : raw.title ?? name, // 1.10 is a title, not a number
    parent: typeof f.parent === 'string' ? f.parent : null,
    order: Number.isFinite(f.order) ? f.order : stat?.birthtimeMs || 0,
    created: iso(f.created, stat?.birthtimeMs), updated: iso(f.updated, stat?.mtimeMs),
    tags: Array.isArray(f.tags) ? f.tags.map(String) : [],
    url: typeof f.url === 'string' ? f.url : null, done: f.done === true,
    columns: Array.isArray(f.columns) ? f.columns : [], view: f.view === 'board' ? 'board' : 'table',
    cells: f.cells && typeof f.cells === 'object' ? f.cells : {},
    trashed: typeof f.trashed === 'string' ? f.trashed : null,
    body: cleanBody(m ? text.slice(m[0].length) : text),
  };
}
function hash(s) { let h = 7n; for (const c of s) h = (h * 131n + BigInt(c.codePointAt(0))) % 2176782336n; return h.toString(36).padStart(6, '0'); }

/** The path a new page gets. It never changes afterwards, even when the title does. Never a hidden file (a leading dot), never half of an emoji. */
export function pathFor(p) {
  const clean = (p.title || '').toWellFormed().normalize('NFC').replace(/[\/\\:*?"<>|#\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^[. ]+/, '');
  const slug = [...clean].slice(0, 60).join('').trim() || 'Untitled'; // 60 letters of 4 bytes still fit in a file name
  return `${ROOT}/${FOLDERS[p.kind]}/${slug} ${p.id}.md`;
}

/** Adds one new page. The only call Scraps and Open Mic make into Ledge's folder. Resolves the path. */
export async function addPage(desk, fields) {
  const p = newPage(fields), path = pathFor(p);
  await desk.d.fs.mkdir(path.slice(0, path.lastIndexOf('/')), { recursive: true });
  await writeAtomic(desk, path, toFile(p));
  return path;
}
