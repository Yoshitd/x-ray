// What an object is made of, and the only door for it: parseModel. Everything drawn, saved or sent has been through here.
import { SHAPES, buildable } from './kinds.js';
import { warnings } from './dangers.js';

/**
 * @typedef {[number,number,number]} Vec
 * @typedef {{shape:string, size:Vec, at:Vec, turn:Vec, more:object, material?:string, ring?:number, row?:[number,number,number,number], unknown?:string}} Piece
 *   ring: that many copies turned round the part's y axis. row: [how many, step x, y, z].
 * @typedef {{id:string, name:string, does:string, material:string, sure:'seen'|'likely'|'guess',
 *   pieces:Piece[], size:Vec, at:Vec, turn:Vec, out:Vec, layer:number, inside?:string, count?:number}} Part
 *   size: the box round all pieces, in the part's own axes, centred on its origin. out: where the part goes when taken apart. layer: 0 leaves first.
 * @typedef {{name:string, lang:'en'|'bg', sure:number, summary:string, how:string, parts:Part[], safety:string[], sources?:{title:string, url:string}[], look?:{yaw:number, pitch:number, cut?:'x'|'y'|'z', apart?:{yaw:number, pitch:number}}}} Model
 *   sources: pages Claude read before it drew.
 *   look: where to stand. apart: where to stand once it is taken apart.
 * @typedef {{kind:'model', model:Model, dropped:number, mended:number} | {kind:'refused', why:string} | {kind:'unusable', why:string}} Parsed
 */

export const SURE = ['seen', 'likely', 'guess'];
export const LIMITS = { minParts: 3, maxParts: 40, pieces: 40, copies: 60, points: 60 };
const TEXT = { name: 60, summary: 400, how: 1200, does: 300, material: 80, safety: 260 };

export const isBulgarian = (s) => { const c = (String(s).match(/[а-я]/gi) || []).length; return c > 2 && c >= (String(s).match(/[a-z]/gi) || []).length; };

const num = (x, d) => { const n = typeof x === 'string' && x.trim() ? Number(x) : x; return typeof n === 'number' && Number.isFinite(n) ? n : d; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const r3 = (x) => Math.round(x * 1000) / 1000 || 0;   // || 0 turns -0 into 0
export function text(x, max) {
  if (typeof x !== 'string' && typeof x !== 'number') return '';
  const s = String(x).replace(/[\p{Cc}\p{Cf}]+/gu, ' ').replace(/\s+/g, ' ').trim();
  const c = [...s]; if (c.length <= max) return s;
  const cut = c.slice(0, max - 1).join(''), sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:.]+$/, '') + '…';
}
function vec(x, d) {
  if (x && !Array.isArray(x) && typeof x === 'object') x = [x.x, x.y, x.z];
  if (!Array.isArray(x)) return d;
  return [0, 1, 2].map((i) => num(x[i], d ? d[i] : NaN));
}
const list = (x, n, len) => (Array.isArray(x) ? x : []).slice(0, len).map((p) => (Array.isArray(p) ? p.slice(0, n).map((v) => num(v, NaN)) : [])).filter((p) => p.length === n && p.every(Number.isFinite)).map((p) => p.map((v) => r3(clamp(v, -1e5, 1e5))));

const RULES = {
  text: (x) => text(x, 60) || undefined,
  points2: (x) => { const p = list(x, 2, LIMITS.points); return p.length > 1 ? p : undefined; },
  points3: (x) => { const p = list(x, 3, LIMITS.points); return p.length > 1 ? p : undefined; },
  sections: (x) => { const p = (Array.isArray(x) ? x : []).map((q) => (Array.isArray(q) ? [q[0], q[1], q[2], q[3] ?? 0, q[4] ?? 0, q[5] ?? 0.3] : q)), s = list(p, 6, 24).map(([y, w, d, a, b, c]) => [y, Math.max(Math.abs(w), 0.01), Math.max(Math.abs(d), 0.01), a, b, clamp(c, 0, 1)]).sort((a, b) => a[0] - b[0]).filter((q, i, all) => !i || q[0] > all[i - 1][0]); return s.length > 1 ? s : undefined; },
  holes: (x) => { const p = list(x, 3, 30).filter((h) => h[2] > 0); return p.length ? p : undefined; },
};
function parseMore(shape, more) {
  const out = {};
  for (const [k, rule] of Object.entries(SHAPES[shape].more)) {
    const v = more?.[k]; if (v === undefined || v === null) continue;
    const got = typeof rule === 'string' ? RULES[rule](v) : typeof rule[0] === 'string' ? (rule.includes(v) ? v : undefined) : (v === true ? 1 : v === false ? 0 : num(v)) === undefined ? undefined : r3(clamp(v === true ? 1 : num(v, 0), rule[0], rule[1]));
    if (got !== undefined) out[k] = got;
  }
  return out;
}
const NEEDS = { wire: 'points', bottle: 'points', form: 'sections', shell: 'points', text: 'text' };

const box = (points, pad = 0) => [0, 1, 2].map((i) => { const v = points.map((p) => p[i]); return [Math.min(...v) - pad, Math.max(...v) + pad]; });

/** One shape, or null when no size can be made out. */
function parsePiece(raw, isPart) {
  if (!raw || typeof raw !== 'object') return null;
  const asked = text(raw.shape, 30).toLowerCase();
  let shape = Object.hasOwn(SHAPES, asked) ? asked : 'box', unknown = shape === asked ? text(raw.unknown, 30) || undefined : asked || 'nothing';
  let more = parseMore(shape, raw.more);
  if (NEEDS[shape] && !more[NEEDS[shape]]) { unknown = `${shape} without ${NEEDS[shape]}`; shape = 'box'; more = {}; }
  let size = typeof raw.size === 'number' ? [raw.size, raw.size, raw.size] : vec(raw.size);
  let at = isPart ? [0, 0, 0] : vec(raw.at, [0, 0, 0]); const turn = isPart ? [0, 0, 0] : vec(raw.turn, [0, 0, 0]).map((a) => r3(a % 360));
  if (shape === 'wire') {
    const long = Math.max(...box(more.points).map(([a, z]) => z - a)); more.points = more.points.filter((p, i, all) => !i || Math.hypot(...p.map((v, k) => v - all[i - 1][k])) > long * 0.002); if (more.points.length < 2) return null;
    const t = more.thick = Math.max(more.thick ?? 1, r3(long * 0.002), 0.01), upright = Math.abs(more.points[1][1] - more.points[0][1]) >= 0.9 * Math.hypot(...more.points[1].map((v, k) => v - more.points[0][k])), b = box(more.points, t / 2).map(([a, z], i) => { const w = Math.max(0, (more.width ?? 0) - t) / 2 * (i === (upright ? 0 : 1) ? 1 : 0); return [a - w, z + w]; }), mid = b.map(([a, z]) => (a + z) / 2);
    size = b.map(([a, z]) => z - a);
    if (mid.some((m) => Math.abs(m) > 1e-3)) { more.points = more.points.map((p) => p.map((v, i) => r3(v - mid[i]))); at = add(at, rotate(mid, turn)); }
  }
  if (shape === 'bottle') {
    const r = Math.max(...more.points.map((p) => Math.abs(p[0]))), ys = more.points.map((p) => p[1]), lo = Math.min(...ys), hi = Math.max(...ys), mid = (lo + hi) / 2;
    size = [2 * r, hi - lo, 2 * r]; more.points = more.points.map(([a, y]) => [Math.abs(a), r3(y - mid)]); if (Math.abs(mid) > 1e-3) at = add(at, rotate([0, mid, 0], turn));
  }
  if (shape === 'form') {
    const q = more.sections, span = (i, j) => [Math.min(...q.map((c) => c[j] - c[i] / 2)), Math.max(...q.map((c) => c[j] + c[i] / 2))], b = [span(1, 3), [q[0][0], q.at(-1)[0]], span(2, 4)], mid = middle(b);
    size = spans(b); more.sections = q.map(([y, w, d, a, c, k]) => [y - mid[1], w, d, a - mid[0], c - mid[2], k].map(r3)); if (mid.some((m) => Math.abs(m) > 1e-3)) at = add(at, rotate(mid, turn));
  }
  if (!size || size.some((n) => !Number.isFinite(n))) return null;
  size = size.map((n) => clamp(Math.abs(n), 0, 1e5));
  if (size.every((n) => n <= 0.01)) return null;
  size = buildable(shape, size).map((n) => Math.max(0.01, r3(n)));
  for (const k of ['wire', 'thick']) if (shape !== 'wire' && more[k] !== undefined) { if (more[k] > 0) more[k] = Math.max(more[k], r3(Math.max(...size) * 0.004), 0.002); else delete more[k]; }   // nothing is made of zero thickness
  const p = { shape, size, at: at.map((n) => r3(clamp(n, -1e5, 1e5))), turn, more };
  if (unknown) p.unknown = unknown;
  const material = text(raw.material, TEXT.material); if (material && !isPart) p.material = material;
  const ring = Math.round(num(raw.ring, 0)); if (ring > 1) p.ring = Math.min(ring, LIMITS.copies);
  if (Array.isArray(raw.row)) { const [n, ...step] = raw.row; const c = Math.round(num(n, 0)), s = vec(step, [0, 0, 0]); if (c > 1 && s.some(Boolean)) p.row = [Math.min(c, LIMITS.copies), ...s.map(r3)]; }
  return p;
}

// ---- small geometry: a turn is degrees about x, then y, then z, applied as three.js does for Euler XYZ ----
export function rotate([x, y, z], [a, b, c]) {
  const R = Math.PI / 180; let s, k;
  s = Math.sin(c * R); k = Math.cos(c * R); [x, y] = [x * k - y * s, x * s + y * k];
  s = Math.sin(b * R); k = Math.cos(b * R); [x, z] = [x * k + z * s, -x * s + z * k];
  s = Math.sin(a * R); k = Math.cos(a * R); [y, z] = [y * k - z * s, y * s + z * k];
  return [x, y, z];
}
const corners = ([x, y, z]) => [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => [a * x / 2, b * y / 2, c * z / 2])));
const add = (a, b) => a.map((v, i) => v + b[i]);
/** Where each copy of a piece stands: [{at, turn about y}] */
export function copies(p) {
  if (p.ring) return Array.from({ length: p.ring }, (_, i) => ({ step: [0, 0, 0], spin: 360 * i / p.ring }));
  if (p.row) return Array.from({ length: p.row[0] }, (_, i) => ({ step: p.row.slice(1).map((v) => v * i), spin: 0 }));
  return [{ step: [0, 0, 0], spin: 0 }];
}
const pieceCorners = (p) => { const base = corners(p.size).map((c) => add(rotate(c, p.turn), p.at)); return copies(p).flatMap(({ step, spin }) => base.map((c) => rotate(add(c, step), [0, spin, 0]))); };
/** Box round a part where it stands: [[min,max] x3] */
export const partBox = (p) => box(corners(p.size).map((c) => add(rotate(c, p.turn), p.at)));
export const modelBox = (parts) => { const all = parts.map(partBox); return [0, 1, 2].map((i) => [Math.min(...all.map((b) => b[i][0])), Math.max(...all.map((b) => b[i][1]))]); };
const spans = (b) => b.map(([a, z]) => z - a), middle = (b) => b.map(([a, z]) => (a + z) / 2);

function parsePart(raw, fix) {
  if (!raw || typeof raw !== 'object') return null;
  const name = text(raw.name, TEXT.name) || text(raw.id, TEXT.name); if (!name) return null;
  const many = Array.isArray(raw.pieces) && raw.pieces.length;
  const pieces = (many ? raw.pieces.slice(0, LIMITS.pieces).map((p) => parsePiece(p, false)) : [parsePiece(raw, true)]).filter(Boolean);
  if (!pieces.length) return null;
  if (many && pieces.length < raw.pieces.length) fix.mended++;
  if (pieces.some((p) => p.unknown)) fix.mended++;
  let at = vec(raw.at, [0, 0, 0]).map((n) => clamp(n, -1e5, 1e5)); const turn = vec(raw.turn, [0, 0, 0]).map((a) => r3(a % 360));
  const b = box(pieces.flatMap(pieceCorners));
  if (pieces.some((p) => p.ring)) for (const i of [0, 2]) { const m = Math.max(-b[i][0], b[i][1]); b[i] = [-m, m]; }   // copies turn round the origin, so it stays where it is
  const mid = middle(b);
  if (mid.some((m) => Math.abs(m) > 2e-3)) {   // put the origin in the middle, keep the part where it was
    for (const p of pieces) p.at = p.at.map((v, i) => r3(v - mid[i]));
    at = add(at, rotate(mid, turn));
  }
  const p = { id: text(raw.id, 40), name, does: text(raw.does, TEXT.does), material: text(raw.material, TEXT.material), sure: SURE.includes(raw.sure) ? raw.sure : 'guess',
    pieces, size: spans(b).map(r3), at, turn, out: vec(raw.out, [0, 0, 0]), layer: clamp(Math.round(num(raw.layer, 0)), 0, 40) };
  if (raw.inside) p.inside = text(raw.inside, 40);
  const count = Math.round(num(raw.count, 1)); if (count > 1) p.count = Math.min(count, 999);
  return p;
}

const slug = (s) => s.toLowerCase().replace(/[^\p{L}\d]+/gu, '-').replace(/^-|-$/g, '') || 'part';
function nameThem(parts) {
  const used = new Set(), first = new Map();
  for (const p of parts) { const want = slug(p.id || p.name); let id = want, n = 2; while (used.has(id)) id = `${want}-${n++}`; used.add(id); if (!first.has(want)) first.set(want, id); p.id = id; }
  for (const p of parts) if (p.inside) { const to = first.get(slug(p.inside)); if (to && to !== p.id) p.inside = to; else delete p.inside; }
  const by = new Map(parts.map((p) => [p.id, p]));
  for (const p of parts) { const seen = new Set([p.id]); for (let q = by.get(p.inside); q; q = by.get(q.inside)) if (seen.has(q.id)) { delete p.inside; break; } else seen.add(q.id); }
}
/** A solid block with something inside it would hide it: give the case a wall. */
function hollow(parts) {
  const by = new Map(parts.map((p) => [p.id, p]));
  for (const p of parts) { const q = by.get(p.inside)?.pieces[0]; if (q && ['box', 'cylinder', 'dome', 'cone'].includes(q.shape) && !q.more.wall) q.more.wall = r3(Math.min(...q.size) * 0.06); }
}

/** Gives every part somewhere to go, and pushes parts leaving the same way apart until they no longer overlap. */
export function spread(parts) {
  const b = modelBox(parts), full = Math.max(...spans(b)), gap = full * 0.045, c = middle(b);
  const len = (v) => Math.hypot(...v);
  for (const p of parts) { const l = len(p.out); if (l > full * 4) p.out = p.out.map((v) => v * full * 4 / l); }
  if (parts.filter((p) => len(p.out) > full * 0.02).length < 2) {   // nothing says how it comes apart: along its longest way out from the middle
    for (const p of parts) { const d = middle(partBox(p)).map((v, i) => v - c[i]), i = d.map(Math.abs).indexOf(Math.max(...d.map(Math.abs))); p.out = [0, 0, 0]; if (Math.abs(d[i]) > full * 0.02) p.out[i] = Math.sign(d[i]) * full * 0.5; }
  }
  for (let axis = 0; axis < 3; axis++) for (const way of [1, -1]) {
    const going = parts.filter((p) => Math.sign(p.out[axis]) === way && Math.abs(p.out[axis]) > len(p.out) * 0.9);
    const still = parts.filter((p) => len(p.out) <= full * 0.02);
    const moved = (p) => partBox(p).map(([a, z], i) => [a + p.out[i], z + p.out[i]]);
    const placed = still.map(moved);
    going.sort((p, q) => (middle(moved(p))[axis] - middle(moved(q))[axis]) * way);
    for (const p of going) {
      let m = moved(p);
      const others = [0, 1, 2].filter((i) => i !== axis);
      for (let pass = 0; pass < 6; pass++) {
        const hit = placed.filter((q) => others.every((i) => m[i][0] < q[i][1] - 1e-6 && q[i][0] < m[i][1] - 1e-6) && m[axis][0] < q[axis][1] + gap * 0.98 && q[axis][0] < m[axis][1] + gap * 0.98);
        if (!hit.length) break;
        const push = Math.max(...hit.map((q) => (way > 0 ? q[axis][1] + gap - m[axis][0] : m[axis][1] - q[axis][0] + gap)));
        p.out[axis] += way * push; m = moved(p);
      }
      placed.push(m);
    }
  }
  for (const p of parts) p.out = p.out.map(r3);
}

/** An address that is safe to put in a link, or ''. */
const webAddress = (x) => { try { const u = new URL(String(x)); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href.slice(0, 500) : ''; } catch { return ''; } };
/** Warnings may come as a text, a list, or either of them wrapped in objects. */
const notesIn = (x, depth = 0) => (typeof x === 'string' ? [x] : x && typeof x === 'object' && depth < 3 ? Object.values(x).flatMap((v) => notesIn(v, depth + 1)) : []);
/** 0 to 1, also from 90 or "90%". */
const share = (x) => { const n = num(typeof x === 'string' ? x.replace('%', '') : x, 0.5); return clamp(n > 1 ? n / 100 : n, 0, 1); };

/** The door. Never throws. saved: the model has been through here before, so its places are kept as they are. */
export function parseModel(raw, { saved = false } = {}) {
  if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch { return { kind: 'unusable', why: 'not-json' }; } }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { kind: 'unusable', why: 'not-an-object' };
  if (raw.refuse) return { kind: 'refused', why: raw.refuse === true ? '' : text(raw.refuse, 200) };
  const given = Array.isArray(raw.parts) ? raw.parts : [], fix = { mended: 0 };
  const parts = given.slice(0, 400).map((p) => { try { return parsePart(p, fix); } catch { return null; } }).filter(Boolean).slice(0, LIMITS.maxParts);
  if (parts.length < LIMITS.minParts) return { kind: 'unusable', why: 'too-few-parts' };
  nameThem(parts); hollow(parts);
  const big = Math.max(...parts.flatMap((p) => p.size)), typical = (i) => { const s = parts.map((p) => p.at[i]).sort((a, b) => a - b); return s[s.length >> 1]; };
  for (let i = 0; i < 3; i++) { const m = typical(i); for (const p of parts) p.at[i] = clamp(p.at[i], m - 12 * big, m + 12 * big); }
  const c = middle(modelBox(parts)), off = !saved && c.some((v) => Math.abs(v) > big * 1e-4);
  for (const p of parts) p.at = p.at.map((v, i) => r3(off ? v - c[i] : v));
  if (!saved) spread(parts);
  const layers = [...new Set(parts.map((p) => p.layer))].sort((a, b) => a - b); for (const p of parts) p.layer = layers.indexOf(p.layer);
  const all = [raw.name, raw.summary, ...parts.flatMap((p) => [p.name, p.does])].join(' '), lang = raw.lang === 'bg' || raw.lang === 'en' ? raw.lang : isBulgarian(all) ? 'bg' : 'en';
  const notes = [...new Set(notesIn(raw.safety).map((n) => text(n, TEXT.safety)).filter(Boolean))].slice(0, 20);
  const safety = warnings(notes, [raw.name, raw.summary, raw.how, ...parts.flatMap((p) => [p.name, p.does, p.material, ...p.pieces.map((q) => q.material)])].map((t) => text(t, 4000)).filter(Boolean), lang);
  const model = { name: text(raw.name, TEXT.name) || (lang === 'bg' ? 'Предмет без име' : 'Unnamed Object'), lang, sure: r3(share(raw.sure)), summary: text(raw.summary, TEXT.summary), how: text(raw.how, TEXT.how), parts, safety };
  const sources = (Array.isArray(raw.sources) ? raw.sources : []).map((x) => ({ title: text(x?.title, 120), url: webAddress(x?.url) })).filter((x) => x.url).slice(0, 8); if (sources.length) model.sources = sources;
  const stand = (l) => ({ yaw: num(l.yaw, 32) % 360, pitch: clamp(num(l.pitch, 18), -80, 80) });
  if (raw.look && typeof raw.look === 'object') model.look = { ...stand(raw.look), ...(raw.look.apart && typeof raw.look.apart === 'object' && { apart: stand(raw.look.apart) }), ...(['x', 'y', 'z'].includes(raw.look.cut) && { cut: raw.look.cut }) };
  return { kind: 'model', model, dropped: given.length - parts.length, mended: fix.mended };
}

/** 'seen' and friends in plain words. */
export const SURE_WORDS = { en: { seen: 'Seen', likely: 'Likely', guess: 'Guess' }, bg: { seen: 'Вижда се', likely: 'Вероятно', guess: 'Предположение' } };

/** Parts in the order they come off: first out first. */
export const order = (model) => model.parts.map((p, i) => ({ p, i })).sort((a, b) => a.p.layer - b.p.layer || a.i - b.i).map((x) => x.p);
