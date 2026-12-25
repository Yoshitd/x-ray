// The objects that are always there. They pass through the same door as everything else, which test_xray_builtin.mjs checks.
import { parseModel } from '../model.js';
import { camera } from './camera.js';
import { watch } from './watch.js';
import { headphones } from './headphones.js';
import { moka } from './moka.js';

export const BUILT_IN = Object.entries({ camera, watch, headphones, moka }).map(([id, raw]) => ({ id: `builtin-${id}`, origin: 'builtin', name: raw.name, model: parseModel(raw, { saved: true }).model }));
