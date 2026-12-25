// The builders behind kinds.js: each turns a size and its options into closed solids. buildPart() joins them into one drawable mesh.
import * as THREE from './lib/three.js';
import { FINISHES, finishOf } from './kinds.js';
import { copies } from './model.js';
import { line as strokes, lineWidth } from './letters.js';
import { solid, move, map, paint, alongX, alongZ, upsideDown, oval, facets, roundRect, ridged, lathe, body, extrude, tray, skin, sweep, curve, corner, shade, outward } from './solid.js';

const TAU = Math.PI * 2;
const V2 = (p) => new THREE.Vector2(p[0], p[1]);
// three's ear clipping wants the outline and holes as given; indexes run over the outline, then each hole.
const triangulate = (outline, holes) => THREE.ShapeUtils.triangulateShape(outline.map(V2), holes.map((h) => h.map(V2)));
const slab = (outline, holes, h, bevel = 0) => extrude(outline, holes, h, bevel, triangulate);
const small = (size) => Math.min(...size);
const squash = (outline, kx, kz) => outline.map(([x, z]) => [x * kx, z * kz]);

/** Outline of a round body that may be faceted, ridged or oval. */
function roundOutline([x, , z], { sides = 0, grip = 0, top = 1 } = {}, n = 56) {
  const wide = Math.max(1, top), r = x / 2 / wide, k = z / x;   // the box holds the widest end
  if (grip >= 3) return (i) => squash(ridged(r - i, Math.round(grip), Math.min(r * 0.05, TAU * r / grip * 0.35)), 1, k);
  if (sides >= 3) return (i) => squash(facets(r - i, Math.round(sides)), 1, k);
  return (i) => oval(Math.max(r - i, 1e-5), Math.max(r * k - i, 1e-5), n);
}
const cyl = (d, h, more = {}) => body({ h, outline: roundOutline([d, h, d], more, more.n), topScale: more.top ?? 1, bevel: more.round ?? Math.min(d, h) * 0.05, wall: more.wall ?? 0, open: more.open ?? 'none' });
const block = (w, h, d, round = Math.min(w, h, d) * 0.08) => body({ h, outline: (i) => roundRect(w - 2 * i, d - 2 * i, Math.max(round - i, 0), 3), bevel: round * 0.8 });
const at = (list, x, y, z) => list.map((s) => move(s, [x, y, z]));
/** A pipe: wall between two radii. */
const pipe = (d, h, wall) => body({ h, outline: roundOutline([d, h, d]), bevel: wall * 0.3, wall, open: 'both' });

function boxSolid([x, y, z], { round, edge, wall = 0, open = 'none' }) {
  const make = (w, h, d) => { const m = Math.min(w, h, d), r = Math.min(round ?? m * 0.07, Math.min(w, d) / 2.02); return body({ h, outline: (i) => roundRect(w - 2 * i, d - 2 * i, Math.max(r - i, 0), r > m * 0.12 ? 7 : 3), bevel: Math.min(edge ?? r * 0.8, m * (edge === undefined ? 0.22 : 0.45)), wall: Math.min(wall, m * 0.45), open: open === 'none' ? 'none' : 'top' }); };
  if (open === 'bottom') return make(x, y, z).map(upsideDown);
  if (open === 'right') return make(y, x, z).map((s) => map(s, ([a, b, c]) => [b, -a, c]));
  if (open === 'left') return make(y, x, z).map((s) => map(s, ([a, b, c]) => [-b, a, c]));
  if (open === 'front') return make(x, z, y).map((s) => map(s, ([a, b, c]) => [a, -c, b]));
  if (open === 'back') return make(x, z, y).map((s) => map(s, ([a, b, c]) => [a, c, -b]));
  return make(x, y, z);
}

function gear([x, h], { teeth = 24, bore, spokes = 0 }) {
  const r = x / 2, n = Math.round(teeth), dt = Math.min(TAU * r / n * 0.62, r * 0.2), root = r - dt, out = [];
  for (let i = 0; i < n; i++) for (const [t, q] of [[0, root], [0.22, root], [0.36, r], [0.64, r], [0.78, root]]) { const a = TAU * (i + t) / n; out.push([Math.cos(a) * q, Math.sin(a) * q]); }
  const b = Math.min(bore ?? x * 0.12, root * 1.2) / 2, holes = b > 0 ? [oval(b, b, 24)] : [], s = Math.round(spokes);
  if (s >= 3) { const hub = Math.max(b * 2, r * 0.2), rim = root - Math.max(dt * 0.8, r * 0.07), arm = r * 0.05; if (rim > hub * 1.3) for (let i = 0; i < s; i++) {
    const w = [], a0 = TAU * i / s, a1 = TAU * (i + 1) / s, steps = 9;
    for (let j = 0; j <= steps; j++) { const p = Math.asin(arm / rim), a = a0 + p + (a1 - a0 - 2 * p) * j / steps; w.push([Math.cos(a) * rim, Math.sin(a) * rim]); }
    for (let j = steps; j >= 0; j--) { const p = Math.asin(Math.min(0.95, arm / hub)), a = a0 + p + (a1 - a0 - 2 * p) * j / steps; w.push([Math.cos(a) * hub, Math.sin(a) * hub]); }
    holes.push(w);
  } }
  return [slab(out, holes, h, Math.min(h * 0.12, dt * 0.2))];
}

/** Screw head at y 0 upward, height h. */
function driveHead(d, h, drive) {
  const r = d / 2, base = h * 0.45;
  if (drive === 'hex') return [move(slab(oval(r, r, 40), [facets(r * 0.55, 6, 6)], h - base, r * 0.06), [0, base + (h - base) / 2, 0]), ...at(cyl(d, base, { n: 40, round: r * 0.04 }), 0, base / 2, 0)];
  const slot = r * 0.13, quarters = drive === 'cross' ? 4 : 2, tops = [];
  for (let q = 0; q < quarters; q++) {
    const a0 = TAU * q / quarters, span = TAU / quarters, g = Math.asin(slot / r), arc = Array.from({ length: 15 }, (_, i) => { const a = a0 + g + (span - 2 * g) * i / 14; return [Math.cos(a) * r, Math.sin(a) * r]; });
    if (quarters === 4) { const a = a0 + span / 2, c = slot * Math.SQRT2; arc.push([Math.cos(a) * c, Math.sin(a) * c]); }
    tops.push(move(slab(arc, [], h - base, r * 0.07), [0, base + (h - base) / 2, 0]));
  }
  return [...at(cyl(d, base, { n: 40, round: r * 0.03 }), 0, base / 2, 0), ...tops];
}
/** Threaded rod from y0 down to y1. */
function thread(d, y0, y1, tip = true) {
  const r = d / 2, len = y0 - y1, turns = Math.min(26, Math.max(3, Math.round(len / (d * 0.22)))), step = len / turns, pts = [[0, y0], [r * 0.86, y0]];
  for (let i = 0; i < turns; i++) { const y = y0 - step * i; pts.push([r * 0.8, y - step * 0.12], [r, y - step * 0.5], [r * 0.8, y - step * 0.88]); }
  pts.push(...(tip ? [[r * 0.62, y1]] : [[r * 0.8, y1]]), [0, y1]);
  return [lathe(pts, { n: 28 })];
}

/** Middle line of a ring: an oval, or from corner > 0 a rounded rectangle whose corners tighten as corner goes to 1. */
function ringPath(rx, rz, square) {
  if (square < 0.05) return oval(rx, rz, 72).map(([x, z]) => [x, 0, z]);
  const r = Math.min(rx, rz) * (1 - square * 0.86), loop = roundRect(2 * rx, 2 * rz, r, 8), out = [];
  loop.forEach(([x, z], i) => { const [a, b] = loop[(i + 1) % loop.length], n = Math.min(12, Math.max(1, Math.round(Math.hypot(a - x, b - z) / (Math.min(rx, rz) * 0.3)))); for (let k = 0; k < n; k++) out.push([x + (a - x) * k / n, 0, z + (b - z) * k / n]); });
  return out;
}
const roundSection = (a, b, n = 16) => Array.from({ length: n }, (_, i) => { const t = TAU * i / n; return [Math.cos(t) * a, Math.sin(t) * b]; });
const flatSection = (a, b, r = Math.min(a, b) * 0.35) => roundRect(2 * a, 2 * b, r, 2);

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 >>> 0) / 4294967296); }

/** Stretches a solid to exactly fill its box. */
const fit = (size, s) => { const b = [0, 1, 2].map((i) => { let a = Infinity, z = -Infinity; for (const p of s.v) { a = Math.min(a, p[i]); z = Math.max(z, p[i]); } return [(a + z) / 2, size[i] / ((z - a) || 1)]; }); return map(s, (p) => p.map((v, i) => (v - b[i][0]) * b[i][1])); };

/** An outline of the person's own points, stretched to the box; smooth: a round line through them. */
function drawn(points, x, z, smooth) {
  let line = points; const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6; if (same(line[0], line.at(-1))) line = line.slice(0, -1);
  if (smooth && line.length > 3) { const k = line.length, round = curve([line[k - 2], line[k - 1], ...line, line[0], line[1]], 5); line = round.slice(10, 10 + 5 * k); }
  const xs = line.map((p) => p[0]), zs = line.map((p) => p[1]), [a, b, c, d] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return line.map(([u, w]) => [((u - a) / ((b - a) || 1) - 0.5) * x, ((w - c) / ((d - c) || 1) - 0.5) * z]);
}

const BUILD = {
  box: boxSolid,
  cylinder: (size, m) => body({ h: size[1], outline: roundOutline(size, m), topScale: m.top ?? 1, bevel: m.round ?? small(size) * 0.06, wall: Math.min(m.wall ?? 0, small(size) * 0.45), open: m.open ?? 'none' }),
  tube: (size, m) => body({ h: size[1], outline: roundOutline(size, m), topScale: m.top ?? 1, bevel: m.round ?? 0.3 * (m.wall ?? size[0] * 0.1), wall: Math.min(m.wall ?? size[0] * 0.1, size[0] * 0.48), open: 'both' }),
  cone: (size, m) => body({ h: size[1], outline: roundOutline(size, m), topScale: Math.max(m.top ?? 0.02, 0.02), bevel: m.wall ? 0 : small(size) * 0.02, wall: Math.min(m.wall ?? 0, size[0] * 0.3), open: m.wall ? 'both' : 'none' }),
  sphere: ([x, y, z]) => { const s = lathe(Array.from({ length: 25 }, (_, i) => { const a = Math.PI * i / 24; return [Math.sin(a) / 2, -Math.cos(a) / 2]; })); return [map(s, ([a, b, c]) => [a * x, b * y, c * z])]; },
  dome: ([x, y, z], { wall = 0 }) => {
    const n = 14, k = z / x, r = x / 2, w = Math.min(wall, r * 0.4, y * 0.4), arc = (rr, h) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * TAU / 4; return [Math.cos(a) * rr, -y / 2 + Math.sin(a) * h]; });
    return [map(lathe(w ? [...arc(r, y), ...arc(r - w, y - w).reverse()] : [[0, -y / 2], ...arc(r, y)]), ([a, b, c]) => [a, b, c * k])];
  },
  plate: ([x, h, z], { holes = [], disc = 0, round, points, smooth = 0 }) => {
    const line = points?.length > 2 ? drawn(points, x, z, smooth) : disc ? oval(x / 2, z / 2, 64) : roundRect(x, z, round ?? Math.min(x, z) * 0.06, 6);
    const inside = ([u, w, d]) => { const r = d / 2 * 1.04; return Array.from({ length: 12 }, (_, i) => [u + Math.cos(i / 12 * TAU) * r, w + Math.sin(i / 12 * TAU) * r]).every((q) => within(q, line)); };
    const kept = []; for (const q of holes) if (inside(q) && kept.every((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) > (o[2] + q[2]) / 2 * 1.04)) kept.push(q);
    return [slab(line, kept.map(([u, w, d]) => oval(d / 2, d / 2, d > Math.min(x, z) * 0.3 ? 56 : 20).map(([a, b]) => [a + u, b + w])), h, Math.min(h * 0.18, Math.min(x, z) * 0.015))];
  },
  ring: ([x, h, z], { thick, flat = 0, corner: sq = 0 }) => {
    const t = Math.min(thick ?? Math.min(x, z) * 0.12, Math.min(x, z) * 0.49) / 2, path = ringPath(x / 2 - t, z / 2 - t, sq);
    return [sweep(path, flat ? flatSection(h / 2, t) : roundSection(h / 2, t), { closed: true, side: [0, 1, 0] })];
  },
  arch: ([w, h, d], { thick, swell = 1, leg = 0, flat = 1 }) => {
    const t = (thick ?? Math.min(w, h) * 0.05), T = t * Math.max(1, swell), rx = w / 2 - t / 2, foot = h * leg, ry = h - foot - T / 2, path = [], n = 44;
    if (foot) path.push([rx, -h / 2, 0], [rx, -h / 2 + foot * 0.5, 0]);
    for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; path.push([Math.cos(a) * rx, -h / 2 + foot + Math.sin(a) * ry, 0]); }
    if (foot) path.push([-rx, -h / 2 + foot * 0.5, 0], [-rx, -h / 2, 0]);
    return [fit([w, h, d], sweep(path, flat ? flatSection(d / 2, t / 2, t * 0.42) : roundSection(d / 2, t / 2), { side: [0, 0, 1], scale: (s) => [1, 1 + (swell - 1) * Math.max(0, Math.sin(Math.PI * s)) ** 0.8] }))];
  },
  form: (size, { sections, wall = 0, open = 'none', straight = 0 }) => {
    const w = Math.min(wall, size[0] * 0.3, size[2] * 0.3, size[1] * 0.4), round = straight || sections.length < 3 ? sections : curve(sections, 5).map(([y, a, b, ...rest], i, all) => [y, Math.max(a, 0.01), Math.max(b, 0.01), rest[0], rest[1], Math.min(1, Math.max(0, rest[2]))]);
    return skin(round.filter((s, i) => !i || s[0] > round[i - 1][0] + 1e-6), { wall: w && Math.max(w, Math.max(...size) * 0.008), open: w ? open : 'none' });
  },
  shell: ([x, h, z], { points, wall, smooth = 0 }) => [tray(points.length > 2 ? drawn(points, x, z, smooth) : roundRect(x, z, Math.min(x, z) * 0.1, 6), h, Math.max(Math.min(wall ?? Math.min(x, z) * 0.05, Math.min(x, z) * 0.2), Math.max(x, z) * 0.006), triangulate)],
  gear,
  spring: ([x, h, z], { turns = 7, wire }) => {
    const w = Math.min(wire ?? x * 0.1, x * 0.4, h / turns), r = x / 2 - w / 2, k = (z / 2 - w / 2) / r, n = Math.round(Math.min(turns * 26, 520));
    const y = (t) => { const e = 0.75 / turns, u = t < e ? 0 : t > 1 - e ? 1 : (t - e) / (1 - 2 * e); return -h / 2 + w / 2 + u * (h - w); };   // both ends lie flat, as on a real compression spring
    return [sweep(Array.from({ length: n + 1 }, (_, i) => { const a = TAU * turns * i / n; return [Math.cos(a) * r, y(i / n), Math.sin(a) * r * k]; }), roundSection(w / 2, w / 2, 10), { side: [0, 1, 0] })];
  },
  spiral: ([x, h, z], { turns = 5, wire }) => {
    const R = x / 2, w = Math.min(wire ?? R / turns * 0.28, R / turns * 0.6), n = Math.round(Math.min(turns * 40, 400)), r0 = R * 0.14;
    return [fit([x, h, z], sweep(Array.from({ length: n + 1 }, (_, i) => { const a = TAU * turns * i / n, r = r0 + (R - w / 2 - r0) * i / n; return [Math.cos(a) * r, 0, Math.sin(a) * r * z / x]; }), flatSection(h / 2, w / 2, w * 0.1), { side: [0, 1, 0] }))];
  },
  screw: ([x, h], { drive = 'slot', head = 0.25, shank = 0.55 }) => { const hh = h * head; return [...at(driveHead(x, hh, drive), 0, h / 2 - hh, 0), ...thread(x * shank, h / 2 - hh * 0.9, -h / 2)]; },
  bolt: ([x, h], { nut: withNut = 1 }) => {
    const hh = Math.min(h * 0.3, x * 0.42), d = x * 0.55, out = [...at(body({ h: hh, outline: (i) => facets(x / 2 - i, 6), bevel: hh * 0.1 }), 0, h / 2 - hh / 2, 0), ...at(cyl(d, h * 0.3), 0, h / 2 - hh - h * 0.13, 0), ...thread(d, h / 2 - hh - h * 0.25, -h / 2)];
    if (withNut) out.push(...at(BUILD.nut([x, hh, x], { bore: d * 0.9 }), 0, -h / 2 + hh * 1.1, 0));
    return out;
  },
  nut: ([x, h], { bore }) => { const b = Math.min(bore ?? x * 0.5, x * 0.8) / 2, line = (i) => facets(x / 2 - i, 6, 48), hole = oval(b, b, 48).map((p, i, all) => all[(i + 4) % 48]); const e = h * 0.12;
    return [loftLoop([[line(e), -h / 2], [line(0), -h / 2 + e], [line(0), h / 2 - e], [line(e), h / 2], [hole, h / 2], [hole, -h / 2]])]; },
  lens: ([x, h], { front = 0.7, back = 0.5 }) => {
    const r = x / 2, up = Math.max(front, 0), dn = Math.max(back, 0), s = h / (1 + up + dn), y0 = -h / 2 + dn * s, y1 = h / 2 - up * s, n = 10, arc = (b) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [r * t, b * s * (1 - t * t) * (b < 0 ? 0.42 : 1)]; });
    return [lathe([...arc(back).map(([a, b]) => [a, y0 - b]), ...arc(front).map(([a, b]) => [a, y1 + b]).reverse()])];
  },
  board: ([x, h, z], { chips = 5, disc = 0 }) => {
    const t = Math.min(h * 0.35, small([x, z]) * 0.06), y = -h / 2 + t / 2, top = -h / 2 + t, rand = rng(Math.round(x * 131 + z * 17 + chips * 7)), out = [], room = h - t;
    const m = Math.min(x, z), hole = m * 0.06, hx = x / 2 - hole * 1.3, hz = z / 2 - hole * 1.3, holes = disc ? [] : [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]].map(([a, b]) => oval(hole / 2, hole / 2, 14).map(([u, w]) => [u + a, w + b]));
    out.push(...paint([move(slab(disc ? oval(x / 2, z / 2, 56) : roundRect(x, z, m * 0.04), holes, t, t * 0.1), [0, y, 0])], 'board'));
    const taken = [], free = (cx, cz, w, d) => Math.abs(cx) + w / 2 < x * 0.45 && Math.abs(cz) + d / 2 < z * 0.45 && (!disc || Math.hypot(cx / x, cz / z) + Math.max(w / x, d / z) / 2 < 0.44) && taken.every((q) => Math.abs(q[0] - cx) > (q[2] + w) / 2 + m * 0.02 || Math.abs(q[1] - cz) > (q[3] + d) / 2 + m * 0.02);
    const put = (w, d, make) => { for (let i = 0; i < 40; i++) { const cx = (rand() - 0.5) * x * 0.9, cz = (rand() - 0.5) * z * 0.9; if (free(cx, cz, w, d)) { taken.push([cx, cz, w, d]); out.push(...at(make(), cx, top, cz)); return; } } };
    for (let i = 0; i < chips; i++) { const w = m * (i ? 0.13 + rand() * 0.14 : 0.36), d = i ? w * (0.7 + rand() * 0.6) : w, ch = room * (i ? 0.3 : 0.42);
      put(w * 1.3, d * 1.3, () => { const pins = 3 + Math.round(4 * w / m * 3), res = [...paint(at(block(w, ch, d, ch * 0.12), 0, ch / 2 + room * 0.03, 0), 'dark')]; for (let p = 0; p < pins; p++) for (const s of [-1, 1]) res.push(...paint(at(block(w / pins * 0.45, ch * 0.4, d * 0.16, 0), -w / 2 + w * (p + 0.5) / pins, ch * 0.2, s * (d / 2 + d * 0.06)), 'steel')); return res; }); }
    for (let i = 0; i < Math.ceil(chips / 2); i++) { const d = Math.min(m * 0.12, room * 0.9); put(d, d, () => paint(at(cyl(d, room * 0.98, { round: d * 0.08, n: 28 }), 0, room * 0.49, 0), 'steel')); }
    for (let i = 0; i < chips * 2; i++) { const w = m * 0.05; put(w * 1.5, w, () => [...paint(at(block(w, room * 0.14, w * 0.8, 0), 0, room * 0.07, 0), 'light'), ...paint([...at(block(w * 0.35, room * 0.16, w * 0.85, 0), -w * 0.55, room * 0.08, 0), ...at(block(w * 0.35, room * 0.16, w * 0.85, 0), w * 0.55, room * 0.08, 0)], 'steel')]); }
    return out;
  },
  battery: ([x, h, z]) => {
    if (h > Math.max(x, z) * 0.9 && Math.abs(x - z) < x * 0.3) { const nub = h * 0.04, H = h - nub, r = x / 2; return [
      ...paint(at(cyl(x, H * 0.7, { round: r * 0.04 }), 0, -h / 2 + H * 0.36, 0), 'dark'), ...paint(at(cyl(x * 0.985, H * 0.27, { round: r * 0.05 }), 0, -h / 2 + H * 0.845, 0), 'brass'), ...paint([...at(cyl(x * 0.9, H * 0.02, { round: 0 }), 0, -h / 2 + H * 0.01, 0), ...at(cyl(x * 0.36, nub * 1.4, { round: r * 0.05 }), 0, h / 2 - nub * 0.7, 0)], 'steel')].map((s) => map(s, ([a, b, c]) => [a, b, c * z / x])); }
    const tab = z * 0.1, d = z - tab, m = Math.min(x, d);
    return [...paint(at(block(x, h, d, Math.min(h * 0.45, m * 0.08)), 0, 0, tab / 2), 'steel'), ...paint(at(block(x * 0.94, h * 0.7, tab * 1.1, h * 0.05), 0, 0, -z / 2 + tab * 0.75), 'brass'), ...paint([-1, 1].flatMap((s) => at(block(x * 0.09, h * 0.3, tab * 0.7, 0), s * x * 0.14, 0, -z / 2 + tab * 0.35)), 'steel')];
  },
  motor: ([x, h, z], { shaft = 0.28 }) => {
    const H = h * (1 - shaft), k = z / x, y = -h / 2, r = x / 2, flat = (s) => map(s, ([a, b, c]) => [a, b, c * k]);
    return [...paint(at(cyl(x, H * 0.78, { round: r * 0.1 }), 0, y + H * 0.55, 0).map(flat), 'steel'), ...paint(at(cyl(x * 0.93, H * 0.2, { round: r * 0.05 }), 0, y + H * 0.1, 0).map(flat), 'light'), ...paint(at(cyl(x * 0.36, H * 0.09, { round: r * 0.03 }), 0, y + H * 0.955, 0).map(flat), 'steel'),
      ...paint(at(cyl(x * 0.1, h * shaft + H * 0.1, { round: r * 0.02, n: 24 }), 0, h / 2 - (h * shaft + H * 0.1) / 2, 0).map(flat), 'steel')];
  },
  wire: (size, { points, thick, width = 0, taper = 1, straight = 0 }) => [sweep(straight ? points : curve(points, points.length > 20 ? 3 : 8), width ? flatSection(width / 2, thick / 2, thick * 0.42) : roundSection(thick / 2, thick / 2, 14), { scale: (t) => [1 - (1 - taper) * t, width ? 1 : 1 - (1 - taper) * t] })],
  bottle: (size, { points, wall = 0, sides = 0, smooth = 0 }) => {
    let p = points[0][1] > points[points.length - 1][1] ? [...points].reverse() : points; if (smooth) p = curve(p, 6);
    const w = Math.min(wall, size[0] * 0.3), outline = (r) => (sides >= 3 ? facets(r, Math.round(sides)) : oval(r, r, 60)), line = [[0, p[0][1]], ...p];
    if (w) line.push(...[...p].reverse().map(([r, y]) => [Math.max(r - w, 0), Math.max(y, p[0][1] + w)])); line.push([0, w ? p[0][1] + w : p[p.length - 1][1]]);
    return [lathe(line, { outline })];
  },
  text: ([x, h, z], { text, round = 0, thick }) => {
    const words = round ? text.split(' ') : [text], out = [], lay = (word, cx, cz, high, wide) => {
      const k = high / 6, w = lineWidth(word), kx = Math.min(k, wide / w), t = Math.min(thick ?? Math.min(k, kx * 1.2) * 0.78, high * 0.3);
      for (const s of strokes(word)) out.push(sweep(s.map(([a, b]) => [cx + (a - (w) / 2) * kx, 0, cz - (b - 3) * k]), flatSection(h / 2, t / 2, Math.min(h, t) * 0.12), { side: [0, 1, 0] }));
    };
    if (round) { const high = Math.min(x, z) * Math.min(0.15, 1.9 / words.length), rx = x / 2 - high * 0.62, rz = z / 2 - high * 0.55; words.forEach((w, i) => { const a = TAU * i / words.length; lay(w, Math.sin(a) * rx, -Math.cos(a) * rz, high, high * 1.24); }); } else lay(text, 0, 0, z * 0.9, x * 0.97);
    const over = (i, full) => Math.max(1, out.reduce((m, s) => s.v.reduce((n, p) => Math.max(n, Math.abs(p[i])), m), 0) / (full / 2)), kx = over(0, x), kz = over(2, z);   // thick strokes stay in the box
    return out.length ? out.map((s) => map(s, ([a, b, c]) => [a / kx, b, c / kz])) : plainBox([x, h, z]);
  },
  speaker: ([x, h, z]) => {
    const r = x / 2, top = h / 2, k = z / x, deep = h * 0.52, sq = (s) => map(s, ([a, b, c]) => [a, b, c * k]), arc = Array.from({ length: 9 }, (_, i) => { const a = Math.PI * i / 8; return [r * 0.8 + Math.cos(a) * r * 0.09, top - h * 0.1 + Math.sin(a) * h * 0.09]; });
    return [
      ...paint([lathe([[r, top - h * 0.12], [r, top - h * 0.03], [r * 0.9, top - h * 0.03], [r * 0.88, top - h * 0.12], [r * 0.42, top - h * 0.6], [r * 0.47, top - h * 0.66]], { closed: true })], 'steel'),
      ...paint([lathe([...arc, [r * 0.7, top - h * 0.14], [r * 0.9, top - h * 0.14]], { closed: true })], 'leather'),
      ...paint([lathe([[r * 0.73, top - h * 0.08], [r * 0.24, top - deep], [r * 0.2, top - deep], [r * 0.2, top - deep - h * 0.05], [r * 0.26, top - deep - h * 0.05], [r * 0.74, top - h * 0.12]], { closed: true })], 'cloth'),
      ...paint(at(BUILD.dome([r * 0.56, h * 0.16, r * 0.56], {}), 0, top - deep + h * 0.12, 0), 'dark'),
      ...paint(at(cyl(r * 1.0, h * 0.09), 0, top - h * 0.68, 0), 'steel'), ...paint(at(cyl(r * 1.12, h * 0.17), 0, top - h * 0.81, 0), 'dark'), ...paint(at(cyl(r * 1.0, h * 0.1), 0, -h / 2 + h * 0.05, 0), 'steel'),
    ].map(sq);
  },
  keys: ([x, h, z], { cols = 12, rows = 4 }) => {
    const c = Math.round(cols), n = Math.round(rows), out = paint(at(block(x, h * 0.4, z, Math.min(h * 0.18, z * 0.04)), 0, -h * 0.3, 0), 'steel'), w = x * 0.96 / c, d = z * 0.94 / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < c; i++) { const wide = j === n - 1 && c > 6 && i >= Math.floor(c * 0.3) && i < Math.floor(c * 0.3) + 4; if (wide && i > Math.floor(c * 0.3)) continue; const span = wide ? 4 : 1;
      out.push(...at(body({ h: h * 0.62, outline: (q) => roundRect(w * span - w * 0.14 - 2 * q, d * 0.86 - 2 * q, Math.min(w, d) * 0.1, 2), topScale: 0.86, bevel: h * 0.05 }), -x * 0.48 + w * (i + span / 2), h * 0.19, -z * 0.47 + d * (j + 0.5))); }
    return out;
  },
  hinge: ([x, h, z]) => {
    const t = Math.min(h * 0.3, z * 0.12), leaf = z / 2, out = [], r = Math.min(h, z * 0.3), y = -h / 2 + t / 2, hole = Math.min(x, z) * 0.1;
    for (const s of [-1, 1]) { const holes = [-0.32, 0, 0.32].map((k) => oval(hole / 2, hole / 2, 16).map(([a, b]) => [a + x * k, b + leaf * 0.1])); out.push(move(slab(roundRect(x, leaf * 0.94, leaf * 0.1), holes, t, t * 0.12), [0, y, s * leaf * 0.53])); }
    for (let i = 0; i < 5; i++) out.push(...at(cyl(r, x / 5 * 0.95, { round: r * 0.05, n: 28 }).map(alongX), x * (i / 5 - 0.4), h / 2 - r / 2, 0));
    out.push(...at(cyl(r * 0.45, x, { n: 20 }).map(alongX), 0, h / 2 - r / 2, 0));
    return out;
  },
};
const loftLoop = (rings) => { const n = rings[0][0].length, v = rings.flatMap(([p, y]) => p.map(([x, z]) => [x, y, z])), f = [], k = rings.length; for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n, c = ((j + 1) % k) * n + i, d = ((j + 1) % k) * n + (i + 1) % n; f.push([a, c, b], [b, c, d]); } return outward(solid(v, f)); };
const within = ([x, z], loop) => { let on = false; for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) { const [a, b] = loop[i], [c, d] = loop[j]; if ((b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a) on = !on; } return on; };

export const BUILDERS = Object.keys(BUILD);
export const buildShape = (shape, size, more = {}) => BUILD[shape](size, more).flat();

const finishIndex = new Map(FINISHES.map((f, i) => [f.id, i]));
const M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
export const matrixOf = (at, turn) => new THREE.Matrix4().compose(new THREE.Vector3(...at), Q.setFromEuler(E.set(...turn.map((a) => a * Math.PI / 180), 'XYZ')), ONE);

// Shapes made on a lathe: their flat faces catch the light in rays.
const turned = (p) => ['cylinder', 'tube', 'cone', 'gear', 'bottle', 'lens'].includes(p.shape) && !(p.more.sides >= 3) || p.shape === 'plate' && p.more.disc >= 0.5;

/** Triangles. raw: how much may be shaped at all for one object before the rest becomes plain blocks. */
export const LIMIT = { part: 60000, object: 420000, raw: 600000 };
const plainBox = (size) => body({ h: size[1], outline: () => roundRect(size[0], size[2], Math.min(size[0], size[2]) * 0.02, 1) });
const count = (solids) => solids.reduce((n, s) => n + s.f.length, 0);
/** A shape that comes out broken is drawn as a block of its size. */
function shaped(p, budget) {
  const key = JSON.stringify([p.shape, p.size, p.more]), known = budget.made.get(key); if (known) return known;
  if (budget.raw <= 0) return { solids: plainBox(p.size), less: true };
  let got; try { const solids = buildShape(p.shape, p.size, p.more); if (!solids.length || !solids.every((s) => s.f.length && s.v.every((q) => q.every(Number.isFinite)))) throw new Error('not a solid'); got = { solids, less: false }; } catch (e) { console.warn(`${p.shape} as a block:`, e.message); got = { solids: plainBox(p.size), less: true }; }
  budget.raw -= count(got.solids); budget.made.set(key, got); return got;
}
const freshBudget = () => ({ raw: LIMIT.raw, made: new Map() });
/** Chosen evenly, so a ring with fewer copies is still a ring. */
const some = (list, n) => (n >= list.length ? list : Array.from({ length: n }, (_, i) => list[Math.floor(i * list.length / n)]));

/** What a part is made of, kept under `cap` triangles: first fewer copies, then plain blocks, largest saving first. */
function plan(part, cap, budget) {
  const rows = part.pieces.map((p) => { const { solids, less } = shaped(p, budget); return { p, solids, less, at: copies(p), n: count(solids) }; }), total = () => rows.reduce((s, r) => s + r.n * r.at.length, 0); let less = rows.some((r) => r.less);
  if (total() > cap) { less = true; const once = rows.reduce((s, r) => s + r.n, 0), k = Math.max(0, (cap - once) / Math.max(1, total() - once)); for (const r of rows) r.at = some(r.at, 1 + Math.floor((r.at.length - 1) * k)); }
  for (const r of [...rows].sort((a, b) => b.n - a.n)) { if (total() <= cap) break; r.solids = plainBox(r.p.size); r.n = count(r.solids); }
  return { rows, less, total: total() };
}
function mesh(part, rows) {
  const own = finishOf(part.material), done = new Map(), step1 = new THREE.Matrix4(); for (const { solids } of rows) if (!done.has(solids)) done.set(solids, shade(solids));
  const corners = rows.reduce((n, r) => n + done.get(r.solids).pos.length / 3 * r.at.length, 0), pos = new Float32Array(corners * 3), nor = new Float32Array(corners * 3), mat = new Float32Array(corners), loc = new Float32Array(corners * 4); let w = 0;
  for (const { p, solids, at } of rows) {
    const { pos: a, nor: b, mat: c } = done.get(solids), base = matrixOf(p.at, p.turn), mine = p.material ? finishOf(p.material) : own, spun = turned(p), folds = p.shape === 'ring' || p.shape === 'arch' ? -1 : 0;
    for (const { step, spin } of at) {
      const e = M.makeRotationY(spin * Math.PI / 180).multiply(step1.makeTranslation(...step)).multiply(base).elements; let m = w;
      for (let i = 0; i < a.length; i += 3, w++) {
        const x = a[i], y = a[i + 1], z = a[i + 2], u = b[i], v = b[i + 1], t = b[i + 2], nx = e[0] * u + e[4] * v + e[8] * t, ny = e[1] * u + e[5] * v + e[9] * t, nz = e[2] * u + e[6] * v + e[10] * t, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
        pos[3 * w] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[3 * w + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[3 * w + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; nor[3 * w] = nx * l; nor[3 * w + 1] = ny * l; nor[3 * w + 2] = nz * l;
        loc[4 * w] = x; loc[4 * w + 1] = y; loc[4 * w + 2] = z; loc[4 * w + 3] = spun ? Math.abs(v) : folds;
      }
      for (const [id, n] of c) { mat.fill(id === null ? mine : finishIndex.get(id), m, m + n); m += n; }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aLoc', new THREE.BufferAttribute(loc, 4)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 1));
  // Its box and the ball round it, in one go over the plain numbers.
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = pos[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const mid = lo.map((v, k) => (v + hi[k]) / 2); let far = 0; for (let i = 0; i < pos.length; i += 3) { const a = pos[i] - mid[0], b = pos[i + 1] - mid[1], c = pos[i + 2] - mid[2], d = a * a + b * b + c * c; if (d > far) far = d; }
  g.boundingBox = new THREE.Box3(new THREE.Vector3(...lo), new THREE.Vector3(...hi)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...mid), Math.sqrt(far));
  if (!(g.boundingSphere.radius > 0) || !Number.isFinite(g.boundingSphere.radius)) throw new Error(`${part.id} has no shape`);
  return g;
}

/**
 * One part as a single mesh in its own axes. aMat: finish number of every corner.
 * aLoc: place in the piece's own axes, and how much the corner faces along a lathe axis (-1: a cushion, creased across).
 */
export const buildPart = (part) => mesh(part, plan(part, LIMIT.part, freshBudget()).rows);

let last = null;   // checking, drawing and the small picture ask for the same model one after another
/** Every part of a model, in order, within the limits. simpler: ids of parts that lost detail to them. Throws when a part has no shape at all. */
export function buildModel(model) {
  if (last?.model === model) return last.built;
  const budget = freshBudget(), sizes = model.parts.map((p) => plan(p, LIMIT.part, budget).total); let cap = LIMIT.part;
  while (sizes.reduce((s, n) => s + Math.min(n, cap), 0) > LIMIT.object && cap > 600) cap *= 0.8;
  const simpler = [], parts = model.parts.map((p) => { const { rows, less } = plan(p, cap, budget); if (less) simpler.push(p.id); return mesh(p, rows); });
  last = { model, built: { parts, simpler } }; return last.built;
}
/** Can it be drawn at all? */
export function drawable(model) { try { buildModel(model); return true; } catch (e) { console.warn('cannot be drawn', e); return false; } }
export { corner, alongZ };
