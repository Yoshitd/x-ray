// The drawing on the page: canvas, names, sliders and gestures round one object. Owns where the viewer stands and what is picked.
import { el } from './kit.js';
import { icon } from './icons.js';
import { createStage, canDraw } from './stage.js';
import { order, SURE_WORDS } from './model.js';
import { looksFor, lookAtCut } from './look.js';
import { sides, stack, scatter } from './labels.js';

const NS = 'http://www.w3.org/2000/svg', svg = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
const still = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, smooth = (t) => t * t * (3 - 2 * t);
const CUTS = [['x', 'Side'], ['z', 'Front'], ['y', 'Top']];
export const PLAY_MS = 2600;

/** Colours of the current theme for the shader. */
export function inks() {
  const probe = document.body.appendChild(el('i', { 'data-theme': 'paper' })), paper = getComputedStyle(probe), c = getComputedStyle(document.body), g = (s, n) => s.getPropertyValue(n).trim();
  const out = { ink: g(paper, '--on-scrap'), pinkDeep: g(paper, '--scrap-accent'), paper: g(c, '--scrap'), edge: g(c, '--scrap-edge'), shade: g(c, '--shadow-ink'), pink: g(c, '--accent'), blue: g(c, '--second'), teal: g(c, '--support'), yellow: g(c, '--warn'), bg: g(c, '--bg') };
  probe.remove(); return out;
}

/**
 * onDrawable(why) is called with '' when there is a drawing, 'no-3d' or 'broken' when there is none.
 * onPick(part|null) is called when another part is chosen. Returns {node, controls, open(model), select(id), alone(id), colours(), picture(), ...}.
 */
export function createShow({ onPick, onDrawable }) {
  const canvas = el('canvas.x-canvas', { 'aria-hidden': 'true' }), tracks = svg('svg', { class: 'x-tracks', 'aria-hidden': 'true' }), leads = svg('svg', { class: 'x-leads', 'aria-hidden': 'true' }), names = el('div.x-names');
  const node = el('div.x-stage.ct--grid', { tabIndex: 0, role: 'group', 'aria-label': 'Drawing. Arrow keys turn it, plus and minus zoom, Space takes it apart, 0 goes back.' }, tracks, canvas, leads, names);
  const range = el('input.ct-range', { type: 'range', min: 0, max: 1000, value: 0, id: 'x-slide' }), rangeName = el('label.x-slide-name', { htmlFor: 'x-slide' }, 'Take Apart');
  const play = el('button.k-icon.x-play', { type: 'button' }), modeButtons = [['apart', 'Take Apart'], ['cut', 'Cut Open']].map(([id, label]) => el('button.x-seg', { type: 'button', 'data-mode': id, onclick: () => setMode(id) }, label));
  const axisButtons = CUTS.map(([id, label]) => el('button.x-seg', { type: 'button', 'data-axis': id, onclick: () => { s.axis = id; s.turned = false; press(); wake(); } }, label));
  const axisBox = el('div.x-segs', { role: 'group', 'aria-label': 'Cut from' }, axisButtons), reset = el('button.k-icon', { type: 'button', 'aria-label': 'Back to the first view', title: 'Back to the first view (0)', onclick: () => home() }, icon('reset'));
  const controls = el('div.x-controls', {}, el('div.x-segs', { role: 'group', 'aria-label': 'What the slider does' }, modeButtons), play, el('div.x-slide', {}, rangeName, range), axisBox, reset);

  // One state. t: how far apart (0 to 1). cut: how far through. turned: the person has moved the view, so it no longer moves by itself.
  const s = { model: null, mode: 'apart', t: 0, cut: 0, axis: 'x', yaw: 32, pitch: 18, zoom: 1, pan: [0, 0], selected: null, alone: null, turned: false, why: '', simpler: [] };
  let stage = null, looks = null, goal = null, dirty = false, raf = 0, last = 0, quickly = 1.25, busySince = 0, settled = false, box = { w: 0, h: 0 }, mode = 'columns';
  let seen = new Map(), side = new Map(), rows = new Map(), chips = new Map(), numbers = new Map(), pressT = null;

  if (canDraw()) { try { stage = createStage(canvas); } catch (e) { console.warn('no 3D', e); } }
  /** One place decides if a drawing is shown. why: '', 'no-3d', or 'broken' for an object that cannot be built. */
  function shown(why) { s.why = why; node.classList.toggle('x-flat', !!why); controls.hidden = !!why; onDrawable(why); }
  const live = () => stage && !s.why && s.model;
  /** Puts the current model on the stage, or takes everything off it. */
  function load() { chips.clear(); names.replaceChildren(); leads.replaceChildren(); tracks.replaceChildren(); seen = new Map(); try { s.simpler = stage.setModel(s.model); shown(''); return true; } catch (e) { console.warn('cannot draw', e); goal = null; shown('broken'); return false; } }
  if (!stage) shown('no-3d');
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); shown('no-3d'); });
  canvas.addEventListener('webglcontextrestored', () => { stage = createStage(canvas); shown(''); api.colours(); if (s.model && load()) measure(); });

  const wants = () => (s.turned ? null : s.mode === 'cut' && s.cut > 0.01 ? lookAtCut(s.axis, looks.whole) : { yaw: lerp(looks.whole.yaw, looks.apart.yaw, smooth(s.t)), pitch: lerp(looks.whole.pitch, looks.apart.pitch, smooth(s.t)) });
  const view = () => ({ explode: s.t, cut: s.cut > 0.001 ? { axis: s.axis, at: s.cut } : null, selected: s.selected, alone: s.alone, yaw: s.yaw, pitch: s.pitch, zoom: s.zoom, pan: s.pan });

  function wake() { dirty = true; settled = false; if (!raf) { last = 0; raf = requestAnimationFrame(tick); } }
  function tick(now) {
    raf = 0; if (!live() || !box.w) return; const dt = last ? Math.min(400, now - last) : 16;
    if (last && dirty) quickly = clamp(quickly * (dt > 42 ? 0.86 : dt < 22 ? 1.05 : 1), 0.45, Math.min(1.5, devicePixelRatio || 1));   // coarser while moving, sharp once still: nobody sees the difference in a moving dot, and it is about half the work
    last = now;
    if (goal) { const k = goal.ms ? clamp((goal.at += dt) / goal.ms, 0, 1) : 1; s[goal.key] = lerp(goal.from, goal.to, goal.even ? k : smooth(k)); rows.clear(); if (k >= 1) { const then = goal.then; goal = null; then?.(); } dirty = true; }
    const want = wants(); if (want) { const k = still.matches ? 1 : 1 - Math.exp(-dt / 160); for (const a of ['yaw', 'pitch']) { const d = want[a] - s[a]; if (Math.abs(d) > 0.05) { s[a] += d * k; dirty = true; } else if (d) s[a] = want[a]; } }
    if (dirty) { dirty = false; settled = false; busySince = now; if (!attempt(quickly)) return; paint(false); raf = requestAnimationFrame(tick); return; }
    if (!settled) { if (now - busySince < 90 || held.size) { raf = requestAnimationFrame(tick); return; } settled = true; if (!attempt(Math.max(2, devicePixelRatio || 1))) return; seen = stage.survey(); paint(true); node.dispatchEvent(new Event('settled')); raf ||= requestAnimationFrame(tick); }
    else if (glide()) raf = requestAnimationFrame(tick);
  }

  const attempt = (ratio) => { try { stage.render(view(), ratio); return true; } catch (e) { console.warn('cannot draw', e); shown('broken'); return false; } };

  // ---- names ----
  const moving = () => !!goal;
  function paint(fresh) {
    sync(); tracks.replaceChildren(); if (s.t > 0.02 && s.mode === 'apart') for (const { from, to } of stage.tracks()) tracks.append(svg('line', { x1: from[0], y1: from[1], x2: to[0], y2: to[1] }));
    node.classList.toggle('x-moving', moving()); if (fresh) refill(); if (!moving() || fresh) lay(fresh);
  }
  /** Names exist for what can be seen. */
  function refill() {
    const show = s.model.parts.filter((p) => (seen.get(p.id)?.share ?? 0) > 0.00006), keep = new Set(show.map((p) => p.id)), focus = document.activeElement?.dataset?.part;
    for (const [id, c] of chips) if (!keep.has(id)) { c.b.remove(); c.under.remove(); c.line.remove(); c.dot.remove(); chips.delete(id); rows.delete(id); }
    for (const p of order(s.model)) if (keep.has(p.id) && !chips.has(p.id)) {
      const words = SURE_WORDS.en, b = el('button.x-name', { type: 'button', 'data-part': p.id, 'data-sure': p.sure, onclick: () => api.select(p.id), ondblclick: () => api.alone(p.id) },
        el('span.x-num', { 'aria-hidden': 'true' }, String(numbers.get(p.id))), el('span.x-word', { lang: s.model.lang }, p.name, p.count ? el('i', {}, ` ×${p.count}`) : null), el('small', {}, words[p.sure]));
      const under = svg('polyline', { class: 'x-under' }), line = svg('polyline', { 'data-sure': p.sure }), dot = svg('circle', { r: 3.5 }); leads.prepend(under); leads.append(line, dot); names.append(b); chips.set(p.id, { b, under, line, dot, p });
    }
    for (const p of order(s.model)) if (chips.has(p.id)) names.append(chips.get(p.id).b); if (focus && chips.has(focus)) chips.get(focus).b.focus({ preventScroll: true });
  }
  let target = new Map(), named = null, tight = false;
  const NAME = 20;   // height of a name at its smallest
  /** Which parts get a name beside the drawing: as many as fit, the largest and the chosen one first. The rest are numbers, explained in the list below. */
  function choose(pts) {
    if (mode === 'numbers') return new Set(); const room = 2 * Math.max(0, Math.floor((box.h - 16) / NAME)); if (pts.length <= room) return new Set(pts.map((p) => p.id));
    const size = (p) => (p.id === s.selected ? 9 : seen.get(p.id).share); return new Set([...pts].sort((a, b) => size(b) - size(a)).slice(0, room).map((p) => p.id));
  }
  function lay(fresh) {
    const pts = []; for (const [id, c] of chips) { const a = seen.get(id); if (!a) continue; const p = stage.place(id, a.at); if (p) pts.push({ id, x: p.x, y: p.y, c }); }
    for (const [id, c] of chips) c.b.dataset.on = id === s.selected ? 'yes' : 'no';
    if (fresh || !named) named = choose(pts); const free = box.h - 16, few = pts.filter((p) => named.has(p.id)), rest = pts.filter((p) => !named.has(p.id));
    for (const p of pts) p.c.b.dataset.as = named.has(p.id) ? 'name' : 'number';
    if (rest.length) { const off = mode === 'numbers' ? 0 : api.column + 24, at = scatter(rest.map((p) => ({ id: p.id, x: p.x - off, y: p.y })), 12, box.w - 2 * off, box.h); for (const p of rest) { const q = at.get(p.id), x = q.x + off; p.c.b.style.transform = `translate(${x - 12}px,${q.y - 12}px)`; line(p.c, [[x, q.y], [p.x, p.y]], p, Math.hypot(x - p.x, q.y - p.y) > 13); } }
    if (!few.length) { target = new Map(); layAgain = null; return; }
    const column = (at, h) => few.filter((p) => side.get(p.id) === at).map((p) => ({ id: p.id, y: p.y - 8, h: h ?? p.c.h }));
    if (fresh) { names.classList.remove('x-tight'); for (const p of few) p.c.h = p.c.b.offsetHeight + 4; side = sides(few, box.w, { before: side, room: Math.max(1, Math.floor(free / 40)) }); tight = few.length > 2 * Math.floor(free / 40) || ['left', 'right'].some((at) => column(at).reduce((n, w) => n + w.h, 0) > free); }
    const h = tight ? Math.max(NAME, Math.min(26, free / Math.ceil(few.length / 2))) : null; names.classList.toggle('x-tight', tight);
    side = sides(few, box.w, { before: side, room: Math.floor(free / (h ?? 40) + 1e-6) }); for (const p of few) Object.assign(p, stage.place(p.id, seen.get(p.id)[side.get(p.id)])); target = new Map();
    for (const at of ['left', 'right']) { for (const [id, y] of stack(column(at, h), free, { gap: 6, before: rows })) target.set(id, y + 8); }
    const placed = (p) => { const y = rows.get(p.id), at = side.get(p.id), x = at === 'left' ? 12 : box.w - 12, inner = at === 'left' ? 12 + api.column : box.w - 12 - api.column, knee = at === 'left' ? Math.min(inner + 16, p.x) : Math.max(inner - 16, p.x); p.c.b.dataset.side = at; p.c.b.style.transform = `translate(${at === 'left' ? x : x - api.column}px,${y}px) translateY(-50%)`; line(p.c, [[inner, y], [knee, y], [p.x, p.y]], p, true); };
    for (const p of few) { const to = target.get(p.id), was = rows.get(p.id); rows.set(p.id, was === undefined || still.matches || (fresh && was === undefined) ? to : lerp(was, to, 0.3)); placed(p); } layAgain = () => { for (const p of few) { rows.set(p.id, lerp(rows.get(p.id), target.get(p.id), 0.3)); placed(p); } };
  }
  let layAgain = null;
  /** Names slide the last bit to their places after the drawing has stopped. */
  function glide() { if (!layAgain) return false; let far = 0; for (const [id, y] of target) far = Math.max(far, Math.abs(y - (rows.get(id) ?? y))); if (far < 0.4) return false; layAgain(); return true; }
  function line(c, pts, p, show) { for (const n of [c.under, c.line]) { n.setAttribute('points', pts.map((q) => q.map((v) => v.toFixed(1)).join()).join(' ')); n.style.display = show ? '' : 'none'; } c.dot.setAttribute('cx', p.x.toFixed(1)); c.dot.setAttribute('cy', p.y.toFixed(1)); for (const n of [c.line, c.dot]) n.dataset.on = p.id === s.selected ? 'yes' : 'no'; }

  // ---- controls ----
  function press() { for (const b of modeButtons) b.setAttribute('aria-pressed', String(b.dataset.mode === s.mode)); for (const b of axisButtons) b.setAttribute('aria-pressed', String(b.dataset.axis === s.axis)); axisBox.hidden = s.mode !== 'cut'; rangeName.textContent = s.mode === 'cut' ? 'Cut Open' : 'Take Apart'; }
  function sync() {
    const v = Math.round((s.mode === 'cut' ? s.cut : s.t) * 1000); if (document.activeElement !== range || goal || Number(range.value) !== v) range.value = v; range.style.setProperty('--v', `${v / 10}%`);
    range.setAttribute('aria-valuetext', s.mode === 'cut' ? `${Math.round(v / 10)}% cut through` : `${Math.round(v / 10)}% apart`);
const running = goal && !goal.quiet, back = v > (s.mode === 'cut' ? 250 : 500), label = running ? 'Stop' : back ? 'Put together' : s.mode === 'cut' ? 'Cut through' : 'Take apart'; if (play.dataset.label !== label) { play.dataset.label = label; play.replaceChildren(icon(running ? 'stop' : back ? 'back' : 'play')); play.setAttribute('aria-label', label); play.title = `${label} (Space)`; }
  }
  /** Moves one number of the state over time. */
  function run(key, to, { ms = PLAY_MS, then, quiet = false, even = false } = {}) { ms *= Math.abs(to - s[key]) ** 0.7; if (still.matches || ms < 20) { s[key] = to; goal = null; wake(); then?.(); return; } goal = { key, from: s[key], to, at: 0, ms, then, quiet, even }; wake(); }
  function toggle() { if (!live()) return; if (goal && !goal.quiet) { goal = null; wake(); return; } const key = s.mode === 'cut' ? 'cut' : 't', full = s.mode === 'cut' ? 0.5 : 1; run(key, s[key] > full * 0.5 ? 0 : full, { even: key === 't' }); }
  play.onclick = toggle;
  range.oninput = () => { goal = null; s[s.mode === 'cut' ? 'cut' : 't'] = range.value / 1000; wake(); };
  function setMode(m) { if (m === s.mode) return; s.mode = m; s.turned = false; s.zoom = 1; s.pan = [0, 0]; press(); if (m === 'cut') run('t', 0, { ms: 900, quiet: true, then: () => run('cut', 0.5, { ms: 1500 }) }); else run('cut', 0, { ms: 700, quiet: true, then: () => run('t', 1, { ms: 1800, even: true }) }); }
  function home() { s.turned = false; s.zoom = 1; s.pan = [0, 0]; if (s.alone) api.alone(null); wake(); }

  // ---- fingers, mouse, keys ----
  const held = new Map(); let pinch = null, tap = null, lastTap = null;
  const spot = (e) => { const r = node.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.addEventListener('pointerdown', (e) => { if (!live() || e.button > 1) return; canvas.setPointerCapture(e.pointerId); held.set(e.pointerId, spot(e)); tap = held.size === 1 ? { ...spot(e), at: e.timeStamp } : null; pinch = null; node.focus({ preventScroll: true }); });
  canvas.addEventListener('pointermove', (e) => {
    const was = held.get(e.pointerId); if (!was) return; const now = spot(e); if (tap && Math.hypot(now.x - tap.x, now.y - tap.y) > (e.pointerType === 'touch' ? 9 : 4)) tap = null; held.set(e.pointerId, now); if (tap) return;
    if (held.size === 1) { if (e.shiftKey || e.buttons === 4) s.pan = [s.pan[0] + now.x - was.x, s.pan[1] + now.y - was.y]; else turn((was.x - now.x) * 0.42, (now.y - was.y) * 0.34); }
    else { const [a, b] = [...held.values()], d = Math.hypot(a.x - b.x, a.y - b.y), m = [(a.x + b.x) / 2, (a.y + b.y) / 2]; if (pinch) { s.zoom = clamp(s.zoom * d / pinch.d, 0.6, 6); s.pan = [s.pan[0] + m[0] - pinch.m[0], s.pan[1] + m[1] - pinch.m[1]]; s.turned = true; } pinch = { d, m }; }
    wake();
  });
  const lift = (e) => {
    if (!held.delete(e.pointerId)) return; pinch = null;
    if (tap && e.type === 'pointerup') { const p = spot(e), id = stage.pick(p.x, p.y, e.pointerType === 'touch' ? 16 : 7); if (lastTap && id && lastTap.id === id && e.timeStamp - lastTap.at < 380) { api.alone(s.alone ? null : id); lastTap = null; } else { lastTap = { id, at: e.timeStamp }; api.select(id); } }
    tap = null; wake();
  };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  function turn(dx, dy) { s.turned = true; s.yaw += dx; s.pitch = clamp(s.pitch + dy, -80, 86); wake(); }
  node.addEventListener('wheel', (e) => { if (!live() || !(e.ctrlKey || e.metaKey || document.activeElement === node)) return; e.preventDefault(); s.zoom = clamp(s.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0018)), 0.6, 6); s.turned = true; wake(); }, { passive: false });
  const KEYS = { ArrowLeft: () => turn(-8, 0), ArrowRight: () => turn(8, 0), ArrowUp: () => turn(0, 6), ArrowDown: () => turn(0, -6), '+': () => { s.zoom = clamp(s.zoom * 1.2, 0.6, 6); wake(); }, '-': () => { s.zoom = clamp(s.zoom / 1.2, 0.6, 6); wake(); }, 0: home };
  KEYS['='] = KEYS['+'];
  node.addEventListener('keydown', (e) => { if (e.target === node && !e.metaKey && !e.ctrlKey && !e.altKey && KEYS[e.key]) { e.preventDefault(); KEYS[e.key](); } });

  function measure() {
    const r = node.getBoundingClientRect(); if (!r.width || !r.height) return; box = { w: r.width, h: r.height }; mode = r.width < 700 ? 'numbers' : 'columns'; api.column = r.width < 860 ? 132 : 168; node.dataset.names = mode; node.style.setProperty('--col', `${api.column}px`);
    for (const g of [tracks, leads]) g.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
    const padX = mode === 'columns' ? api.column + 40 : 18, padY = mode === 'columns' ? 26 : 22; stage?.resize(r.width, r.height, { padX, padY }); stage?.dots(r.width < 700 ? 3.3 : 3.8);
    if (s.model) looks = looksFor(s.model, (r.width - 2 * padX) / (r.height - 2 * padY)); rows.clear(); wake();
  }
  new ResizeObserver(measure).observe(node);

  const api = {
    node, controls, column: 168, get drawable() { return !!stage && !s.why; }, get simpler() { return s.simpler; }, toggle, state: s,
    open(model, { play: go = true } = {}) {
      goal = null; clearTimeout(pressT); Object.assign(s, { model, mode: 'apart', t: 0, cut: 0, axis: model.look?.cut ?? 'x', selected: null, alone: null, turned: false, zoom: 1, pan: [0, 0] }); side = new Map(); rows = new Map(); s.simpler = [];
      numbers = new Map(order(model).map((p, i) => [p.id, i + 1])); if (!stage || s.why === 'no-3d' || !load()) return; measure(); if (looks) { s.yaw = looks.whole.yaw; s.pitch = looks.whole.pitch; } press(); sync(); wake();
      if (go) pressT = setTimeout(() => run('t', 1, { even: true }), still.matches ? 0 : 700);
    },
    /** The same object, drawn better: everything stays as the person left it. */
    swap(model) {
      if (!live()) return api.open(model, { play: false }); const has = (id) => (model.parts.some((p) => p.id === id) ? id : null); s.model = model; s.selected = has(s.selected); s.alone = has(s.alone); numbers = new Map(order(model).map((p, i) => [p.id, i + 1])); side = new Map(); rows = new Map(); if (load()) measure();
    },
    select(id) { if (id === s.selected) id = null; s.selected = id; if (s.alone && id && id !== s.alone) s.alone = null; onPick(id ? s.model.parts.find((p) => p.id === id) : null); wake(); },
    alone(id) { s.alone = id; if (id && s.selected !== id) { s.selected = id; } onPick(s.selected ? s.model.parts.find((p) => p.id === s.selected) : null); s.zoom = 1; s.pan = [0, 0]; rows.clear(); wake(); },
    colours() { stage?.colours(inks()); wake(); },
    /** The drawing as it is now on a plain background, as a PNG blob. */
    async picture() { if (!live()) return null; stage.render(view(), 2.5); const c = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height }), g = c.getContext('2d'); g.fillStyle = inks().bg; g.fillRect(0, 0, c.width, c.height); g.drawImage(canvas, 0, 0); return new Promise((r) => c.toBlob(r, 'image/png')); },
  };
  return api;
}

/** A short name for what a model looks like, so that a picture is made again only when it would differ. */
const marks = new WeakMap(), markOf = (m) => { let k = marks.get(m); if (!k) { let h = 5381; const t = JSON.stringify(m.parts) + JSON.stringify(m.look ?? ''); for (let i = 0; i < t.length; i++) h = Math.imul(h, 33) ^ t.charCodeAt(i); marks.set(m, k = `${(h >>> 0).toString(36)}${t.length.toString(36)}`); } return k; };
const SHELF = 'xray-small', KEPT = 60;

/** Small pictures for the shelf, drawn one at a time while nothing else happens, and kept in this browser for the next visit. */
export function createThumbs(onReady) {
  const queue = [], failed = new Set(); let stage = null, canvas = null, timer = null, done = new Map();
  try { done = new Map(JSON.parse(localStorage.getItem(SHELF) ?? '[]')); } catch { /* drawn again */ }
  const save = () => { try { localStorage.setItem(SHELF, JSON.stringify([...done].slice(-KEPT))); } catch { /* no room: drawn again next time */ } };
  const work = () => {
    timer = null; const job = queue.shift(); if (!job) return;
    try { if (!stage) { canvas = document.createElement('canvas'); stage = createStage(canvas); stage.dots(3); } stage.colours(inks()); stage.resize(150, 150, { padX: 10, padY: 10 }); stage.setModel(job.model); const l = looksFor(job.model, 1).whole; stage.render({ explode: 0, cut: null, selected: null, alone: null, zoom: 1, pan: [0, 0], ...l }, 1.4); done.set(job.key, canvas.toDataURL('image/webp', 0.85)); onReady(); } catch (e) { console.warn('no small picture', e); failed.add(job.key); }
    if (queue.length) timer = setTimeout(work, 60); else { stage?.dispose(); stage = null; save(); }
  };
  return { get(item) { const key = `${document.body.dataset.theme}|${markOf(item.model)}`; if (!done.has(key) && !failed.has(key) && canDraw() && !queue.some((q) => q.key === key)) { queue.push({ key, model: item.model }); timer ??= setTimeout(work, 400); } return done.get(key) ?? null; } };
}
