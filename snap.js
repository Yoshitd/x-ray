// One picture that shows a drawing from all the sides that matter, for Claude to compare with the photo. Nobody else sees it.
import { createStage, canDraw } from './stage.js';
import { inks } from './show.js';
import { looksFor, lookAtCut } from './look.js';
import { order } from './model.js';

const W = 700, H = 525;
/** What each quarter of the picture shows, in the order they are drawn. */
export const PANELS = ['A: as in the photo', 'B: from the other side', 'C: taken apart, parts numbered', 'D: cut open'];
/** The number each part carries in panel C. */
export const numbered = (model) => new Map(order(model).map((p, i) => [p.id, i + 1]));

/** Resolves a JPEG, or null where nothing can be drawn. */
export async function snapshot(model) {
  if (!canDraw()) return null;
  const canvas = document.createElement('canvas'), stage = createStage(canvas), colours = inks(), page = Object.assign(document.createElement('canvas'), { width: W * 2, height: H * 2 }), g = page.getContext('2d');
  try {
    stage.colours(colours); stage.dots(3); stage.resize(W, H, { padX: 26, padY: 34 }); stage.setModel(model);
    g.fillStyle = colours.paper; g.fillRect(0, 0, W * 2, H * 2); g.font = '600 20px sans-serif'; g.textBaseline = 'middle';
    const { whole, apart } = looksFor(model, W / H), cut = model.look?.cut ?? 'x', still = { explode: 0, cut: null, selected: null, alone: null, zoom: 1, pan: [0, 0] };
    const views = [{ ...still, ...whole }, { ...still, yaw: whole.yaw + 180, pitch: whole.pitch }, { ...still, ...apart, explode: 1 }, { ...still, ...lookAtCut(cut, whole), cut: { axis: cut, at: 0.5 } }];
    views.forEach((view, i) => {
      const x = i % 2 * W, y = (i >> 1) * H; stage.render(view, 1); g.drawImage(canvas, x, y, W, H);
      const seen = i === 2 ? stage.survey() : null;
      if (seen) for (const [id, n] of numbered(model)) { const at = seen.get(id)?.at, p = at && stage.place(id, at); if (!p) continue; g.fillStyle = '#fff'; g.beginPath(); g.arc(x + p.x, y + p.y, 14, 0, 7); g.fill(); g.strokeStyle = g.fillStyle = '#c00030'; g.lineWidth = 2; g.stroke(); g.textAlign = 'center'; g.fillText(String(n), x + p.x, y + p.y + 1); }
      g.textAlign = 'left'; g.fillStyle = colours.ink; g.fillText(PANELS[i], x + 14, y + 18);
    });
    g.fillStyle = colours.ink; g.fillRect(W - 1, 0, 2, H * 2); g.fillRect(0, H - 1, W * 2, 2);
    return await new Promise((ok) => page.toBlob(ok, 'image/jpeg', 0.88));
  } catch (e) { console.warn('no picture to compare', e); return null; } finally { stage.dispose(); }
}
