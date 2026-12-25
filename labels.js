// Where names go beside a drawing: two columns, in the order of what they point at, never on top of each other. No page in here.

/**
 * Splits points over the left and right column. A point keeps its side until it is clearly past the middle, so names do not flicker while turning.
 * points: [{id, x, y}], before: Map id -> 'left'|'right' from last time.
 */
export function sides(points, width, { before = new Map(), room = Infinity } = {}) {
  const mid = width / 2, slack = width * 0.06, out = new Map();
  for (const p of points) { const was = before.get(p.id); out.set(p.id, was === 'left' && p.x < mid + slack ? 'left' : was === 'right' && p.x > mid - slack ? 'right' : p.x < mid ? 'left' : 'right'); }
  const on = (s) => points.filter((p) => out.get(p.id) === s);
  for (const [full, other] of [['left', 'right'], ['right', 'left']]) {
    const list = on(full).sort((a, b) => Math.abs(a.x - mid) - Math.abs(b.x - mid)), free = () => on(other).length;
    // Uneven columns cross lines less than crowded ones, so names move over only when a column is full or carries far more than its half.
    while (list.length && (list.length > room || list.length > free() + Math.max(4, points.length * 0.4))) { if (free() >= room) break; out.set(list.shift().id, other); }
  }
  return out;
}

/** Heights for one column. wants: [{id, y, h}] with y the wished middle. Returns Map id -> middle, in order, at least `gap` apart, moved as little as possible. */
export function stack(wants, height, { gap = 4, before = new Map() } = {}) {
  const list = [...wants].sort((a, b) => a.y - b.y || (a.id < b.id ? -1 : 1));
  // Two names trade places only when their points are clearly the other way round.
  for (let i = 1; i < list.length; i++) for (let j = i; j > 0; j--) { const a = list[j - 1], b = list[j], pa = before.get(a.id), pb = before.get(b.id); if (pa !== undefined && pb !== undefined && pa > pb && b.y - a.y < 14) [list[j - 1], list[j]] = [b, a]; else break; }
  const total = list.reduce((s, w) => s + w.h, 0), g = list.length > 1 ? Math.max(0, Math.min(gap, (height - total) / (list.length - 1))) : 0;
  const blocks = [];   // neighbours that touch move as one, to the average of what they want
  for (const w of list) {
    let b = { items: [w], h: w.h, top: w.y - w.h / 2, n: 1 };
    b.sum = b.top; blocks.push(b);
    while (blocks.length > 1) { const p = blocks[blocks.length - 2]; b = blocks[blocks.length - 1]; if (p.top + p.h + g <= b.top) break; const shift = p.h + g; p.sum += b.sum - shift * b.n; p.n += b.n; p.items.push(...b.items); p.h += g + b.h; p.top = p.sum / p.n; blocks.pop(); }
  }
  let y = 0; for (const b of blocks) { b.top = Math.max(b.top, y); y = b.top + b.h + g; }
  y = height; for (const b of [...blocks].reverse()) { b.top = Math.min(b.top, y - b.h); y = b.top - g; }
  const out = new Map(); for (const b of blocks) { let t = b.top; for (const w of b.items) { out.set(w.id, t + w.h / 2); t += w.h + g; } }
  return out;
}

/** For small screens: round numbers near their points, pushed apart until none overlap. */
export function scatter(points, r, width, height) {
  const at = points.map((p) => ({ id: p.id, x: Math.min(width - r, Math.max(r, p.x)), y: Math.min(height - r, Math.max(r, p.y)) }));
  for (let pass = 0; pass < 160; pass++) {
    let moved = false;
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
      const a = at[i], b = at[j]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d >= 2 * r + 1.5) continue;
      if (d < 0.01) { dx = Math.cos(i + j * 2.4); dy = Math.sin(i + j * 2.4); d = 1; } const push = (2 * r + 2 - d) / 2; moved = true;
      a.x -= dx / d * push; a.y -= dy / d * push; b.x += dx / d * push; b.y += dy / d * push;
      for (const q of [a, b]) { q.x = Math.min(width - r, Math.max(r, q.x)); q.y = Math.min(height - r, Math.max(r, q.y)); }
    }
    if (!moved) break;
  }
  return new Map(at.map((p) => [p.id, p]));
}
