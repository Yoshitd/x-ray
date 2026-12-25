// Line icons for the interface and the app icon: a printed ball with a wedge cut out of it.
const PATHS = {
  camera: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM8.5 13.2a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0', picture: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15 9h.01',
  play: 'M8 5.5v13l10.5-6.5z', back: 'M16 5.5v13L5.5 12z', stop: 'M7 7h10v10H7z', close: 'M6 6l12 12M18 6 6 18', shelf: 'M4 6h16M4 12h16M4 18h16',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0', reset: 'M5 12a7 7 0 1 0 2.2-5.1M5 4.5V9h4.5',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', trash: 'M4.5 6.5h15M9.5 6.5v-3h5v3M6.5 6.5l1 14h9l1-14M10 10.5v6M14 10.5v6', pen: 'M4 20l1-4.5L16 4.5 19.5 8 8.5 19z', more: 'M5 12h.01M12 12h.01M19 12h.01',
  warn: 'M12 4 2.8 20h18.4zM12 10v5M12 17.6v.01', down: 'M6 9.5l6 6 6-6',
};
const NS = 'http://www.w3.org/2000/svg';
export function icon(name) {
  const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('class', 'k-svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', PATHS[name]); s.append(p); return s;
}

/** Paints the app icon. c: {bg, ink, paper, edge, pink, deep} */
export function drawIcon(g, n, c) {
  const m = n * 0.09, w = n - 2 * m, x = n / 2, y = n / 2, r = n * 0.3, from = -0.34 * Math.PI, to = 0.06 * Math.PI;
  g.save(); g.beginPath(); g.roundRect(m, m, w, w, n * 0.18); g.fillStyle = c.bg; g.fill(); g.clip();
  const ball = () => { g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, to, from); g.closePath(); };
  g.save(); g.translate(n * 0.035, n * 0.04); g.beginPath(); g.arc(x, y, r + n * 0.022, 0, 7); g.fillStyle = 'rgb(0 0 0 / .55)'; g.fill(); g.restore();
  g.beginPath(); g.arc(x, y, r + n * 0.022, 0, 7); g.fillStyle = c.edge; g.fill();
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c.pink; g.fill();
  g.save(); g.clip(); g.strokeStyle = c.deep; g.lineWidth = n * 0.012; for (let k = -n; k < n; k += n * 0.038) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + n, n); g.stroke(); } g.restore();
  g.save(); ball(); g.fillStyle = c.paper; g.fill(); g.clip(); g.fillStyle = c.ink; const s = n * 0.034;
  for (let i = -30; i < 30; i++) for (let j = -30; j < 30; j++) { const px = x + (i + j) * s * 0.7, py = y + (i - j) * s * 0.7, nx = (px - x) / r, ny = (py - y) / r, d2 = nx * nx + ny * ny; if (d2 > 1.1) continue; const lit = Math.max(0, -0.5 * nx - 0.62 * ny + 0.6 * Math.sqrt(Math.max(0, 1 - d2))); g.beginPath(); g.arc(px, py, s * 0.72 * Math.min(1, Math.max(0, 1.02 - lit * 1.12)), 0, 7); g.fill(); }
  g.restore(); ball(); g.strokeStyle = c.ink; g.lineWidth = n * 0.012; g.lineJoin = 'round'; g.stroke(); g.restore();
}
