// The dialog that turns a photo into an object: choose a picture, add a line, wait, or read what went wrong.
import { el } from './kit.js';
import { icon } from './icons.js';
import { shrink, createCamera, pictureIn } from './photo.js';
import { askObject, canSee, faultOf, wasCancelled } from './ask.js';

/** getSample(): Promise<sample|null>. drawable(model): can it be drawn? onModel(parsed) gets an answer that can. */
export function createNew({ getSample, drawable, onModel }) {
  // at: 'pick' | 'camera' | 'loading' | 'ready' | 'busy'. The camera runs only at 'camera': go() switches it off on every way out.
  // step counts the moves, so work that ends after the person went on is dropped. call is the running question; ending it aborts the request, and nothing it still brings is used.
  const s = { at: 'pick', photo: null, url: '', step: 0, call: null }; let clock = null;
  const video = el('video.x-video', { muted: true, playsInline: true, autoplay: true, 'aria-label': 'Camera picture' }), image = el('img.x-photo', { alt: 'Your photo' });
  const file = el('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'Choose a picture', onchange: () => { take(file.files[0]); file.value = ''; } }), snapFile = el('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, 'aria-label': 'Take a photo', onchange: () => { take(snapFile.files[0]); snapFile.value = ''; } });
  const phone = matchMedia('(pointer: coarse)').matches;
  const cameraButton = el('button.ct-btn.ct-btn--outline', { type: 'button', onclick: () => (phone ? snapFile.click() : startCamera()) }, icon('camera'), 'Take Photo'), fileButton = el('button.ct-btn.ct-btn--outline', { type: 'button', onclick: () => file.click() }, icon('picture'), 'Choose Picture');
  const drop = el('div.x-drop', {}, el('p', {}, 'Photograph one thing, well lit, from a little above. You can also drop or paste a picture here.'), el('div.x-row', {}, cameraButton, fileButton));
  const shutter = el('button.ct-btn', { type: 'button', onclick: async () => { const mine = s.step; shutter.disabled = true; try { const b = await camera.snap(); if (mine === s.step) await take(b); } catch (e) { if (mine === s.step) fail(e); } } }, icon('camera'), 'Take Photo');
  const again = el('button.ct-btn.ct-btn--outline.k-sm', { type: 'button', onclick: () => { forget(); go('pick'); } }, 'Other Picture');
  const note = el('input.ct-input', { id: 'x-note', maxLength: 300, placeholder: 'Old radio from my grandfather. What made the sound?', autocomplete: 'off' });
  const send = el('button.ct-btn', { type: 'submit' }, 'See Inside'), stop = el('button.ct-btn.ct-btn--outline', { type: 'button', onclick: () => { hangUp(); go('ready'); say('Stopped. The photo is still here.'); } }, icon('stop'), 'Stop');
  const status = el('p.x-status', { role: 'status', 'aria-live': 'polite' }), close = el('button.k-icon', { type: 'button', 'aria-label': 'Close', onclick: () => dialog.close() }, icon('close'));
  const form = el('form', { onsubmit: (e) => { e.preventDefault(); ask(); } },
    el('div.x-head', {}, el('h2.ct-subheading', {}, 'New Object'), close), drop, el('div.x-frame', {}, video, image), el('div.x-row.x-shutter', {}, shutter),
    el('div.x-more', {}, again, el('label.ct-field', { htmlFor: 'x-note' }, 'What is it, or what do you want to know? (optional)', note)),
    status, el('div.x-row.x-send', {}, send, stop, el('p.x-fine', {}, 'The picture is sent to Claude and not stored. Only the drawing is kept.')), file, snapFile);
  const camera = createCamera(video), dialog = el('dialog.ct.x-new', { 'aria-label': 'New object' }, form);
  dialog.addEventListener('close', () => { hangUp(); forget(); go('pick'); say(''); });
  dialog.addEventListener('paste', (e) => { const f = pictureIn(e.clipboardData); if (f) { e.preventDefault(); take(f); } });

  function say(t, bad = false) { status.textContent = t; status.dataset.bad = bad ? 'yes' : 'no'; }
  function go(at) { s.step++; s.at = at; if (at !== 'camera') camera.stop(); dialog.dataset.at = at; clearInterval(clock); send.disabled = at !== 'ready'; again.disabled = note.disabled = at === 'busy'; }
  function forget() { if (s.url) URL.revokeObjectURL(s.url); s.url = ''; s.photo = null; image.removeAttribute('src'); }
  function fail(e) { forget(); go('pick'); say(faultOf(e).text, true); }
  function hangUp() { s.call?.abort(); s.call = null; }
  async function startCamera() {
    if (s.at !== 'pick') return; say(''); go('camera'); const mine = s.step; shutter.disabled = true;
    try { if (await camera.start() && mine === s.step) { shutter.disabled = false; shutter.focus(); } } catch (e) { if (mine === s.step) fail(e); }
  }
  async function take(blob) {
    if (!blob || s.at === 'busy') return; if (!dialog.open) dialog.showModal(); go('loading'); say('Opening the picture.'); const mine = s.step;
    try { const small = await shrink(blob); if (mine !== s.step) return; forget(); s.photo = small; s.url = URL.createObjectURL(small); image.src = s.url; go('ready'); say(''); note.focus(); } catch (e) { if (mine === s.step) fail(e); }
  }
  async function ask() {
    if (s.at !== 'ready' || !s.photo) return; hangUp(); const call = s.call = new AbortController(), current = () => s.call === call; go('busy'); say('Reaching Claude.'); stop.focus();
    try {
      const sample = await getSample(); if (!current()) return; const eyes = await canSee(sample); if (!current()) return; if (eyes.fault) throw { code: eyes.fault };
      const jpeg = s.photo.size > eyes.maxBytes ? await shrink(s.photo, eyes.maxBytes) : s.photo; if (!current()) return;
      const from = Date.now(), tell = () => say(`Claude is working out the parts. ${Math.round((Date.now() - from) / 1000)} s so far; a detailed object can take a minute or more.`); tell(); clock = setInterval(tell, 1000);
      const got = await askObject(sample, jpeg, note.value.trim(), call.signal); if (!current()) return;
      if (got.kind === 'refused') { s.call = null; go('ready'); say(got.why || FALLBACK, true); return; }
      if (!drawable(got.model)) throw { code: 'undrawable' };
      s.call = null; go('ready'); note.value = ''; dialog.close(); onModel(got);
    } catch (e) { if (!current()) return; s.call = null; if (wasCancelled(e)) { go('ready'); say(''); return; } const f = faultOf(e); if (f.code === 'other') console.warn('ask', e); go('ready'); say(f.text, true); send.textContent = f.again ? 'Try Again' : 'See Inside'; return; }
    send.textContent = 'See Inside';
  }
  addEventListener('pagehide', () => camera.stop());
  const FALLBACK = 'X-Ray does not draw this. Try an everyday object.';
  go('pick');
  return { dialog, open() { if (!dialog.open) { go('pick'); dialog.showModal(); (phone ? cameraButton : fileButton).focus(); } }, take };
}
