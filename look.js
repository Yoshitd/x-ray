// Where to stand: the best place to see an object whole, taken apart and cut, for the shape of the screen at hand. No drawing here.
import { partBox } from './model.js';

const RAD = Math.PI / 180;
/** Width and height of everything as seen from a place, straight on. */
export function extent(model, t, { yaw, pitch }) {
  const sy = Math.sin(yaw * RAD), cy = Math.cos(yaw * RAD), sp = Math.sin(pitch * RAD), cp = Math.cos(pitch * RAD), x = [Infinity, -Infinity], y = [Infinity, -Infinity];
  for (const p of model.parts) { const b = partBox(p); for (let c = 0; c < 8; c++) { const q = [0, 1, 2].map((i) => b[i][c >> i & 1] + p.out[i] * t), u = q[0] * cy - q[2] * sy, v = -q[0] * sy * sp + q[1] * cp - q[2] * cy * sp; x[0] = Math.min(x[0], u); x[1] = Math.max(x[1], u); y[0] = Math.min(y[0], v); y[1] = Math.max(y[1], v); } }
  return [x[1] - x[0], y[1] - y[0]];
}
/** aspect: free width divided by free height. */
export function looksFor(model, aspect) {
  const whole = model.look ? { yaw: model.look.yaw, pitch: model.look.pitch } : { yaw: 32, pitch: 18 }, wanted = model.look?.apart ?? whole;
  const size = (l) => { const [w, h] = extent(model, 1, l); return Math.min(aspect / w, 1 / h); };
  let apart = wanted, best = size(wanted) * 1.3;   // the chosen view stays unless another one is clearly larger
  const side = Math.sign(whole.yaw) || 1;
  for (const yaw of [side * 20, side * 34, side * 48, side * 62, -side * 34]) for (const pitch of [16, 28, 42, 56]) { const s = size({ yaw, pitch }) * (pitch > 40 ? 0.92 : 1); if (s > best) { best = s; apart = { yaw, pitch }; } }
  return { whole, apart };
}
/** Facing the cut: a place from which the knife's plane is seen well. */
export const lookAtCut = (axis, whole) => { const s = Math.sign(whole.yaw) || 1; return axis === 'x' ? { yaw: s * 62, pitch: 16 } : axis === 'z' ? { yaw: s * 20, pitch: 15 } : { yaw: whole.yaw, pitch: 48 }; };
