// The 3D stage: builds a model, frames it, draws it in two passes, and answers "what is here" and "where on the page is this part".
// It draws only when something changed. It knows nothing about the page round it.
import * as THREE from './lib/three.js';
import { buildModel, matrixOf } from './shapes.js';
import { finishOf, isClear } from './kinds.js';
import { partBox } from './model.js';
import { progress } from './explode.js';
import { shadowVert, shadowFrag, partVert, partFrag, pageVert, pageFrag } from './glsl.js';

const FOV = 17, AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, LIGHT = new THREE.Vector3(-0.5, 0.72, 0.58).normalize();
const MAX_PIXELS = 6.5e6;
const rgb = (hex) => { const n = parseInt(hex.trim().slice(1), 16); return new THREE.Vector3((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); };

/**
 * @typedef {{explode:number, cut:null|{axis:'x'|'y'|'z', at:number}, selected:string|null, alone:string|null, yaw:number, pitch:number, zoom:number, pan:[number,number]}} View
 *   cut.at: 0 whole, 1 cut right through.
 */
export function createStage(canvas) {
  const gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  gl.autoClear = false; gl.setClearColor(0, 0);
  const scene = new THREE.Scene(), caps = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 1, 1000), sun = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  const target = (n) => new THREE.WebGLRenderTarget(4, 4, { count: n, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, stencilBuffer: true, depthBuffer: true, generateMipmaps: false });
  const page = target(2), pane = target(2), probe = target(2), shadow = new THREE.WebGLRenderTarget(1024, 1024, { depthTexture: new THREE.DepthTexture(1024, 1024, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const shared = { uClip: { value: new THREE.Vector4(0, 0, 0, 1e9) }, uLight: { value: new THREE.Matrix4() }, uR: { value: 1 }, uDepth: { value: new THREE.Vector2(1, 2) }, uCentre: { value: new THREE.Vector3() }, tShadow: { value: shadow.depthTexture } };
  const shadowMat = new THREE.ShaderMaterial({ vertexShader: shadowVert, fragmentShader: shadowFrag, uniforms: { uClip: shared.uClip }, side: THREE.DoubleSide });
  const P = { tTone: { value: page.textures[0] }, tBend: { value: page.textures[1] }, tToneClear: { value: pane.textures[0] }, tBendClear: { value: pane.textures[1] }, uClear: { value: false }, uPx: { value: 1 }, uGap: { value: 0.01 }, uDot: { value: 4 }, uDrop: { value: new THREE.Vector2(8, -9) } };
  for (const k of ['uInk', 'uPaper', 'uEdge', 'uShade', 'uPink', 'uPinkDeep', 'uBlue', 'uTeal', 'uYellow', 'uLineOnDark']) P[k] = { value: new THREE.Vector3() };
  const paper = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.ShaderMaterial({ vertexShader: pageVert, fragmentShader: pageFrag, uniforms: P, depthTest: false, depthWrite: false, transparent: true, blending: THREE.NoBlending }));
  paper.frustumCulled = false; const flat = new THREE.Scene(); flat.add(paper);

  let items = [], layers = 1, R = 1, css = { w: 100, h: 100, padX: 0, padY: 0 }, view = null, frame = { D: 1, x: 0, y: 0 };
  const right = new THREE.Vector3(), up = new THREE.Vector3(), back = new THREE.Vector3(), v = new THREE.Vector3();

  function clear() { for (const it of items) { it.mesh.geometry.dispose(); it.mats.forEach((m) => m.dispose()); scene.remove(it.mesh); caps.remove(it.up, it.down, it.cap); } items = []; }

  /** Resolves nothing drawn and throws when the model cannot be built. Returns the ids of parts drawn with less detail. */
  function setModel(model) {
    clear(); const { parts: built, simpler } = buildModel(model); layers = Math.max(...model.parts.map((p) => p.layer)) + 1;
    items = model.parts.map((part, i) => {
      const geo = built[i], uId = { value: i + 1 }, uSel = { value: 0 };
      const uniforms = (cap) => ({ ...shared, uId, uSel, uSpan: { value: geo.boundingSphere.radius }, uCap: { value: cap ? finishOf(part.material) + 1 : 0 } });
      const base = { vertexShader: partVert, fragmentShader: partFrag, side: THREE.DoubleSide };
      const mat = new THREE.ShaderMaterial({ ...base, uniforms: uniforms(0) });
      const mesh = new THREE.Mesh(geo, mat); mesh.quaternion.setFromRotationMatrix(matrixOf([0, 0, 0], part.turn)); scene.add(mesh);
      // Cut faces: count surfaces behind the knife. More backs than fronts means the knife is inside this part, so its colour fills there.
      const count = (side, op) => new THREE.ShaderMaterial({ ...base, uniforms: uniforms(0), side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: op, stencilZFail: op, stencilFail: op });
      const capMat = new THREE.ShaderMaterial({ ...base, uniforms: { ...uniforms(1), uClip: { value: new THREE.Vector4(0, 0, 0, 1e9) } }, stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ZeroStencilOp, stencilZFail: THREE.ZeroStencilOp, stencilFail: THREE.ZeroStencilOp });
      const bm = count(THREE.BackSide, THREE.IncrementWrapStencilOp), fm = count(THREE.FrontSide, THREE.DecrementWrapStencilOp);
      const upM = new THREE.Mesh(geo, bm), down = new THREE.Mesh(geo, fm), cap = new THREE.Mesh(plane, capMat);
      caps.add(upM, down, cap); for (const m of [mesh, upM, down, cap]) m.frustumCulled = false;
      return { part, i, clear: isClear(part), mesh, up: upM, down, cap, uSel, mats: [mat, bm, fm, capMat], size: part.size[0] * part.size[1] * part.size[2] };
    });
    // Large parts are filled first so that what sits inside them is drawn on top.
    [...items].sort((a, b) => b.size - a.size).forEach((it, k) => { it.up.renderOrder = k * 3; it.down.renderOrder = k * 3 + 1; it.cap.renderOrder = k * 3 + 2; });
    return simpler;
  }
  const plane = new THREE.PlaneGeometry(1, 1); for (const [name, n] of [['aMat', 1], ['aLoc', 4]]) plane.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(4 * n), n));

  const shown = (it) => !view.alone || it.part.id === view.alone;
  function pose() {
    const yaw = view.yaw * Math.PI / 180, pitch = view.pitch * Math.PI / 180;
    back.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); right.set(Math.cos(yaw), 0, -Math.sin(yaw)); up.crossVectors(back, right);
    const pts = [];
    for (const it of items) {
      const k = view.alone ? 0 : progress(view.explode, it.part.layer, layers); it.mesh.position.set(...it.part.at.map((a, i) => a + it.part.out[i] * k)); it.uSel.value = it.part.id === view.selected ? 1 : 0;
      it.mesh.visible = shown(it); if (!it.mesh.visible) continue;
      const b = partBox(it.part), o = it.part.out; for (let c = 0; c < 8; c++) { const q = [0, 1, 2].map((i) => b[i][c >> i & 1] + o[i] * k); v.set(...q); pts.push([v.dot(right), v.dot(up), v.dot(back)]); }
    }
    // Smallest distance from which every corner is inside the free area, with the drawing centred in it.
    const t = Math.tan(FOV * Math.PI / 360), ty = t * Math.max(0.2, 1 - 2 * css.padY / css.h), tx = t * css.w / css.h * Math.max(0.2, 1 - 2 * css.padX / css.w);
    const span = (i) => { let a = Infinity, z = -Infinity; for (const p of pts) { a = Math.min(a, p[i]); z = Math.max(z, p[i]); } return [a, z]; };
    const [x0, x1] = span(0), [y0, y1] = span(1), [z0, z1] = span(2); R = Math.max(1e-3, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2);
    let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, D = 0;
    for (let pass = 0; pass < 3; pass++) {
      D = 0; for (const p of pts) D = Math.max(D, p[2] + Math.abs(p[0] - cx) / tx, p[2] + Math.abs(p[1] - cy) / ty);
      let l = Infinity, r = -Infinity, b = Infinity, u = -Infinity; for (const p of pts) { const z = D - p[2], x = (p[0] - cx) / z, y = (p[1] - cy) / z; l = Math.min(l, x); r = Math.max(r, x); b = Math.min(b, y); u = Math.max(u, y); }
      const zm = D - (z0 + z1) / 2; cx += (l + r) / 2 * zm; cy += (b + u) / 2 * zm;
    }
    const dist = z1 + (D - z1) / view.zoom, scale = 2 * t * (dist - (z0 + z1) / 2) / css.h; cx -= view.pan[0] * scale; cy += view.pan[1] * scale; frame = { D: dist, x: cx, y: cy };
    camera.position.set(0, 0, 0).addScaledVector(right, cx).addScaledVector(up, cy).addScaledVector(back, dist);
    camera.up.copy(up); camera.lookAt(v.copy(camera.position).sub(back)); camera.aspect = css.w / css.h;
    camera.near = Math.max(R * 0.01, dist - z1 - R * 0.02); camera.far = dist - z0 + R * 0.02; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    // The lamp hangs at the viewer's upper left and turns with the view.
    const mid = v.set(0, 0, 0).addScaledVector(right, (x0 + x1) / 2).addScaledVector(up, (y0 + y1) / 2).addScaledVector(back, (z0 + z1) / 2).clone(), dir = new THREE.Vector3().addScaledVector(right, LIGHT.x).addScaledVector(up, LIGHT.y).addScaledVector(back, LIGHT.z);
    sun.left = sun.bottom = -R * 1.02; sun.right = sun.top = R * 1.02; sun.near = R * 0.5; sun.far = R * 3.6; sun.position.copy(mid).addScaledVector(dir, R * 2); sun.up.copy(up); sun.lookAt(mid); sun.updateProjectionMatrix(); sun.updateMatrixWorld();
    shared.uLight.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse); shared.uR.value = R; shared.uDepth.value.set(camera.near, camera.far);
    shared.uCentre.value.copy(mid).applyMatrix4(camera.matrixWorldInverse); P.uGap.value = R * 0.045 / (camera.far - camera.near);
    if (view.cut && view.cut.at > 0) {
      const n = new THREE.Vector3(...AXES[view.cut.axis]); const away = n.dot(back) < 0 ? -1 : 1; n.multiplyScalar(away);   // the half nearer to the viewer goes
      let lo = Infinity, hi = -Infinity; for (const it of items) if (it.mesh.visible) { const b = partBox(it.part), i = 'xyz'.indexOf(view.cut.axis); lo = Math.min(lo, b[i][0]); hi = Math.max(hi, b[i][1]); }
      const w = away > 0 ? hi - (hi - lo) * view.cut.at : -(lo + (hi - lo) * view.cut.at); shared.uClip.value.set(n.x, n.y, n.z, w);
      for (const it of items) { it.cap.position.copy(n).multiplyScalar(w).add(mid.clone().sub(n.clone().multiplyScalar(mid.dot(n)))); it.cap.quaternion.setFromUnitVectors(v.set(0, 0, 1), n); it.cap.scale.setScalar(R * 4); for (const m of [it.up, it.down]) { m.position.copy(it.mesh.position); m.quaternion.copy(it.mesh.quaternion); } }
    } else shared.uClip.value.set(0, 0, 0, 1e9);
  }
  /** Draws the solid parts, or the ones you can look through, into a target. */
  function parts(to, clear) {
    only((it) => it.clear === clear); gl.setRenderTarget(to); gl.clear(true, true, true); gl.render(scene, camera); if (view.cut?.at > 0) gl.render(caps, camera); only(() => true);
  }
  function only(test) { for (const it of items) { const on = shown(it) && test(it); it.mesh.visible = it.cap.visible = it.up.visible = it.down.visible = on; } }
  const anyClear = () => items.some((it) => it.clear && shown(it));

  function size(w, h, ratio) { const q = Math.min(ratio, Math.sqrt(MAX_PIXELS / (w * h))); gl.setPixelRatio(q); gl.setSize(w, h, false); const W = canvas.width, H = canvas.height; if (page.width !== W || page.height !== H) page.setSize(W, H); if (anyClear() && (pane.width !== W || pane.height !== H)) pane.setSize(W, H); P.uPx.value = W / w; }

  const api = {
    setModel,
    /** padX, padY: room kept free on each side for labels. */
    resize(w, h, { padX = 0, padY = 0 } = {}) { css = { w: Math.max(1, w), h: Math.max(1, h), padX, padY }; },
    colours(c) {
      const set = (k, hex) => P[k].value.copy(rgb(hex)); set('uInk', c.ink); set('uPaper', c.paper); set('uEdge', c.edge); set('uShade', c.shade); set('uPink', c.pink); set('uPinkDeep', c.pinkDeep); set('uBlue', c.blue); set('uTeal', c.teal); set('uYellow', c.yellow);
      P.uLineOnDark.value.copy(rgb(c.ink)).lerp(rgb(c.paper), 0.62);
    },
    dots(px) { P.uDot.value = px; },
    render(next, ratio) {
      if (!items.length) return; view = next; size(css.w, css.h, ratio); pose();
      only((it) => !it.clear); scene.overrideMaterial = shadowMat; gl.setRenderTarget(shadow); gl.clear(true, true, true); gl.render(scene, sun); scene.overrideMaterial = null;
      parts(page, false); P.uClear.value = anyClear(); if (P.uClear.value) parts(pane, true); gl.setRenderTarget(null); gl.clear(true, true, true); gl.render(flat, camera);
    },
    /** Every part that can be seen now, with a point on it: {id: {x, y, seen}} plus its point in the part's own axes. Costs a small read from the graphics card, so ask when the view is still. */
    survey() {
      const w = Math.min(320, Math.round(css.w / 2.5)), h = Math.max(2, Math.round(w * css.h / css.w)), found = new Map(), a = new Uint8Array(w * h * 4), b = new Uint8Array(w * h * 4), t = Math.tan(FOV * Math.PI / 360); probe.setSize(w, h);
      for (const clear of anyClear() ? [true, false] : [false]) {
        parts(probe, clear); gl.readRenderTargetPixels(probe, 0, 0, w, h, a, undefined, 0); gl.readRenderTargetPixels(probe, 0, 0, w, h, b, undefined, 1); gl.setRenderTarget(null);
        const sum = new Map(); for (let i = 0; i < w * h; i++) if (a[i * 4 + 3]) { const id = a[i * 4 + 2], s = sum.get(id) || sum.set(id, { n: 0, x: 0, y: 0 }).get(id); s.n++; s.x += i % w; s.y += Math.floor(i / w); }
        for (let i = 0; i < w * h; i++) if (a[i * 4 + 3]) { const s = sum.get(a[i * 4 + 2]), dx = i % w - s.x / s.n; s.wide = (s.wide ?? 0) + dx * dx / s.n; }
        // Three places to point at: the middle, and a little to either side so that a line from that side stays short.
        for (let i = 0; i < w * h; i++) if (a[i * 4 + 3]) {
          const s = sum.get(a[i * 4 + 2]), x = i % w, y = Math.floor(i / w), edge = [1, -1, w, -w].filter((o) => a[(i + o) * 4 + 2] !== a[i * 4 + 2]).length; s.spots ??= {};
          for (const [k, off] of [['at', 0], ['left', -1], ['right', 1]]) { const d = Math.hypot(x - s.x / s.n - off * Math.sqrt(s.wide), y - s.y / s.n) + edge * 3, was = s.spots[k]; if (!was || d < was.d) s.spots[k] = { d, x, y, z: (b[i * 4 + 2] * 256 + b[i * 4 + 3]) / 65535 }; }
        }
        for (const [id, s] of sum) {
          const it = items[id - 1]; if (!it) continue;
          const local = (q) => { const z = camera.near + q.z * (camera.far - camera.near), nx = (q.x + 0.5) / w * 2 - 1, ny = (q.y + 0.5) / h * 2 - 1; return it.mesh.worldToLocal(new THREE.Vector3(nx * t * camera.aspect * z, ny * t * z, -z).applyMatrix4(camera.matrixWorld)).toArray(); };
          found.set(it.part.id, { at: local(s.spots.at), left: local(s.spots.left), right: local(s.spots.right), share: s.n / (w * h) });
        }
      }
      return found;
    },
    /** Page position of a point given in a part's own axes. */
    place(id, at) { const it = items.find((x) => x.part.id === id); if (!it) return null; it.mesh.updateMatrixWorld(); v.set(...at).applyMatrix4(it.mesh.matrixWorld).project(camera); return { x: (v.x + 1) / 2 * css.w, y: (1 - v.y) / 2 * css.h }; },
    /** The path each part slides along, in page pixels: [{id, from, to}] */
    tracks() { return items.filter((it) => it.mesh.visible && !view.alone).map((it) => { const to = it.mesh.position, from = new THREE.Vector3(...it.part.at), p = (q) => { const s = q.clone().project(camera); return [(s.x + 1) / 2 * css.w, (1 - s.y) / 2 * css.h]; }; return { id: it.part.id, from: p(from), to: p(to) }; }).filter((t) => Math.hypot(t.from[0] - t.to[0], t.from[1] - t.to[1]) > 4); },
    /** Part under a finger or pointer, or null. slack: how far off still counts. */
    pick(x, y, slack = 10) {
      const q = P.uPx.value, r = Math.ceil(slack * q), px = Math.round(x * q), py = Math.round((css.h - y) * q), x0 = Math.max(0, px - r), y0 = Math.max(0, py - r), w = Math.min(page.width, px + r) - x0, h = Math.min(page.height, py + r) - y0; if (w < 1 || h < 1) return null;
      const a = new Uint8Array(w * h * 4), look = (from) => { gl.readRenderTargetPixels(from, x0, y0, w, h, a, undefined, 0); let best = Infinity, id = 0; for (let i = 0; i < w * h; i++) if (a[i * 4 + 3]) { const d = Math.hypot(i % w + x0 - px, Math.floor(i / w) + y0 - py); if (d < best && d <= r) { best = d; id = a[i * 4 + 2]; } } return { d: best, id: items[id - 1]?.part.id ?? null }; };
      const solid = look(page), glass = P.uClear.value ? look(pane) : { d: Infinity, id: null };
      return glass.id && glass.d <= solid.d && glass.id !== view.selected ? glass.id : solid.id ?? glass.id;   // a second tap on a window reaches what is behind it
    },
    axisTowards() { return ['x', 'z'].map((a) => [a, Math.abs(new THREE.Vector3(...AXES[a]).dot(back))]).sort((p, q) => q[1] - p[1])[0][0]; },
    dispose() { clear(); page.dispose(); pane.dispose(); probe.dispose(); shadow.dispose(); gl.dispose(); gl.forceContextLoss(); },
    get lost() { return gl.getContext().isContextLost(); },
  };
  return api;
}
let able;
/** Asked once: every try takes one of the few drawing surfaces a browser hands out. */
export function canDraw() { if (able === undefined) { try { const g = document.createElement('canvas').getContext('webgl2'); able = !!g; g?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { able = false; } } return able; }
