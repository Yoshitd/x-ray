// When each part moves: layers leave one after another, each easing out over its own share of the slider.
const SHARE = 0.46;   // part of the slider one layer takes; the rest is spent waiting for its turn
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) ** 3 * (1 + 0.0 * t));

/** How far (0 to 1) a part of this layer is along its way when the slider is at t. */
export function progress(t, layer, layers) {
  if (t <= 0) return 0; if (t >= 1) return 1;
  const start = layers > 1 ? (layer / (layers - 1)) * (1 - SHARE) : 0;
  return ease((t - start) / (layers > 1 ? SHARE : 1));
}
