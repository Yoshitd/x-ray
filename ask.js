// Talking to Claude: one photo in, one checked model out, and a plain sentence for everything that can go wrong.
import { parseModel } from './model.js';
import { mendPrompt, objectPrompt, partPrompt, plainPart, studyPrompt } from './prompt.js';
import { findFaults, weigh } from './lint.js';

/** Every way it can fail: what to tell the person, and whether trying the same thing again makes sense. */
export const FAULTS = {
  images_unavailable: { text: 'Claude cannot look at pictures from this page here. Open X-Ray in the Claude app or on claude.ai and try there.', again: false },
  no_claude: { text: 'Claude is not reachable from this page. Open X-Ray in the Claude app or on claude.ai while signed in.', again: false },
  not_granted: { text: 'Claude was not allowed to answer. Press See Inside again and choose Allow.', again: true },
  refused: { text: 'Claude does not want to describe this picture. Try another object.', again: false },
  rate_limited: { text: 'You have reached your Claude limit for now. Your photo stays here while this page is open; try again later.', again: true },
  invalid_json: { text: 'The answer came back damaged. Trying again usually helps.', again: true },
  image_rejected: { text: 'This picture could not be read. Take a new photo or choose a JPEG or PNG.', again: false },
  unusable: { text: 'The answer had too few parts to draw. Try again, or add a line that says what the object is.', again: true },
  undrawable: { text: 'Claude answered, but the drawing could not be built from it. Nothing was saved. Trying again usually helps.', again: true },
  unreadable: { text: 'This file does not open as a picture. Choose a JPEG or PNG.', again: false },
  'too-big': { text: 'This picture is too large to send, even made smaller. Choose another one.', again: false },
  'no-camera': { text: 'No camera could be opened here. Choose a picture instead.', again: false },
  'camera-blocked': { text: 'The camera is blocked for this page. Allow it in the browser, or choose a picture instead.', again: false },
  other: { text: 'Something went wrong while asking Claude. Check your connection and try again.', again: true },
};
export const faultOf = (e) => { const k = e?.code ?? e?.kind; return { code: Object.hasOwn(FAULTS, k ?? '') ? k : 'other', ...(FAULTS[Object.hasOwn(FAULTS, k ?? '') ? k : 'other']) }; };

/** What Claude can take here: {maxBytes, pictures: how many at once, web: may it search, best: the most capable model there is} or a fault code. */
export async function canSee(sample) {
  if (!sample?.json) return { fault: 'no_claude' };
  try { const l = await sample.limits?.(); if (!l?.images || l.images.maxCount < 1 || (l.images.mediaTypes && !l.images.mediaTypes.includes('image/jpeg'))) return { fault: 'images_unavailable' }; return { maxBytes: l.images.maxInputBytes ?? Infinity, pictures: l.images.maxCount, web: !!l.webSearch, best: !l.modelTiers || l.modelTiers.includes('complex') ? 'complex' : 'default' }; }
  catch { return { maxBytes: Infinity, pictures: 1, web: false, best: 'complex' }; }   // not knowing the limit is no reason to stop
}

/** True when the page itself ended the call by aborting its signal. Never shown as an error. */
export const wasCancelled = (e) => e?.code === 'cancelled' || e?.name === 'AbortError';

/** What must reach the person at once. Everything else that goes wrong in an extra step only costs that step. */
const HALTS = new Set(['cancelled', 'not_granted', 'sampling_disabled', 'session_expired', 'rate_limited', 'refused', 'images_unavailable', 'image_rejected']);
const halts = (e) => wasCancelled(e) || HALTS.has(e?.code);

/** What Claude notes about the object before anything is built, {refuse}, or null when that did not work out: then the drawing is made from the photo alone. */
export async function study(sample, jpeg, note, eyes, signal) {
  const once = async (web) => { const x = await sample.json(studyPrompt(note, web), { images: [jpeg], cache: false, signal, modelTier: eyes.best, ...(web && { webSearch: true }) }); return x && typeof x === 'object' && !Array.isArray(x) && (x.refuse || Array.isArray(x.parts)) && JSON.stringify(x).length < 60_000 ? x : null; };
  try { return await once(eyes.web); } catch (e) { if (halts(e)) throw e; console.warn('study', e); if (e?.code !== 'web_search_unavailable') return null; }
  try { return await once(false); } catch (e) { if (halts(e)) throw e; console.warn('study', e); return null; }
}

/** Resolves what parseModel gives: a model or a refusal. Rejects {code}. Aborting `signal` ends the call and stops using the person's limits. notes: from study(). tier: which model builds it. */
export async function askObject(sample, jpeg, note, signal, { notes = null, tier = 'default' } = {}) {
  if (notes?.refuse) return parseModel(notes);
  const raw = await sample.json(objectPrompt(note, undefined, notes), { images: [jpeg], cache: false, signal, modelTier: tier });
  const got = parseModel(raw && typeof raw === 'object' && !Array.isArray(raw) && notes?.sources ? { ...raw, sources: notes.sources } : raw);
  if (got.kind === 'unusable') throw { code: got.why === 'too-few-parts' ? 'unusable' : 'invalid_json' };
  return got;
}

/** The model with Claude's corrections in it, through the same door as every other answer. */
export function applyEdits(model, edits) {
  const list = (x) => (Array.isArray(x) ? x : []).filter((p) => p && typeof p === 'object'), gone = new Set((Array.isArray(edits.remove) ? edits.remove : []).map(String)), change = new Map(list(edits.change).map((p) => [String(p.id), p]));
  const parts = model.parts.filter((p) => !gone.has(p.id)).map((p) => {
    const old = plainPart(p), now = { ...change.get(p.id) }; if (!change.has(p.id)) return old;
    if (now.pieces && !Array.isArray(now.pieces)) {   // {"2": {...}}: single pieces by their number
      const all = p.pieces.map((q) => ({ ...q })); for (const [k, q] of Object.entries(now.pieces)) if (q === null) all[k] = null; else if (typeof q === 'object') all[Math.min(+k, all.length)] = { ...all[k], ...q };
      now.pieces = all.filter(Boolean);
    }
    if (now.pieces) { delete old.shape; delete old.size; delete old.more; } else if (now.shape) delete old.pieces;
    if (now.shape && !now.more) delete old.more;
    return { ...old, ...now };
  });
  const words = Object.fromEntries(['name', 'summary', 'how', 'safety', 'look'].filter((k) => edits[k]).map((k) => [k, k === 'look' ? { ...model.look, ...edits.look } : edits[k]]));
  return parseModel({ ...model, ...words, parts: [...parts, ...list(edits.add)] });
}
const touches = (edits) => ['change', 'add', 'remove'].some((k) => Array.isArray(edits?.[k]) && edits[k].length) || !!edits?.look;

/**
 * Holds the drawing against the photo and mends it, up to `rounds` times. Every better version goes to onBetter(model, {wrong}) at once.
 * A correction that makes the measurable faults worse, cannot be drawn, or scores lower at the next look is dropped.
 * draw(model): Promise<Blob|null>, the drawing as one picture. jpeg: the photo, or null when it is gone. wish: what the person says is wrong.
 * @returns {Promise<{model, changed:boolean, wrong:string[]}>}
 */
export async function improve(sample, first, { jpeg = null, notes = null, wish = '', rounds = 2, eyes, draw, drawable, numbered, panels, signal, onRound = () => {}, onBetter = () => {} }) {
  let now = { model: first, faults: findFaults(first, notes ?? {}), score: null }, before = null; const wrong = [];
  for (let round = 1; round <= rounds; round++) {
    onRound(round); const sheet = await draw(now.model), images = eyes.pictures ? [jpeg, sheet].filter(Boolean).slice(-eyes.pictures) : [];   // with room for one, the drawing
     if (signal?.aborted) throw { code: 'cancelled' };
    if (!images.length && !now.faults.length && !wish) break;
    let edits; try { edits = await sample.json(mendPrompt({ model: now.model, numbers: sheet && numbered(now.model), faults: now.faults, notes, photo: images.includes(jpeg), sheet: images.includes(sheet), wish: round === 1 ? wish : '', panels }), { ...(images.length && { images }), cache: false, signal, modelTier: eyes.best }); }
    catch (e) { if (halts(e)) throw e; console.warn('improve', e); break; }
    if (signal?.aborted) throw { code: 'cancelled' }; if (!edits || typeof edits !== 'object') break;
    now.score = Number.isFinite(edits.score) ? edits.score : null;
    if (before && now.score !== null && before.score !== null && now.score < before.score) { now = before; onBetter(now.model, { wrong }); break; }
    if (!touches(edits)) break;
    const got = applyEdits(now.model, edits); if (got.kind !== 'model' || !drawable(got.model)) break;
    const faults = findFaults(got.model, notes ?? {}, got); if (weigh(faults) > weigh(now.faults) + 2 && !(wish && round === 1)) { now.faults = [...now.faults, { weight: 1, part: '', text: `The last attempt was thrown away because it caused this: ${faults.slice(0, 4).map((f) => f.text).join(' ')}` }]; continue; }
    if (Array.isArray(edits.wrong)) wrong.push(...edits.wrong.filter((w) => typeof w === 'string').slice(0, 12)); before = now; now = { model: got.model, faults, score: null }; onBetter(now.model, { wrong });
  }
  return { model: now.model, changed: now.model !== first, wrong };
}
export const askPart = async (sample, model, part, question, onText, signal) => (await sample(partPrompt(model, part, question), { cache: false, signal, onText: ({ text }) => onText(text) })).text;
