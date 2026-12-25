// X-Ray: the page round the drawing. Shelf on the left, drawing in the middle, words under it.
import { el, toast, setTheme, savedTheme, THEMES, when } from './kit.js';
import { icon, drawIcon } from './icons.js';
import { createShow, createThumbs, inks } from './show.js';
import { createNew } from './new.js';
import { createLibrary } from './library.js';
import { BUILT_IN } from './builtin/index.js';
import { order, SURE_WORDS } from './model.js';
import { askPart, canSee, faultOf, improve, wasCancelled } from './ask.js';
import { snapshot, numbered, PANELS } from './snap.js';
import { pictureIn } from './photo.js';
import { drawable } from './shapes.js';

const use = async (name) => { try { return (await window.claude?.use(name)) ?? null; } catch { return null; } };
setTheme(savedTheme());
const app = document.getElementById('app'), $ = {}; let current = null, part = null, sample = null;
const sampling = use('sample').then((x) => { sample = x; if (current) { caption(); tools(); } return x; });
const library = createLibrary(() => { shelf(); });
const thumbs = createThumbs(() => shelf());

// ---- frame ----
const NO_DRAWING = { 'no-3d': '3D drawing does not work in this browser. The parts are listed below in the order they come off.', broken: 'This object cannot be drawn. Its parts are listed below in the order they come off.' };
const button = (label, name, onclick, props = {}) => el('button.k-icon', { type: 'button', 'aria-label': label, title: label, onclick, ...props }, icon(name));
$.shelfButton = button('Objects', 'shelf', () => { const open = app.dataset.shelf !== 'open'; app.dataset.shelf = open ? 'open' : 'closed'; $.shelfButton.setAttribute('aria-expanded', String(open)); if (open) $.shelf.querySelector('[aria-current],button')?.focus(); }, { 'aria-expanded': 'false' });
$.install = el('button.ct-btn.ct-btn--outline.k-sm.x-install', { type: 'button', hidden: true }, 'Install');
$.shoot = el('button.ct-btn.k-sm.x-shoot', { type: 'button', onclick: () => fresh.open() }, icon('camera'), 'Photograph');
$.mark = el('canvas.x-mark', { width: 64, height: 64, 'aria-hidden': 'true' });
const bar = el('header.x-bar.k-drag', {}, $.shelfButton, $.mark, el('span.x-brand', {}, 'X-Ray'), el('span.x-gap'), $.install, button('Settings', 'gear', () => $.settings.showModal()), $.shoot);
$.shelf = el('nav.x-shelf', { 'aria-label': 'Objects' });
const show = createShow({ onPick: (p) => { part = p; caption(); steps(); }, onDrawable: (why) => { app.dataset.flat = why ? 'yes' : 'no'; if (why && $.flat) $.flat.textContent = NO_DRAWING[why]; } });
$.title = el('h1.ct-title.x-title'); $.origin = el('p.x-origin'); $.tools = el('div.x-tools'); $.work = el('div.x-work', { hidden: true, role: 'status' }); $.caption = el('div.x-caption', { 'aria-live': 'polite' });
$.warning = el('div.x-warning', { hidden: true, role: 'alertdialog', 'aria-label': 'Before you open one' });
$.flat = el('p.x-flatnote', { role: 'status' }, NO_DRAWING['no-3d']);
$.sheet = el('section.x-sheet', { 'aria-label': 'About this object' });
const first = el('section.x-show', { 'aria-label': 'Drawing' }, el('div.x-top', {}, el('div', {}, $.title, $.origin, $.work), $.tools), el('div.x-stagebox', {}, show.node, $.warning, $.flat), $.caption, show.controls);
$.main = el('main.x-main', {}, first, $.sheet);
app.append(bar, el('div.x-body', {}, $.shelf, el('div.x-shade', { onclick: () => closeShelf() }), $.main));

// ---- shelf ----
function closeShelf() { app.dataset.shelf = 'closed'; $.shelfButton.setAttribute('aria-expanded', 'false'); }
function shelf() {
  const row = (item) => { const pic = thumbs.get(item), here = current?.id === item.id; return el('li', {}, el('button.x-item', { type: 'button', 'aria-current': here ? 'true' : null, 'data-id': item.id, onclick: () => { open(item); closeShelf(); } }, el('span.x-thumb', {}, pic ? el('img', { src: pic, alt: '' }) : null), el('span', {}, el('b', { lang: item.model.lang }, item.name), el('small', {}, item.origin === 'builtin' ? 'Built in' : when(item.at))))); };
  const mine = library.all(), focus = $.shelf.contains(document.activeElement) ? document.activeElement.dataset.id : null, top = $.shelf.scrollTop;
  const state = { session: 'Kept only until you close this page.', kept: '', unloaded: 'Your saved objects could not be loaded. Trying again.', failing: 'A change is not saved yet. X-Ray tries again while this page is open.' }[library.state];
  $.shelf.replaceChildren(el('h2', {}, 'My Objects'), mine.length ? el('ul', {}, mine.map(row)) : el('p.x-none', {}, 'Nothing yet. Photograph something you have always wanted to open.'), ...(state && (mine.length || library.state !== 'session') ? [el('p.x-none', { role: 'status' }, state)] : []), el('h2', {}, 'Built In'), el('ul', {}, BUILT_IN.map(row)));
  $.shelf.scrollTop = top; if (focus) $.shelf.querySelector(`[data-id="${CSS.escape(focus)}"]`)?.focus();
}

// ---- one object ----
function open(item) {
  current = item; part = null; const m = item.model; $.title.textContent = item.name; $.title.lang = m.lang; $.main.scrollTop = 0;
  $.origin.textContent = item.origin === 'builtin' ? 'Built in. Drawn by hand, simplified.' : item.from === 'builtin' ? 'Your copy of a built-in object. Drawn by hand, simplified.' : `Drawn by Claude from a photo, ${when(item.at)}. It is ${Math.round(m.sure * 100)}% sure what this is. The inside is what such objects usually have.`;
  if (m.safety.length) warn(m); else { $.warning.hidden = true; show.node.inert = show.controls.inert = false; }
  show.open(m, { play: !m.safety.length }); tools(); caption(); sheet(); shelf(); working();
}
/** What can hurt comes before the drawing. */
function warn(m) {
  const go = el('button.ct-btn.ct-btn--outline', { type: 'button', onclick: () => { $.warning.hidden = true; show.node.inert = show.controls.inert = false; show.toggle(); show.node.focus({ preventScroll: true }); } }, 'Show the Drawing');
  $.warning.replaceChildren(el('div.x-warnbox', {}, el('h2.ct-subheading', {}, icon('warn'), 'Before You Open One'), ...m.safety.map((t) => el('p', { lang: m.lang }, t)), go)); $.warning.hidden = false; show.node.inert = show.controls.inert = true; go.focus({ preventScroll: true });
}
function tools() {
  const mine = current.origin === 'mine', list = [];
  if (show.drawable && navigator.clipboard?.write && window.ClipboardItem) list.push(button('Copy Picture', 'copy', copyPicture));
  if (mine && sample) list.push(el('button.k-link', { type: 'button', onclick: () => correct(current) }, 'Something Wrong?'));
  if (mine) list.push(button('Rename', 'pen', rename), button('Delete', 'trash', drop));
  list.push(el('button.k-link', { type: 'button', onclick: duplicate }, 'Duplicate')); $.tools.replaceChildren(...list);
}
async function copyPicture() { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': show.picture() })]); toast('Picture copied.'); } catch { toast('This browser does not let the page copy pictures.'); $.tools.querySelector('[aria-label="Copy Picture"]')?.remove(); } }
function keep(work, item, done) { work.then((ok) => { if (ok && done) toast(done); else if (!ok) toast(`${item.name} could not be saved yet. It stays here while this page is open.`); }); }
function duplicate() { const { item, saved } = library.add(structuredClone(current.model), `${current.name} ${current.model.lang === 'bg' ? 'копие' : 'Copy'}`.slice(0, 60), current.from ?? current.origin); keep(saved, item, `${item.name} is in My Objects.`); open(item); }
function rename() {
  const input = el('input.ct-input.x-rename', { value: current.name, maxLength: 60, 'aria-label': 'New name' }), item = current; let over = false;
  const done = async (save) => { if (over) return; over = true; if (save && input.value.trim() && input.value.trim() !== item.name) { const work = library.rename(item.id, input.value); if (current.id === item.id) current = library.get(item.id) ?? item; keep(work, item); } input.replaceWith($.title); $.title.textContent = current.name; shelf(); };
  input.onkeydown = (e) => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') { e.stopPropagation(); done(false); } }; input.onblur = () => done(true); $.title.replaceWith(input); input.focus(); input.select();
}
async function drop() { const item = current, next = library.all().find((x) => x.id !== item.id) ?? BUILT_IN[0]; jobs.get(item.id)?.call.abort(); const gone = library.remove(item.id); open(next); if (!await gone) { toast(`${item.name} could not be deleted. It is back in My Objects.`); return; } toast(`${item.name} deleted.`, { label: 'Undo', run: () => { keep(library.put(item), item); open(item); } }, 9000); }

// ---- words under the drawing ----
const sureTag = (p) => el('span.x-sure', { 'data-sure': p.sure }, SURE_WORDS.en[p.sure]);
function caption() {
  if (!current) return; const m = current.model;
  if (!part) { $.caption.dataset.kind = 'object'; $.caption.replaceChildren(el('p.x-does', { lang: m.lang }, m.summary), el('div.x-row', {}, m.safety.length ? el('button.k-link', { type: 'button', onclick: () => warn(m) }, 'Safety') : null, el('button.k-link', { type: 'button', onclick: () => $.sheet.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, 'How It Works and Parts'))); return; }
  const odd = part.pieces.some((p) => p.unknown);
  $.caption.dataset.kind = 'part';
  $.caption.replaceChildren(
    el('div.x-about', {}, el('p.x-partname', {}, el('b', { lang: m.lang }, part.name), sureTag(part), part.count ? el('span.ct-note', {}, `${part.count} pieces`) : null), el('p.x-does', { lang: m.lang }, part.does), el('p.ct-note', { lang: m.lang }, part.material, odd ? '. Drawn as a plain box because its shape is not one this app can build.' : '')),
    el('div.x-row', {}, show.drawable ? el('button.ct-btn.ct-btn--outline.k-sm', { type: 'button', onclick: () => { show.alone(show.state.alone ? null : part.id); } }, show.state.alone ? 'Show All' : 'Show Alone') : null, sample ? el('button.ct-btn.ct-btn--outline.k-sm', { type: 'button', onclick: () => question(part) }, 'Ask About This Part') : null, button('Close', 'close', () => show.select(null))));
}
function sheet() {
  const m = current.model, off = order(m);
  $.sheet.replaceChildren(el('div.x-two', {}, el('div', {}, el('h2.ct-subheading', {}, 'How It Works'), el('p', { lang: m.lang }, m.how || m.summary), ...(m.safety.length ? [el('h3', {}, 'Safety'), ...m.safety.map((t) => el('p', { lang: m.lang }, t))] : []),
    show.simpler.length ? el('p.ct-note.x-less', {}, `Drawn with less detail to keep the page quick: ${m.parts.filter((p) => show.simpler.includes(p.id)).map((p) => p.name).join(', ')}.`) : null,
    ...(m.sources?.length ? [el('h3', {}, 'What Claude Read'), el('ul.x-sources', {}, m.sources.map((x) => el('li', {}, el('a.k-link', { href: x.url, target: '_blank', rel: 'noopener noreferrer' }, x.title || new URL(x.url).hostname))))] : []),
    el('h3', {}, 'How Sure'), el('dl.x-key', {}, ...[['seen', (current.from ?? current.origin) === 'builtin' ? 'You can see this part from outside.' : 'Visible in the photo.'], ['likely', 'Hidden, but nearly every object of this kind has it.'], ['guess', 'Filled in. It may be different or missing.']].flatMap(([k, t]) => [el('dt', {}, sureTag({ sure: k })), el('dd', {}, t)]))),
    el('div', {}, el('h2.ct-subheading', {}, 'Parts, First Off First'), el('ol.x-parts', {}, off.map((p, i) => el('li', {}, el('button.x-part', { type: 'button', 'data-row': p.id, onclick: () => show.select(p.id) }, el('span.x-num', {}, String(i + 1)), el('span', {}, el('b', { lang: m.lang }, p.name, p.count ? ` ×${p.count}` : ''), el('span', { lang: m.lang }, p.does)), sureTag(p))))))));
  steps();
}
const steps = () => { for (const b of $.sheet.querySelectorAll('[data-row]')) b.setAttribute('aria-pressed', String(b.dataset.row === part?.id)); };

// ---- questions ----
function question(p) {
  const m = current.model, box = el('textarea.ct-input', { rows: 2, maxLength: 500, id: 'x-q', placeholder: 'Why is it made of this?' }), out = el('div.x-answer', { 'aria-live': 'polite' }), send = el('button.ct-btn', { type: 'submit' }, 'Ask'); let call = null;
  const form = el('form', { onsubmit: async (e) => {
    e.preventDefault(); const q = box.value.trim(); if (!q) { box.focus(); return; } call?.abort(); const mine = call = new AbortController(), current = () => call === mine; send.disabled = true; out.textContent = 'Claude is thinking.'; out.dataset.bad = 'no';
    try { const t = await askPart(sample, m, p, q, (x) => { if (current()) out.textContent = x; }, mine.signal); if (current()) out.textContent = t; } catch (err) { if (current() && wasCancelled(err)) out.textContent = ''; else if (current()) { out.textContent = faultOf(err).text; out.dataset.bad = 'yes'; } } finally { if (current()) send.disabled = false; }
  } }, el('div.x-head', {}, el('h2.ct-subheading', { lang: m.lang }, p.name), button('Close', 'close', () => d.close())), el('label.ct-field', { htmlFor: 'x-q' }, 'Your question', box), out, el('div.x-row', {}, send, el('p.x-fine', {}, 'Claude gets the text of this drawing and your question. It has not seen your own object apart.')));
  box.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } };
  const d = el('dialog.ct.x-ask', { 'aria-label': `Ask about ${p.name}`, onclose: () => { call?.abort(); call = null; d.remove(); } }, form); document.body.append(d); d.showModal(); box.focus();
}

// ---- making a drawing better ----
const jobs = new Map(), photos = new Map();   // by object: the correction that runs, and the photo while this page is open
/** What Claude is doing with the object on screen. */
function working() {
  const job = jobs.get(current.id); $.work.hidden = !job; if (!job) return;
  $.work.replaceChildren(el('span', {}, job.says), el('button.k-link', { type: 'button', onclick: () => { job.call.abort(); } }, 'Stop'));
}
/** Compares the drawing with the photo and mends it while the person already looks at it. wish: what the person says is wrong. */
async function better(item, { wish = '', eyes, notes = null, rounds = 2 }) {
  if (jobs.has(item.id)) return; const id = item.id, before = item.model, job = { call: new AbortController(), says: '' }, jpeg = photos.get(id) ?? null; jobs.set(id, job); const tell = (t) => { job.says = t; if (current.id === id) working(); };
  const put = (model) => { const it = library.get(id); if (!it) { job.call.abort(); return; } const next = { ...it, model }; if (current.id === id) { current = next; part = null; show.swap(model); $.warning.hidden || (model.safety.length && warn(model)); caption(); sheet(); } keep(library.put(next), next); };
  tell('Claude is comparing the drawing with your photo.');
  try {
    const got = await improve(sample, before, { jpeg, notes, wish, rounds, eyes, draw: snapshot, drawable, numbered, panels: PANELS, signal: job.call.signal,
      onRound: (n) => tell(wish ? 'Claude is correcting the drawing.' : jpeg ? `Claude is comparing the drawing with your photo. Look ${n} of ${rounds}.` : `Claude is checking the drawing. Look ${n} of ${rounds}.`), onBetter: put });
    const n = got.wrong.length; if (got.changed) toast(n ? `${item.name}: ${n} ${n === 1 ? 'thing' : 'things'} corrected.` : `${item.name} is corrected.`, { label: 'Undo', run: () => put(before) }, 9000); else if (wish) toast('Claude left the drawing as it is.');
  } catch (e) { if (!wasCancelled(e)) toast(`${item.name} stays as it is now. ${faultOf(e).text}`); } finally { jobs.delete(id); if (current.id === id) working(); }
}
function correct(item) {
  const box = el('textarea.ct-input', { rows: 3, maxLength: 600, id: 'x-wish', placeholder: 'The boot is too tall, and the wheels have two bearings each.' }), send = el('button.ct-btn', { type: 'submit' }, 'Correct It');
  const form = el('form', { onsubmit: async (e) => { e.preventDefault(); const wish = box.value.trim(); if (!wish) { box.focus(); return; } d.close(); const eyes = await canSee(sample); better(library.get(item.id) ?? item, { wish, rounds: 1, eyes: eyes.fault ? { pictures: 0, best: 'complex' } : eyes }); } },
    el('div.x-head', {}, el('h2.ct-subheading', {}, 'Something Wrong?'), button('Close', 'close', () => d.close())), el('label.ct-field', { htmlFor: 'x-wish' }, 'What should be different?', box), el('div.x-row', {}, send, el('p.x-fine', {}, photos.has(item.id) ? 'Claude gets your words, the drawing and your photo.' : 'Claude gets your words and the drawing. The photo is gone, because it is not stored.')));
  box.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } };
  const d = el('dialog.ct.x-ask', { 'aria-label': 'Correct the drawing', onclose: () => d.remove() }, form); document.body.append(d); d.showModal(); box.focus();
}

// ---- new objects, settings ----
const fresh = createNew({ getSample: () => sampling, drawable, onModel: (got, more) => { const { item, saved } = library.add(got.model); keep(saved, item); open(item); if (more) { photos.set(item.id, more.jpeg); better(item, more); } if (got.dropped) toast(got.dropped === 1 ? 'One part could not be drawn and was left out.' : `${got.dropped} parts could not be drawn and were left out.`); } });
const swatch = (t) => el('button.x-theme', { type: 'button', 'data-theme': t, 'aria-pressed': String(document.body.dataset.theme === t), onclick: () => { setTheme(t); for (const b of $.settings.querySelectorAll('.x-theme')) b.setAttribute('aria-pressed', String(b.dataset.theme === t)); show.colours(); shelf(); } }, el('i'), t[0].toUpperCase() + t.slice(1));
$.settings = el('dialog.ct.x-settings', { 'aria-label': 'Settings' }, el('div.x-head', {}, el('h2.ct-subheading', {}, 'Settings'), button('Close', 'close', () => $.settings.close())), el('h3', {}, 'Theme'), el('div.x-themes', {}, THEMES.map(swatch)), el('h3', {}, 'Keys'),
  el('dl.x-keys', {}, ...[['Space', 'Take apart, put together'], ['Arrows', 'Turn'], ['+ -', 'Zoom'], ['0', 'First view'], ['Esc', 'Let go of a part']].flatMap(([k, t]) => [el('dt', {}, el('kbd', {}, k)), el('dd', {}, t)])), el('p.ct-note', {}, 'Double-click a part to see it alone. Hold Shift while dragging to move the drawing.'));
document.body.append(fresh.dialog, $.settings);

document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return; const at = e.target, typing = at.matches?.('input:not([type=range]),textarea,select');
  if (e.key === 'Escape') { if (app.dataset.shelf === 'open') { closeShelf(); $.shelfButton.focus(); } else if (show.state.alone) show.alone(null); else if (part) show.select(null); }
  if (e.key === ' ' && !typing && !at.matches?.('button,a') && $.warning.hidden) { e.preventDefault(); show.toggle(); }
});
document.addEventListener('paste', (e) => { if (e.defaultPrevented || document.querySelector('dialog[open]')) return; const f = pictureIn(e.clipboardData); if (f) { e.preventDefault(); fresh.take(f); } });
for (const t of ['dragover', 'drop']) document.addEventListener(t, (e) => { if (![...(e.dataTransfer?.types ?? [])].includes('Files')) return; e.preventDefault(); if (t === 'drop') { const f = pictureIn(e.dataTransfer); if (f) fresh.take(f); else toast('That is not a picture. Drop a JPEG or PNG.'); } });

// ---- start: draw first, connect after ----
const paintIcon = (g, n) => { const c = inks(), night = document.body.appendChild(el('i', { 'data-theme': 'midnight' })); drawIcon(g, n, { ...c, deep: c.pinkDeep, bg: getComputedStyle(night).getPropertyValue('--bg').trim(), paper: getComputedStyle(night).getPropertyValue('--scrap').trim(), edge: getComputedStyle(night).getPropertyValue('--scrap-edge').trim() }); night.remove(); };
paintIcon($.mark.getContext('2d'), 64); show.colours(); open(BUILT_IN[0]);
Promise.all([use('db'), use('user')]).then(([db, user]) => library.connect(db, user)).catch((e) => console.warn('library', e));
use('desktop').then(async (d) => {
  if (!d) return;
  if (d.window) { app.dataset.window = 'yes'; await d.window.setOptions({ titleBarStyle: 'hiddenInset', width: 1240, height: 820, minWidth: 380, minHeight: 560 }).catch(() => {}); const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }); paintIcon(c.getContext('2d'), 256); d.app?.dock?.setIcon(c.toDataURL('image/png')).catch(() => {}); return; }
  if (await d.install?.state().catch(() => '') !== 'available') return;
  $.install.hidden = false; $.install.onclick = async () => { const r = await d.install.request().catch(() => 'failed'); if (r === 'installed') { $.install.hidden = true; toast('X-Ray is installing. Open it from your apps.'); } else if (r !== 'cancelled') toast('That did not work. Try the artifact menu, then Install as app.'); };
});
