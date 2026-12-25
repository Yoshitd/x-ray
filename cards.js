// Small status cards that one app leaves for Overhang (the HUD) to show. Each app owns one file, so nothing is written twice.
import { SUPPORT, writeAtomic } from './kit.js';

const DIR = `${SUPPORT}/cards`;
export const TONES = ['quiet', 'good', 'needs-you', 'problem'];

/**
 * @typedef {{app:string, title:string, lines:string[], tone:'quiet'|'good'|'needs-you'|'problem', at:string}} Card
 * app: a-z only. lines: at most 6, plain text. at: ISO time it was true. A card is information only: it can never start anything.
 */

/** Writes or replaces this app's card. */
export async function putCard(desk, app, { title, lines = [], tone = 'quiet' }) {
  await desk.d.fs.mkdir(DIR, { recursive: true });
  await writeAtomic(desk, `${DIR}/${app}.json`, JSON.stringify({ app, title, lines: lines.slice(0, 6), tone, at: new Date().toISOString() }));
}
export const dropCard = (desk, app) => desk.d.fs.rm(`${DIR}/${app}.json`, { force: true }).catch(() => {});

/** Every readable card, newest first. Unreadable files are skipped. @returns {Promise<Card[]>} */
export async function readCards(desk) {
  const names = await desk.d.fs.readdir(DIR).catch(() => []);
  const cards = await Promise.all(names.filter((n) => n.isFile && n.name.endsWith('.json')).map(async (n) => {
    try { return parseCard(JSON.parse(await desk.d.fs.readFile(`${DIR}/${n.name}`, 'utf8'))); } catch { return null; }
  }));
  return cards.filter(Boolean).sort((a, b) => b.at.localeCompare(a.at));
}
export function parseCard(x) {
  if (!x || !/^[a-z]+$/.test(x.app) || typeof x.title !== 'string' || typeof x.at !== 'string' || isNaN(Date.parse(x.at))) return null;
  return { app: x.app, title: x.title.slice(0, 120), lines: (Array.isArray(x.lines) ? x.lines : []).slice(0, 6).map((l) => String(l).slice(0, 200)), tone: TONES.includes(x.tone) ? x.tone : 'quiet', at: x.at };
}
