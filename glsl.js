// The drawing itself. First pass: every part writes tone, finish, part number and bend of the surface. Second pass: that becomes
// paper, ink dots, contour lines, a cut-out edge and a hard shadow.

const CLIP = `uniform vec4 uClip; varying vec3 vWorld;
void clip() { if (dot(vWorld, uClip.xyz) > uClip.w) discard; }`;

export const shadowVert = `varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const shadowFrag = `${CLIP} void main() { clip(); gl_FragColor = vec4(1.0); }`;

export const partVert = `
attribute float aMat; attribute vec4 aLoc;
varying vec3 vWorld, vView, vN; varying vec4 vLoc; varying vec4 vLit; flat out float vMat;
uniform mat4 uLight;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; vec4 v = viewMatrix * w; vView = v.xyz;
  vN = normalMatrix * normal; vLoc = aLoc; vMat = aMat; vLit = uLight * w; gl_Position = projectionMatrix * v;
}`;

export const partFrag = `
layout(location = 1) out highp vec4 gBend;
${CLIP}
varying vec3 vView, vN; varying vec4 vLoc; varying vec4 vLit; flat in float vMat;
uniform float uId, uSel, uR, uSpan; uniform vec2 uDepth; uniform vec3 uCentre; uniform highp sampler2D tShadow; uniform float uCap;
float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
/** Leather: folds run across a cushion, a fine pebble everywhere else. */
float hide(vec3 p) { vec3 d = normalize(p + 1e-5); return vLoc.w < -.5 ? noise(d * 5.5) + .42 * noise(d * 13.) + .08 * noise(p / uR * 40.) : noise(p / uR * 55.) + .5 * noise(p / uR * 120.); }
float lit(vec3 n, vec3 l) {
  vec3 q = vLit.xyz / vLit.w * .5 + .5; if (any(lessThan(q, vec3(0.))) || any(greaterThan(q, vec3(1.)))) return 1.;
  float bias = .0022 + .006 * (1. - max(dot(n, l), 0.)), s = 0.; vec2 px = 1. / vec2(textureSize(tShadow, 0));
  for (int i = 0; i < 9; i++) { vec2 o = vec2(float(i % 3) - 1., float(i / 3) - 1.) * 1.3; s += step(q.z - bias, texture(tShadow, q.xy + o * px).r); }
  return s / 9.;
}
/** The room a polished surface mirrors: a big soft window upper left, a slim one right, a dark horizon, a pale floor. */
float room(vec3 r) {
  float sky = mix(.40, .80, smoothstep(-.15, .95, r.y));
  float floorLight = .30 * smoothstep(-.25, -.95, r.y);
  float horizon = .34 * exp(-pow((r.y + .06) / .13, 2.));
  float window = .78 * smoothstep(.30, .12, abs(r.x + .46)) * smoothstep(-.35, .1, r.y + .2);
  float slim = .55 * smoothstep(.10, .03, abs(r.x - .62));
  float side = .36 * smoothstep(.72, 1., r.x) - .42 * smoothstep(-.55, -.85, r.x);
  float core = .30 * smoothstep(.30, .02, abs(r.x - .22));
  return sky + floorLight - horizon + window + slim - side - core;
}
void main() {
  clip();
  float depth = clamp((-vView.z - uDepth.x) / (uDepth.y - uDepth.x), 0., 1.), d16 = floor(depth * 65535.);
  vec2 dd = vec2(floor(d16 / 256.), mod(d16, 256.)) / 255.;
  if (uCap > .5) { gl_FragColor = vec4(1., uCap / 255., uId / 255., uSel > .5 ? 1. : .75); gBend = vec4(.5, .5, dd); return; }
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 V = normalize(-vView);
  vec3 L = normalize(vec3(-.50, .72, .58)), H = normalize(L + V);
  float mat = floor(vMat + .5), nl = dot(N, L), nv = clamp(dot(N, V), 0., 1.), s = lit(N, L);
  vec3 G = N;
  if (mat == 2.) {   // leather and rubber: soft creases
    vec3 q = vLoc.xyz; float e = uR * .02, n0 = hide(q);
    vec3 g = vec3(hide(q + vec3(e,0,0)), hide(q + vec3(0,e,0)), hide(q + vec3(0,0,e))) - n0;
    N = normalize(N - (vLoc.w < -.5 ? g * 1.7 : g * .22)); nl = dot(N, L); nv = clamp(dot(N, V), 0., 1.);
  }
  float grad = dot((vView.xy - uCentre.xy) / uR, normalize(vec2(-.55, .83)));   // light falls off across the whole object, so no flat is one dead tone
  float diff = max(nl, 0.) * mix(.25, 1., s), spec = pow(max(dot(N, H), 0.), 26.), tone;
  // Turned faces: light runs in rays from the middle, as on a watch dial or a pan lid.
  float ray = 0.;
  if (vLoc.w > .5) { float r = length(vLoc.xz); vec3 a = dFdx(vView), b = dFdy(vView), g = cross(b, N) * dFdx(r) + cross(N, a) * dFdy(r); if (dot(g, g) > 1e-12) { vec3 T = cross(N, normalize(g)); float th = dot(T, normalize(vec3(-.35, .55, .75))); ray = pow(sqrt(max(0., 1. - th * th)), 7.) - .45; } }
  if (mat == 3. || mat == 4.) {
    float e = room(reflect(-V, N)); e += ray * .62 * smoothstep(.8, .98, vLoc.w);
    tone = mix(e, .46 + .6 * diff, .36) + .55 * spec + .16 * grad; tone *= mix(.42, 1., s); if (mat == 4.) tone = tone * .92 + .02;
  } else if (mat == 1.) tone = .07 + .20 * diff + .10 * grad + (.85 * pow(max(dot(N, H), 0.), 34.) + .22 * smoothstep(.62, .97, room(reflect(-V, N)))) * mix(.25, 1., s) + .30 * pow(1. - nv, 3.5) + max(ray, 0.) * .30;
  else if (mat == 2.) tone = .08 + .30 * diff + .10 * grad + .70 * pow(max(dot(N, H), 0.), 9.) * mix(.3, 1., s) + .28 * pow(1. - nv, 3.);
  else if (mat == 5. || mat == 9.) {   // glass: deep towards the lower right, a window reflected on every bulge
    float bend = smoothstep(.0005, .004, length(fwidth(N))); vec2 w = N.xy - vec2(-.24, .30);
    float pane = (1. - smoothstep(.10, .125, abs(w.x))) * (1. - smoothstep(.11, .135, abs(w.y))) * smoothstep(.008, .02, abs(w.x + .015)) * bend;
    float slant = (vLoc.x - vLoc.z * .8 + vLoc.y * .6) / uSpan, streak = (smoothstep(-.60, -.57, slant) - smoothstep(-.36, -.33, slant) + smoothstep(-.28, -.25, slant) - smoothstep(-.20, -.17, slant)) * (1. - bend * .999) * step(.55, nv);   // two bars across flat glass
    float low = smoothstep(.12, .3, dot(N.xy, vec2(.55, -.6))) * (1. - smoothstep(.45, .6, dot(N.xy, vec2(.55, -.6)))) * bend;
    tone = .34 + .55 * dot(N.xy, normalize(vec2(-.6, .8))) + .30 * grad + .10 * diff + 1.1 * pane + (mat == 9. ? .9 : .30) * streak + .22 * low + .35 * pow(1. - nv, 2.5);
  }
  else if (mat == 7.) { vec3 q = vLoc.xyz / uR * vec3(5., 60., 5.); tone = .34 + .5 * diff + .10 * grad + .16 * (noise(vec3(q.x + noise(q * .2) * 4., q.y * .35, q.z)) - .5) * 2. + .15 * spec; }
  else if (mat == 8.) { vec3 q = vLoc.xyz / uR * 90.; tone = .20 + .42 * diff + .10 * grad + .16 * (noise(q) - .5) + .10 * pow(1. - nv, 2.); }
  else if (mat == 6.) tone = .40 + .46 * diff + .14 * grad + .25 * spec;
  else tone = .44 + .54 * diff + .14 * grad + .22 * spec - .10 * pow(1. - nv, 3.);
  gl_FragColor = vec4(clamp(tone, 0., 1.), (mat + 1.) / 255., uId / 255., uSel > .5 ? .5 : .25);
  gBend = vec4(normalize(vN).xy * (gl_FrontFacing ? .5 : -.5) + .5, dd);
}`;

export const pageVert = `void main() { gl_Position = vec4(position.xy, 0., 1.); }`;

export const pageFrag = `
precision highp float;
uniform sampler2D tTone, tBend, tToneClear, tBendClear; uniform bool uClear; uniform float uPx, uGap, uDot; uniform vec2 uDrop;
uniform vec3 uInk, uPaper, uEdge, uShade, uPink, uPinkDeep, uBlue, uTeal, uYellow, uLineOnDark;
ivec2 size;
vec4 T(ivec2 p) { return any(lessThan(p, ivec2(0))) || any(greaterThanEqual(p, size)) ? vec4(0.) : texelFetch(tTone, p, 0); }
vec4 B(ivec2 p) { return texelFetch(tBend, clamp(p, ivec2(0), size - 1), 0); }
float D(vec4 b) { return (b.z * 65280. + b.w * 255.) / 65535.; }
vec3 Nn(vec4 b) { vec2 n = b.xy * 2. - 1.; return vec3(n, sqrt(max(0., 1. - dot(n, n)))); }
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
const vec2 AROUND[12] = vec2[12](vec2(1,0), vec2(.866,.5), vec2(.5,.866), vec2(0,1), vec2(-.5,.866), vec2(-.866,.5), vec2(-1,0), vec2(-.866,-.5), vec2(-.5,-.866), vec2(0,-1), vec2(.5,-.866), vec2(.866,-.5));
vec4 C(ivec2 p) { return !uClear || any(lessThan(p, ivec2(0))) || any(greaterThanEqual(p, size)) ? vec4(0.) : texelFetch(tToneClear, p, 0); }
bool full(vec2 at) { ivec2 p = ivec2(at); return T(p).a > 0. || C(p).a > 0.; }
/** Is there anything within r of here? */
bool near(vec2 at, float r) { if (full(at)) return true; for (int i = 0; i < 12; i++) if (full(at + AROUND[i] * r) || full(at + AROUND[i] * r * .5)) return true; return false; }
/** Printed tone: dots grow until they join, then turn into holes. 1 is paper. */
float screen(vec2 px, float t, float cell, float angle) {
  float c = cos(angle), s = sin(angle); vec2 q = mat2(c, -s, s, c) * px / cell * 6.28318;
  float v = .5 + .25 * (cos(q.x) + cos(q.y)), soft = .42 / cell * 1.6 / uPx; return smoothstep(v - soft, v + soft, t);
}
vec4 drawn(ivec2 p, vec2 css) {
  vec4 t = T(p);
  if (t.a == 0.) {
    float cut = (3.0 + 1.5 * n2(css / 13.)) * uPx;   // cut with scissors, not a machine
    if (near(gl_FragCoord.xy, cut)) return vec4(uEdge, 1.);
    if (near(gl_FragCoord.xy - uDrop * uPx, cut)) return vec4(uShade, 1.);
    return vec4(0.);
  }
  vec4 b = B(p); float d = D(b), id = t.b, mat = floor(t.g * 255. + .5) - 1.; vec3 n = Nn(b); bool cap = t.a > .7, sel = t.a > .4 && t.a < .7 || t.a > .9;
  // A part well in front of another is its own piece of paper: a cream edge on the one behind.
  float line = 0., crease = 0., shut = 0.; bool rim = false; float reach = (1.9 + .8 * n2(css / 11.)) * uPx;
  for (int i = 0; i < 12; i++) { ivec2 q = ivec2(gl_FragCoord.xy + AROUND[i] * reach); vec4 a = T(q); if (a.a > 0. && a.b != id && D(B(q)) < d - uGap) { rim = true; break; } }
  if (rim) return vec4(uEdge, 1.);
  float w = max(1., .72 * uPx);
  for (int i = 0; i < 12; i += 3) {
    ivec2 o = ivec2(round(AROUND[i] * w)); vec4 a = T(p + o), bb = B(p + o);
    if (a.a == 0.) { line = 1.; continue; }
    if (a.b != id || (a.a > .7) != cap) { line = max(line, .9); continue; }
    if (cap) continue;
    float da = D(bb), db = D(B(p - o)); if (T(p - o).b == id && abs(da + db - 2. * d) > uGap * .16) line = max(line, .8);
    crease = max(crease, 1. - dot(n, Nn(bb)));
  }
  // Parts lean dark on whatever sits close behind them.
  for (int i = 1; i < 12; i += 2) { ivec2 q = ivec2(gl_FragCoord.xy + AROUND[i] * uPx * 5.); vec4 a = T(q); if (a.a > 0.) { float dz = d - D(B(q)); shut += smoothstep(uGap * .02, uGap * .3, dz) * smoothstep(uGap * 4., uGap, dz); } }
  float tone = t.r - shut * .055;
  vec3 ink = uInk, mid, light, hi = uEdge; float lo = .10, top = .80, angle = .7854, cell = uDot;
  bool dark = mat == 1. || mat == 2.;
  if (cap) {
    float turn = mod(floor(id * 255. + .5) * 2.399, 3.1416), k = dot(css, vec2(cos(turn), sin(turn))) / 5.;
    float bar = smoothstep(.62, .72, abs(fract(k) - .5) * 2.); vec3 c = mat == 5. ? mix(uBlue, mix(uBlue, uEdge, .45), bar * .8) : mix(uPink, sel ? uInk : uPinkDeep, bar * .85); return vec4(mix(c, uInk, line), 1.);
  }
  if (sel) { mid = uPink; light = uPink; hi = mix(uPink, uEdge, .45); tone = tone * .52 + .48; lo = .20; top = .74; }
  else if (dark) { mid = mix(uInk, uPaper, .30); light = mix(uInk, uPaper, .72); hi = uEdge; lo = .06; top = .78; }
  else if (mat == 3.) { mid = mix(uPaper, uInk, .30); light = uPaper; }
  else if (mat == 4.) { mid = mix(mix(uPaper, uYellow, .55), uInk, .26); light = mix(uPaper, uYellow, .34); hi = mix(uEdge, uYellow, .12); }
  else if (mat == 5.) { mid = uBlue; light = mix(uBlue, uEdge, .42); lo = .12; top = .62; }
  else if (mat == 6.) { mid = uTeal; light = mix(uTeal, uPaper, .28); hi = mix(uTeal, uEdge, .6); }
  else if (mat == 7.) { mid = mix(uPaper, uInk, .42); light = mix(uPaper, uInk, .16); hi = uPaper; }
  else if (mat == 8.) { mid = mix(uPaper, uInk, .55); light = mix(uPaper, uInk, .25); hi = uPaper; }
  else { mid = mix(uPaper, uInk, .14); light = uPaper; lo = .16; top = .70; }
  float k = (tone - lo) / (top - lo), grain = (n2(css * 1.7) - .5) * .045;
  vec3 flatTone = mix(mid, light, smoothstep(.40, .56, k)); flatTone = mix(flatTone, hi, smoothstep(.98, 1.08, k));
  vec3 c = mix(ink, flatTone, screen(css, clamp(k * 1.04 + (k < .96 ? grain : 0.), 0., 1.05), cell, angle));
  float cr = smoothstep(.10, .34, crease);
  vec3 stroke = dark && !sel ? uLineOnDark : uInk; float amount = dark && !sel ? max(line * .85, cr * .8) : max(line, cr * .85);
  return vec4(mix(c, stroke, amount), 1.);
}
void main() {
  size = textureSize(tTone, 0); ivec2 p = ivec2(gl_FragCoord.xy); vec2 css = gl_FragCoord.xy / uPx; vec4 g = C(p);
  if (g.a == 0.) { gl_FragColor = drawn(p, css); return; }
  // Something to look through: what is behind it, tinted by sparse blue dots, with its own contour and reflections.
  vec4 b = texelFetch(tBendClear, p, 0); vec4 behind = T(p).a > 0. ? drawn(p, css) : vec4(mix(uBlue, uEdge, .30), 1.);
  if (T(p).a > 0. && D(B(p)) < D(b)) { gl_FragColor = behind; return; }
  bool sel = g.a > .4 && g.a < .7 || g.a > .9; vec3 tint = sel ? uPink : uBlue;
  if (sel && T(p).a == 0.) behind.rgb = mix(uPink, uEdge, .25);
  if (g.a > .7) { gl_FragColor = vec4(sel ? uPink : mix(uBlue, uEdge, .3), 1.); return; }
  float line = 0.; float w = max(1., 1.1 * uPx); for (int i = 0; i < 12; i += 1) { vec4 a = C(p + ivec2(round(AROUND[i] * w))); if (a.a == 0. || a.b != g.b) line = 1.; }
  vec3 n = Nn(b); for (int i = 0; i < 12; i += 3) line = max(line, .7 * smoothstep(.12, .3, 1. - dot(n, Nn(texelFetch(tBendClear, clamp(p + ivec2(round(AROUND[i] * uPx)), ivec2(0), size - 1), 0)))));
  float dots = 1. - screen(css, .80 + .5 * max(0., g.r - .3) - (sel ? .3 : 0.), uDot, .7854);
  vec3 c = mix(behind.rgb, tint, dots * .85); c = mix(c, uEdge, smoothstep(.80, .84, g.r)); gl_FragColor = vec4(mix(c, uInk, line), 1.);
}`;
