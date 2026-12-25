// Talking to Claude: one photo in, one checked model out, and a plain sentence for everything that can go wrong.
import { parseModel } from './model.js';
import { objectPrompt, partPrompt } from './prompt.js';

/** Every way it can fail: what to tell the person, and whether trying the same thing again makes sense. */
export const FAULTS = {
  images_unavailable: { text: 'Claude cannot look at pictures from this page here. Open X-Ray in the Claude app or on claude.ai and try there.', again: false },
  no_claude: { text: 'Claude is not reachable from this page. Open X-Ray in the Claude app or on claude.ai while signed in.', again: false },
  not_granted: { text: 'Claude was not allowed to answer. Press See Inside again and choose Allow.', again: true },
  refused: { text: 'Claude does not want to describe this picture. Try another object.', again: false },
  rate_limited: { text: 'You have reached your Claude limit for now. Your photo stays here while this page is open; try again later.', again: true },
  invalid_json: { text: 'The answer came back damaged. Trying again usually helps.', again: true },
  image_rejected: { text: 'This picture could not be read. Take a new photo or choose a JPEG or PNG.', again: false },
  unusable: { text: 'The answer had too few parts to draw. Try again, or add a line that says what the object is.', again: true },
  undrawable: { text: 'Claude answered, but the drawing could not be built from it. Nothing was saved. Trying again usually helps.', again: true },
  unreadable: { text: 'This file does not open as a picture. Choose a JPEG or PNG.', again: false },
  'too-big': { text: 'This picture is too large to send, even made smaller. Choose another one.', again: false },
  'no-camera': { text: 'No camera could be opened here. Choose a picture instead.', again: false },
  'camera-blocked': { text: 'The camera is blocked for this page. Allow it in the browser, or choose a picture instead.', again: false },
  other: { text: 'Something went wrong while asking Claude. Check your connection and try again.', again: true },
};
export const faultOf = (e) => { const k = e?.code ?? e?.kind; return { code: Object.hasOwn(FAULTS, k ?? '') ? k : 'other', ...(FAULTS[Object.hasOwn(FAULTS, k ?? '') ? k : 'other']) }; };

/** What Claude can take here: {maxBytes} or a fault code. */
export async function canSee(sample) {
  if (!sample?.json) return { fault: 'no_claude' };
  try { const l = await sample.limits?.(); if (!l?.images || l.images.maxCount < 1 || (l.images.mediaTypes && !l.images.mediaTypes.includes('image/jpeg'))) return { fault: 'images_unavailable' }; return { maxBytes: l.images.maxInputBytes ?? Infinity }; }
  catch { return { maxBytes: Infinity }; }   // not knowing the limit is no reason to stop
}

/** True when the page itself ended the call by aborting its signal. Never shown as an error. */
export const wasCancelled = (e) => e?.code === 'cancelled' || e?.name === 'AbortError';

/** Resolves what parseModel gives: a model or a refusal. Rejects {code}. Aborting `signal` ends the call and stops using the person's limits. */
export async function askObject(sample, jpeg, note, signal) {
  const got = parseModel(await sample.json(objectPrompt(note), { images: [jpeg], cache: false, signal }));
  if (got.kind === 'unusable') throw { code: got.why === 'too-few-parts' ? 'unusable' : 'invalid_json' };
  return got;
}
export const askPart = async (sample, model, part, question, onText, signal) => (await sample(partPrompt(model, part, question), { cache: false, signal, onText: ({ text }) => onText(text) })).text;
