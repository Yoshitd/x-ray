// The person's own objects. One list, kept in the page and, where there is a database, written through to it. Text of the model only, never a photo.
import { parseModel, text } from './model.js';

/** Private to each person. A document path has an even number of steps, so the objects sit in a list under `objects`. */
const HOME = (user) => `data/users/${user}/objects/items`;

/** @typedef {{id:string, origin:'mine', from:'photo'|'builtin', name:string, at:string, model:import('./model.js').Model}} Item */

/** A stored document to an item, or null if it is not one. */
export function readItem(id, d) {
  const got = parseModel(d?.model, { saved: true }); if (got.kind !== 'model') return null;
  return { id, origin: 'mine', from: d.from === 'builtin' ? 'builtin' : 'photo', name: text(d.name, 60) || got.model.name, at: isNaN(Date.parse(d.at)) ? new Date(0).toISOString() : new Date(d.at).toISOString(), model: got.model };
}
const newest = (a, b) => b.at.localeCompare(a.at) || (a.id < b.id ? -1 : 1);

/**
 * Two layers: `kept` is what the database last said, `mine` what this page changed and the database has not confirmed. The list shown is mine over kept,
 * so news from another device never undoes a change that is still on its way or could not be written.
 * retry: milliseconds until a failed change is tried again by itself, 0 for never.
 */
export function createLibrary(onChange = () => {}, { retry = 15000 } = {}) {
  /** mine: id -> {item (null: deleted), failed}. A newer change of the same object replaces the older one. */
  const kept = new Map(), mine = new Map(), busy = new Map(); let list = null, loaded = false, stop = null, timer = null;
  const tell = () => onChange(api), current = (id) => (mine.has(id) ? mine.get(id).item : kept.get(id)) ?? undefined;
  const plain = ({ name, at, from, model }) => JSON.parse(JSON.stringify({ v: 1, name, at, from, model }));   // databases refuse undefined
  const take = (snap) => { kept.clear(); for (const d of snap.docs) { const it = readItem(d.id, d.data()); if (it) kept.set(d.id, it); } loaded = true; tell(); };
  const again = () => { clearTimeout(timer); if (retry && list && (!loaded || [...mine.values()].some((c) => c.failed))) { timer = setTimeout(api.retry, retry); timer.unref?.(); } };

  /** Writes one object until its newest change is through or fails. One writer per object, so an older save never lands on a newer one. */
  function write(id) {
    if (!list) return Promise.resolve(true);
    if (!busy.has(id)) busy.set(id, (async () => {
      for (let change; (change = mine.get(id)) && !change.failed;) {
        try { if (change.item) await list.doc(id).set(plain(change.item)); else await list.doc(id).delete(); if (change.item) kept.set(id, change.item); else kept.delete(id); if (mine.get(id) === change) mine.delete(id); }
        catch (e) { console.warn('library', e); if (mine.get(id) === change) { change.failed = true; if (!change.item) mine.delete(id); } }   // a delete that did not happen is not shown as one
      }
    })().finally(() => { busy.delete(id); tell(); again(); }));
    return busy.get(id);
  }
  async function change(id, item) {
    const c = { item, failed: false }; mine.set(id, c); tell(); await write(id); const ok = !c.failed;
    if (ok && list) for (const [k, o] of mine) if (o.failed) { o.failed = false; write(k); }   // the way is open again
    return ok;
  }
  const api = {
    /** 'session': gone when the page closes. 'kept': saved. 'unloaded': older objects could not be read. 'failing': a change is not saved yet. */
    get state() { return !list ? 'session' : [...mine.values()].some((c) => c.failed) ? 'failing' : loaded ? 'kept' : 'unloaded'; },
    all: () => [...new Set([...kept.keys(), ...mine.keys()])].map(current).filter(Boolean).sort(newest),
    get: current,
    /** Joins the database once it is there. What was made before or meanwhile is written to it. */
    async connect(db, user) {
      if (!db || !user) return; const id = await user.id(); if (!id) return;
      const l = db.collection(HOME(id)); let first = null; try { first = await l.get(); } catch (e) { console.warn('library', e); }
      list = l; if (first) take(first); else tell(); stop = l.onSnapshot?.(take, (e) => console.warn('library', e));
      await Promise.all([...mine.keys()].map(write)); again();
    },
    /** Tries again what failed. */
    async retry() { if (!list) return; if (!loaded) { try { take(await list.get()); } catch { /* next time */ } } await Promise.all([...mine].filter(([, c]) => c.failed).map(([k, c]) => { c.failed = false; return write(k); })); tell(); again(); },
    /** Resolves false when it is not in the database; it still stays in the list for this visit. */
    put: (item) => change(item.id, item),
    add(model, name = model.name, from = 'photo') { const it = { id: `o${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`, origin: 'mine', from, name, at: new Date().toISOString(), model }; return { item: it, saved: api.put(it) }; },
    async rename(id, name) { const it = current(id), n = text(name, 60); if (!it || !n) return false; return api.put({ ...it, name: n }); },
    /** Resolves false when the object is still there. */
    async remove(id) { if (!current(id)) return false; if (list && !kept.has(id) && !busy.has(id)) { mine.delete(id); tell(); return true; } if (!list) { mine.delete(id); tell(); return true; } return change(id, null); },
    close() { stop?.(); clearTimeout(timer); },
  };
  return api;
}
