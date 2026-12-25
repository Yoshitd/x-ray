// What arithmetic can find wrong with a drawing before anyone looks at it. Each finding is one plain sentence with numbers, written for Claude to act on.
import { copies, modelBox, partBox, rotate } from './model.js';

/** @typedef {{weight:number, part:string, text:string}} Finding   weight: 3 plainly wrong, 1 worth a look */

const AXES = ['x', 'y', 'z'], sum = (a, b) => a.map((v, i) => v + b[i]), span = ([a, z]) => z - a, mm = (v) => `${Math.round(v * 10) / 10} mm`;
const reach = (points) => [0, 1, 2].map((i) => [Math.min(...points.map((p) => p[i])), Math.max(...points.map((p) => p[i]))]);
const corners = ([x, y, z]) => [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => [a * x / 2, b * y / 2, c * z / 2])));
const overlap = (a, b) => a.reduce((v, [lo, hi], i) => v * Math.max(0, Math.min(hi, b[i][1]) - Math.max(lo, b[i][0])), 1), volume = (b) => b.reduce((v, s) => v * span(s), 1);
/** How far two boxes are apart, 0 when they touch. */
const gap = (a, b) => Math.hypot(...a.map(([lo, hi], i) => Math.max(0, lo - b[i][1], b[i][0] - hi)));
/** The box of every copy of every piece, where it stands in the object. */
const pieceBoxes = (part) => part.pieces.flatMap((p) => copies(p).map(({ step, spin }) => reach(corners(p.size).map((c) => sum(rotate(rotate(sum(sum(rotate(c, p.turn), p.at), step), [0, spin, 0]), part.turn), part.at)))));
const isHollow = (part) => part.pieces.some((p) => p.more.wall || ['tube', 'shell', 'ring', 'arch', 'spring', 'wire', 'speaker', 'nut', 'bolt', 'screw', 'text'].includes(p.shape));
const OPEN = { top: [1, 1], bottom: [1, -1], right: [0, 1], left: [0, -1], front: [2, 1], back: [2, -1] };
/** Can something leave this part along `way` without going through it? True when that is not known. */
function lets(part, way) {
  const p = part.pieces[0]; if (part.pieces.length > 3 || part.turn.some(Boolean) || p.turn.some(Boolean)) return true;
  if (['tube', 'ring', 'shell', 'wire', 'spring', 'arch', 'plate'].includes(p.shape)) return p.shape === 'plate' ? true : Math.abs(way[1]) > 0.7;
  const open = p.more.open ?? 'none'; if (!p.more.wall) return true; if (open === 'none') return false; if (open === 'both') return Math.abs(way[1]) > 0.7;
  const [axis, sign] = OPEN[open]; return way[axis] * sign > 0.7;
}

/**
 * @param model   what parseModel gave
 * @param plan    what Claude noted before it built: {size?:[x,y,z] in mm, parts?:[{id, name}]}
 * @param mended  how many shapes the parser had to replace
 * @returns {Finding[]}
 */
export function findFaults(model, plan = {}, { mended = 0, dropped = 0 } = {}) {
  const out = [], say = (weight, part, text) => out.push({ weight, part: part?.id ?? '', text }), { parts } = model, by = new Map(parts.map((p) => [p.id, p])), box = new Map(parts.map((p) => [p.id, partBox(p)])), all = modelBox(parts), full = Math.max(...all.map(span));
  const holds = (p, q) => { for (let c = by.get(p.inside); c; c = by.get(c.inside)) if (c === q) return true; return false; };
  if (dropped) say(3, null, `${dropped} parts could not be read and were left out.`);
  for (const p of parts) for (const q of p.pieces) if (q.unknown) { say(3, p, `${p.id}: a piece became a plain box, because "${q.unknown}" is not a shape that can be built.`); break; }

  for (const p of parts) {
    const c = by.get(p.inside); if (!c) continue; const a = box.get(p.id), b = box.get(c.id);
    const worst = AXES.map((x, i) => ({ x, way: [0, 1, 2].map((k) => (k !== i ? 0 : a[i][1] - b[i][1] > b[i][0] - a[i][0] ? 1 : -1)), over: Math.max(b[i][0] - a[i][0], a[i][1] - b[i][1]) / (span(b[i]) || 1), by: Math.max(b[i][0] - a[i][0], a[i][1] - b[i][1]) })).sort((m, n) => n.over - m.over)[0];
    if (p.count > 1 && worst.over > 0.5) continue;   // one of several that sit in several holders
    if (worst.over > 0.04) say(worst.over > 0.15 && !lets(c, worst.way) ? 3 : 1, p, `${p.id} is said to be inside ${c.id} but sticks out of it by ${mm(worst.by)} along ${worst.x}. That is right only if it does so in life.`);
    const l = Math.hypot(...p.out); if (l > full * 0.02 && p.layer < c.layer && !lets(c, p.out.map((v) => v / l))) say(3, p, `${p.id} leaves in layer ${p.layer} through the closed wall of ${c.id}, which leaves only in layer ${c.layer}.`);
  }
  const boxes = new Map(parts.map((p) => [p.id, pieceBoxes(p)]));
  for (const p of parts) {   // nothing hangs in the air
    const near = Math.min(...parts.filter((q) => q !== p).map((q) => Math.min(...boxes.get(q.id).flatMap((b) => boxes.get(p.id).map((a) => gap(a, b))))));
    if (near > full * 0.02) say(3, p, `${p.id} touches nothing: the nearest part is ${mm(near)} away.`);
  }
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const [p, q] = [parts[i], parts[j]]; if (holds(p, q) || holds(q, p)) continue; const [small, big] = volume(box.get(p.id)) < volume(box.get(q.id)) ? [p, q] : [q, p]; if (isHollow(big) || isHollow(small)) continue;
    const own = boxes.get(small.id), v = own.reduce((s, b) => s + volume(b), 0), hit = own.reduce((s, b) => s + Math.max(0, ...boxes.get(big.id).map((c) => overlap(b, c))), 0);
    if (v > 0 && hit / v > 0.6) say(1, small, `${small.id} sits almost wholly in the solid body of ${big.id}. Either move it, or say that it is inside and make ${big.id} hollow.`);
  }
  if (plan.size?.length === 3 && plan.size.every((v) => v > 0)) {   // measured against the middle one of the three, so that one wrong side does not blame the others
    const have = all.map(span), k = have.map((v, i) => v / plan.size[i]).sort((a, b) => a - b)[1];
    AXES.forEach((x, i) => { const d = have[i] / (plan.size[i] * k); if (d > 1.12 || d < 0.88) say(d > 1.3 || d < 0.7 ? 3 : 1, null, `The whole drawing is ${mm(have[i])} along ${x}. By its other sides and the noted size it should be about ${mm(plan.size[i] * k)}.`); });
  }
  const words = (t) => String(t).toLowerCase().split(/[^\p{L}\d]+/u).filter((w) => w.length > 2).map((w) => w.replace(/e?s$/, '')), drawn = parts.map((p) => words(`${p.id} ${p.name}`).join(' ')).join(' ');   // split or renamed parts still count
  const missing = (plan.parts ?? []).filter((w) => w?.id && !by.has(w.id) && !words(w.name ?? '').some((t) => drawn.includes(t))); if (missing.length) say(missing.length > 2 ? 3 : 1, null, `Planned, but nothing with that name is drawn: ${missing.map((w) => w.name || w.id).slice(0, 12).join(', ')}.`);
  const outer = parts.filter((p) => p.sure === 'seen').sort((a, b) => volume(box.get(b.id)) - volume(box.get(a.id)))[0];
  if (outer && outer.pieces.length === 1 && ['box', 'cylinder'].includes(outer.pieces[0].shape) && parts.length > 5) say(1, outer, `${outer.id} is the largest part you can see and it is one plain ${outer.pieces[0].shape}. Look at the photo for its real outline and details.`);
  if (mended > 2) say(1, null, `${mended} shapes had to be mended.`);
  return out.sort((a, b) => b.weight - a.weight);
}
export const weigh = (faults) => faults.reduce((n, f) => n + f.weight, 0);
