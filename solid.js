// Closed surfaces made of points and triangles, without any drawing library. Every solid here is watertight with outward faces;
// the cut view depends on it.
const TAU = Math.PI * 2;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** @typedef {{v:number[][], f:number[][], m:string|null}} Solid   m: finish id, or null for the part's own material */
export const solid = (v = [], f = [], m = null) => ({ v, f, m });

export function volume({ v, f }) { let s = 0; for (const [a, b, c] of f) s += dot(v[a], cross(v[b], v[c])); return s / 6; }
/** Turns a solid the right way out if it was built inside out. */
const outward = (s) => { if (volume(s) < 0) for (const t of s.f) t.reverse(); return s; };
const inward = (s) => { outward(s); for (const t of s.f) t.reverse(); return s; };
export const move = (s, [x, y, z]) => { s.v = s.v.map((p) => [p[0] + x, p[1] + y, p[2] + z]); return s; };
export const map = (s, fn, flip = false) => { s.v = s.v.map(fn); if (flip) for (const t of s.f) t.reverse(); return s; };
export const paint = (s, m) => { for (const x of [s].flat()) x.m ??= m; return s; };
/** Lays a solid that stands along y down along x or z. */
export const alongX = (s) => map(s, ([x, y, z]) => [y, -x, z]);
export const alongZ = (s) => map(s, ([x, y, z]) => [x, -z, y]);
export const upsideDown = (s) => map(s, ([x, y, z]) => [x, -y, -z]);
const join = (a, b) => { const n = a.v.length; return solid([...a.v, ...b.v], [...a.f, ...b.f.map((t) => t.map((i) => i + n))], a.m); };

// ---- outlines: closed loops of [x, z], all with the same number of points when they are lofted together ----
export const oval = (rx, rz, n = 48) => Array.from({ length: n }, (_, i) => { const a = TAU * i / n; return [Math.cos(a) * rx, Math.sin(a) * rz]; });
/** Faceted circle whose flat sides touch the full width at the corners; every side is n points long. */
export const facets = (r, sides, n = 48) => { const per = Math.max(1, Math.round(n / sides)); return Array.from({ length: sides * per }, (_, i) => { const k = Math.floor(i / per), t = (i % per) / per, a = TAU * (k + 0.5) / sides, b = TAU * (k + 1.5) / sides; return [(Math.cos(a) * (1 - t) + Math.cos(b) * t) * r, (Math.sin(a) * (1 - t) + Math.sin(b) * t) * r]; }); };
export function roundRect(w, d, r, n = 6) {
  r = Math.min(r, w / 2 - 1e-6, d / 2 - 1e-6); if (!(r > 0)) r = Math.min(w, d) * 1e-3;
  const out = []; for (const [cx, cz, a0] of [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 1], [-w / 2 + r, -d / 2 + r, 2], [w / 2 - r, -d / 2 + r, 3]]) for (let i = 0; i <= n; i++) { const a = (a0 + i / n) * TAU / 4; out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return out;
}
export const ridged = (r, grips, depth) => Array.from({ length: grips * 4 }, (_, i) => { const a = TAU * i / (grips * 4), q = i % 4 < 2 ? r : r - depth; return [Math.cos(a) * q, Math.sin(a) * q]; });

/**
 * Stacks outlines. rings: [{p: loop of [x,z], y}] from start to end. Ends are closed with a flat fan, so end outlines must be star shaped round their middle.
 * loop: joins last ring to first instead (a doughnut or a pipe).
 */
export function loft(rings, { loop = false } = {}) {
  const n = rings[0].p.length, v = [], f = [];
  for (const r of rings) for (const [x, z] of r.p) v.push([x, r.y, z]);
  const k = rings.length;
  for (let j = 0; j < (loop ? k : k - 1); j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n, c = ((j + 1) % k) * n + i, d = ((j + 1) % k) * n + (i + 1) % n; f.push([a, c, b], [b, c, d]); }
  if (!loop) for (const [j, flip] of [[0, false], [k - 1, true]]) {
    const mid = v.length, p = rings[j].p; v.push([p.reduce((s, q) => s + q[0], 0) / n, rings[j].y, p.reduce((s, q) => s + q[1], 0) / n]);
    for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; f.push(flip ? [a, mid, b] : [b, mid, a]); }
  }
  return outward(clean(solid(v, f)));
}
/** Welds equal points and drops triangles that lost their area. */
function clean(s, tol = 1e-7) {
  const at = new Map(), to = [], v = []; const big = Math.max(1e-9, ...s.v.map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2])))), q = big * tol;
  s.v.forEach((p, i) => { const k = p.map((x) => Math.round(x / q)).join(); if (!at.has(k)) { at.set(k, v.length); v.push(p); } to[i] = at.get(k); });
  return solid(v, s.f.map((t) => t.map((i) => to[i])).filter(([a, b, c]) => a !== b && b !== c && a !== c), s.m);
}

/** Turned on a lathe. pts: [radius, y] along the outline. closed: the outline is itself a loop (a ring), otherwise both ends reach the axis. */
export function lathe(pts, { n = 56, closed = false, outline = (r) => oval(r, r, n) } = {}) { return loft(pts.map(([r, y]) => ({ p: outline(Math.max(r, 1e-5)), y })), { loop: closed }); }

/** Rounded corner in profile: quarter turn from [r, y] going in by b. */
const corner = (r, y, b, dy, steps = 3) => Array.from({ length: steps + 1 }, (_, i) => { const a = (i / steps) * TAU / 4; return [r - b + Math.cos(a) * b, y - dy * b + dy * Math.sin(a) * b]; });

/**
 * Straight or tapered body from an outline function of the radius share (1 is the full bottom width).
 * outline(inset): the loop pulled in by that many millimetres. wall: hollow. open: which ends are missing.
 */
export function body({ h, outline, topScale = 1, bevel = 0, wall = 0, open = 'none' }) {
  const thin = Math.min(...outline(0).map((q) => Math.hypot(...q)), ...[0, 1].map((i) => Math.max(...outline(0).map((q) => q[i])))); bevel = Math.min(bevel, thin * 0.7); if (wall) wall = Math.min(wall, thin * 0.8);
  if (wall) { wall = Math.max(wall, h * 0.012, Math.max(...outline(0).map((q) => Math.hypot(...q))) * 0.02); bevel = Math.min(bevel, wall * 2.5); }   // a wall too thin to draw becomes one that can be
  const y0 = -h / 2, y1 = h / 2, b = Math.min(bevel, h / 2.05), sc = (y) => 1 + (topScale - 1) * (y - y0) / h;
  const ring = (inset, y) => ({ p: outline(inset).map(([x, z]) => [x * sc(y), z * sc(y)]), y });
  const side = (way, inset) => b > 0 ? [0, 1, 2, 3].map((i) => { const a = i / 3 * TAU / 4; return ring(inset + b * (1 - Math.cos(a)), (way > 0 ? y1 : y0) - way * b * (1 - Math.sin(a))); }) : [ring(inset, way > 0 ? y1 : y0)];
  const outer = [...side(-1, 0).reverse(), ...side(1, 0)];
  if (!wall) return [loft(outer)];
  if (open === 'both') { const lip = Math.min(b, wall * 0.3); return [loft([ring(lip, y0), ring(0, y0 + lip), ring(0, y1 - lip), ring(lip, y1), ring(wall - lip, y1), ring(wall, y1 - lip), ring(wall, y0 + lip), ring(wall - lip, y0)], { loop: true })]; }
  if (open === 'none') { const inner = inward(loft([ring(wall, y0 + wall), ring(wall, y1 - wall)])); return [join(loft(outer), inner)]; }
  const lip = Math.min(b, wall * 0.35), cup = loft([...side(-1, 0).reverse(), ring(0, y1 - lip), ring(lip, y1), ring(wall - lip, y1), ring(wall, y1 - lip), ring(wall, y0 + wall)]);
  return [open === 'bottom' ? upsideDown(cup) : cup];
}

/** A flat outline pushed up along y, with holes and a small bevel. triangulate(outline, holes) comes from the caller. */
export function extrude(outline, holes, h, bevel, triangulate) {
  const area = (p) => p.reduce((s, [x, z], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * z; }, 0);
  const ccw = (p) => (area(p) < 0 ? [...p].reverse() : p), loops = [ccw(outline), ...holes.map((q) => ccw(q).reverse())];
  const inset = (p, d) => p.map((q, i) => {   // mitred, limited at sharp corners
    const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length], n = (u, w) => { const dx = w[0] - u[0], dz = w[1] - u[1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; };
    const n1 = n(a, q), n2 = n(q, b), mx = n1[0] + n2[0], mz = n1[1] + n2[1], l2 = mx * mx + mz * mz || 1, k = Math.min(2 * d / l2, 1.6 * d); return [q[0] + mx * k, q[1] + mz * k]; });
  const b = Math.min(bevel, h * 0.45), levels = b > 0 ? [[b, -h / 2], [0, -h / 2 + b], [0, h / 2 - b], [b, h / 2]] : [[0, -h / 2], [0, h / 2]];
  const v = [], f = []; const total = loops.reduce((s, p) => s + p.length, 0);
  for (const [d, y] of levels) for (const p of loops) for (const [x, z] of d ? inset(p, d) : p) v.push([x, y, z]);
  let base = 0;
  for (const p of loops) { for (let j = 0; j < levels.length - 1; j++) for (let i = 0; i < p.length; i++) { const a = j * total + base + i, c = j * total + base + (i + 1) % p.length; f.push([a, a + total, c], [c, a + total, c + total]); } base += p.length; }
  const top = (levels.length - 1) * total, tris = triangulate(loops[0], loops.slice(1));
  for (const [a, c, e] of tris) { f.push([a, c, e], [top + a, top + e, top + c]); }
  return outward(solid(v, f));
}

/**
 * A section carried along a path. section: loop of [u, w]; u points along `side`, w across it.
 * side: fixed direction that stays level for flat strips, or null to follow the path without twisting. scale(t): section size along the way.
 */
export function sweep(path, section, { closed = false, side = null, scale = () => 1 } = {}) {
  const k = path.length, n = section.length, v = [], f = []; let u = null;
  for (let j = 0; j < k; j++) {
    const a = path[closed ? (j + k - 1) % k : Math.max(0, j - 1)], b = path[closed ? (j + 1) % k : Math.min(k - 1, j + 1)], t = unit(sub(b, a));
    if (side) u = unit(sub(side, t.map((x) => x * dot(side, t))));
    else { u ??= Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; u = unit(sub(u, t.map((x) => x * dot(u, t)))); }
    const w = cross(t, u), s = scale(k > 1 ? j / (k - 1) : 0), [su, sw] = Array.isArray(s) ? s : [s, s];
    for (const [p, q] of section) v.push([0, 1, 2].map((i) => path[j][i] + u[i] * p * su + w[i] * q * sw));
  }
  for (let j = 0; j < (closed ? k : k - 1); j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n, c = ((j + 1) % k) * n + i, d = ((j + 1) % k) * n + (i + 1) % n; f.push([a, c, b], [b, c, d]); }
  if (!closed) for (const [j, flip] of [[0, false], [k - 1, true]]) { const mid = v.length; v.push([...path[j]]); for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; f.push(flip ? [a, mid, b] : [b, mid, a]); } }
  return outward(solid(v, f));
}
/** Smooth curve through points. */
export function curve(pts, per = 8) {
  if (pts.length < 3) return pts;
  const at = (i) => pts[Math.min(pts.length - 1, Math.max(0, i))], out = [];
  for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < per; s++) { const t = s / per, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; out.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t))); }
  out.push(pts[pts.length - 1]); return out;
}

/** Edges that do not have exactly one face on each side. 0 for a watertight solid. */
export function leaks(s) {
  const c = clean(s, 1e-6), seen = new Map();
  for (const t of c.f) for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3], k = a < b ? `${a},${b}` : `${b},${a}`; seen.set(k, (seen.get(k) || 0) + (a < b ? 1 : -1)); }
  return [...seen.values()].filter(Boolean).length;
}

/** Triangle soup with normals that are smooth across gentle bends and sharp across corners. */
export function shade(solids, { crease = 32 } = {}) {
  const pos = [], nor = [], mat = [], limit = Math.cos(crease * Math.PI / 180);
  for (const raw of solids) {
    const s = clean(raw), fn = s.f.map(([a, b, c]) => cross(sub(s.v[b], s.v[a]), sub(s.v[c], s.v[a]))), fu = fn.map(unit), round = s.v.map(() => []);
    s.f.forEach((t, i) => t.forEach((p) => round[p].push(i)));
    s.f.forEach((t, i) => { for (const p of t) { let n = [0, 0, 0]; for (const j of round[p]) if (dot(fu[i], fu[j]) > limit) n = [n[0] + fn[j][0], n[1] + fn[j][1], n[2] + fn[j][2]]; pos.push(...s.v[p]); nor.push(...unit(n)); mat.push(raw.m); } });
  }
  return { pos, nor, mat };
}
export { corner, outward };
