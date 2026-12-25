// From a camera, a file or the clipboard to one small JPEG. Nothing here is kept.
export const MAX_SIDE = 1600;

/** New width and height with the longer side at most `max`. Never enlarges. */
export const fit = (w, h, max = MAX_SIDE) => { const k = Math.min(1, max / Math.max(w, h)); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; };

export class PhotoError extends Error { constructor(kind) { super(kind); this.kind = kind; } }

/** Any picture the browser can open, as a JPEG blob no larger than MAX_SIDE. */
export async function shrink(source, maxBytes = Infinity) {
  let bitmap; try { bitmap = await createImageBitmap(source, source instanceof Blob ? { imageOrientation: 'from-image' } : undefined); } catch { throw new PhotoError('unreadable'); }
  try {
    for (const [side, quality] of [[MAX_SIDE, 0.86], [1200, 0.8], [800, 0.7]]) {
      const [w, h] = fit(bitmap.width, bitmap.height, side), c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d');
      g.fillStyle = 'white'; g.fillRect(0, 0, w, h); g.drawImage(bitmap, 0, 0, w, h);   // clear areas would turn black in a JPEG
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', quality)); if (blob && blob.size <= maxBytes) return blob;
    }
    throw new PhotoError('too-big');
  } finally { bitmap.close?.(); }
}

/**
 * The one owner of the camera. At most one start is current; stop() ends whatever runs or is still being opened,
 * so a stream that arrives late is switched off on arrival.
 */
export function createCamera(video) {
  let turn = 0, stream = null;
  const off = (s) => { for (const t of s?.getTracks() ?? []) t.stop(); };
  const camera = {
    get on() { return !!stream; },
    /** Call from a click. Resolves true when the picture is running, false when it was stopped meanwhile. Rejects PhotoError. */
    async start() {
      camera.stop(); const mine = turn; if (!navigator.mediaDevices?.getUserMedia) throw new PhotoError('no-camera');
      let got; try { got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false }); }
      catch (e) { if (mine !== turn) return false; throw new PhotoError(e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'camera-blocked' : 'no-camera'); }
      if (mine !== turn) { off(got); return false; }
      stream = got; video.srcObject = got; try { await video.play(); } catch { if (mine !== turn) return false; camera.stop(); throw new PhotoError('no-camera'); }
      return mine === turn;
    },
    /** The picture of this moment. */
    async snap() { if (!stream || !video.videoWidth) throw new PhotoError('unreadable'); const c = Object.assign(document.createElement('canvas'), { width: video.videoWidth, height: video.videoHeight }); c.getContext('2d').drawImage(video, 0, 0); return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new PhotoError('unreadable'))), 'image/jpeg', 0.92)); },
    stop() { turn++; off(stream); stream = null; video.srcObject = null; },
  };
  return camera;
}

/** The first picture in a drop or paste, or null. */
export const pictureIn = (data) => [...(data?.files ?? [])].find((f) => f.type.startsWith('image/')) ?? [...(data?.items ?? [])].find((i) => i.kind === 'file' && i.type.startsWith('image/'))?.getAsFile() ?? null;
