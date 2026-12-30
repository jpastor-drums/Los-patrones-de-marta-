// Estampados y pintura de cada pieza (sirve para el 3D y para el patrón).
import { TAU, evalEdge, edgePts, bbox } from './geo.js';
import { extraNodes, panels } from './modelo.js';

export const ESTAMPADOS = { liso: 'Liso', vichy: 'Vichy', rayas: 'Rayas', milrayas: 'Mil rayas', ventana: 'Cuadro ventana', tartan: 'Escocés', lunares: 'Lunares', flores: 'Flores', hojas: 'Hojas', limones: 'Limones', espiga: 'Espiga', ondas: 'Ondas', terrazo: 'Terrazo', estrellas: 'Estrellas', foto: 'Mi tela (foto)' };
const mix = (a, b, t) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const tiles = new Map(); export const fotos = new Map();

function tile(f) {
  const k = [f.pr, f.c1, f.c2, f.c3, f.foto].join(); let t = tiles.get(k); if (t) return t;
  const s = 256, c = cv(s, s), g = c.getContext('2d'), A = f.c1, B = f.c2, C = f.c3 || B; g.fillStyle = A; g.fillRect(0, 0, s, s); g.fillStyle = B; g.strokeStyle = B; g.lineCap = 'round';
  const wrap = (x, y, r, fn) => { for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) { const X = x + i * s, Y = y + j * s; if (X > -r && X < s + r && Y > -r && Y < s + r) { g.save(); g.translate(X, Y); fn(); g.restore(); } } };
  const petal = (n, r, q, w) => { for (let i = 0; i < n; i++) { g.rotate(TAU / n); g.beginPath(); g.ellipse(0, -r, w, q, 0, 0, TAU); g.fill(); } };
  const leaf = (l, w) => { g.beginPath(); g.moveTo(0, -l); g.quadraticCurveTo(w, 0, 0, l); g.quadraticCurveTo(-w, 0, 0, -l); g.fill(); };
  let n = 1; // cuántas unidades base caben en la celda
  switch (f.pr) {
    case 'vichy': g.fillStyle = mix(A, B, .5); g.fillRect(0, 0, s / 2, s); g.fillRect(0, 0, s, s / 2); g.fillStyle = B; g.fillRect(0, 0, s / 2, s / 2); break;
    case 'rayas': g.fillRect(0, 0, s / 2, s); break;
    case 'milrayas': for (let i = 0; i < 8; i++) g.fillRect(i * s / 8, 0, s / 16, s); n = 2; break;
    case 'ventana': g.fillRect(0, 0, s * .07, s); g.fillRect(0, 0, s, s * .07); g.globalAlpha = .55; g.fillStyle = C; g.fillRect(s * .5, 0, s * .035, s); g.fillRect(0, s * .5, s, s * .035); break;
    case 'tartan': for (const v of [0, 1]) { g.save(); if (v) { g.translate(s, 0); g.rotate(Math.PI / 2); } g.globalAlpha = .5; g.fillStyle = B; g.fillRect(0, 0, s * .34, s); g.fillRect(s * .42, 0, s * .06, s); g.fillStyle = C; g.globalAlpha = .7; g.fillRect(s * .68, 0, s * .05, s); g.restore(); } n = 1.6; break;
    case 'lunares': wrap(s * .25, s * .25, 60, () => { g.beginPath(); g.arc(0, 0, s * .12, 0, TAU); g.fill(); }); wrap(s * .75, s * .75, 60, () => { g.beginPath(); g.arc(0, 0, s * .12, 0, TAU); g.fill(); }); break;
    case 'flores': n = 2.2; [[60, 62, 1, .2], [186, 44, .72, 1], [150, 160, 1.05, 2], [36, 196, .75, .5], [226, 226, .6, 1.4]].forEach(([x, y, k, r], i) => { wrap(x, y, 70, () => { g.rotate(r); g.fillStyle = C; g.save(); g.rotate(.5); g.translate(0, 30 * k); leaf(17 * k, 14 * k); g.restore(); g.save(); g.rotate(-1.1); g.translate(0, 30 * k); leaf(15 * k, 12 * k); g.restore(); g.fillStyle = B; petal(5, 15 * k, 14 * k, 11 * k); g.fillStyle = A; g.beginPath(); g.arc(0, 0, 6.5 * k, 0, TAU); g.fill(); }); }); break;
    case 'hojas': n = 2; [[64, 64, .4], [192, 90, -.7], [110, 190, 1.3], [226, 214, .2]].forEach(([x, y, r], i) => wrap(x, y, 80, () => { g.rotate(r); g.fillStyle = i % 2 ? C : B; leaf(46, 34); g.strokeStyle = A; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -36); g.lineTo(0, 44); for (const q of [-18, 0, 18]) { g.moveTo(0, q + 10); g.lineTo(11, q); g.moveTo(0, q + 10); g.lineTo(-11, q); } g.stroke(); })); break;
    case 'limones': n = 2.4; [[70, 70, .5], [196, 176, -.6]].forEach(([x, y, r]) => wrap(x, y, 90, () => { g.rotate(r); g.fillStyle = C; g.save(); g.translate(12, -50); g.rotate(.9); leaf(28, 24); g.restore(); g.fillStyle = B; g.beginPath(); g.ellipse(0, 0, 30, 40, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(0, 40, 8, 10, 0, 0, TAU); g.fill(); g.fillStyle = mix(B, '#ffffff', .45); g.beginPath(); g.ellipse(-11, -10, 5, 13, .3, 0, TAU); g.fill(); })); [[190, 50, 2], [66, 200, 1]].forEach(([x, y, r]) => wrap(x, y, 40, () => { g.rotate(r); g.fillStyle = C; leaf(24, 20); })); break;
    case 'espiga': g.lineWidth = s / 18; g.lineCap = 'butt'; for (let i = -9; i < 18; i++) { const y = i * s / 8; g.beginPath(); g.moveTo(0, y); g.lineTo(s / 4, y + s / 4); g.lineTo(s / 2, y); g.lineTo(s * .75, y + s / 4); g.lineTo(s, y); g.stroke(); } n = 1.4; break;
    case 'ondas': g.lineWidth = s / 14; for (let k = 0; k < 4; k++) for (let j = -1; j < 3; j++) { const y = (k + .5) * s / 4, x = j * s / 2 + (k % 2) * s / 4; g.beginPath(); g.arc(x + s / 4, y + s * .06, s / 4.4, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); } n = 1.6; break;
    case 'terrazo': { n = 2.4; let q = 11; const r = () => (q = q * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 26; i++) { const x = r() * s, y = r() * s, a = r() * 6, z = 5 + r() * 15; wrap(x, y, 30, () => { g.rotate(a); g.fillStyle = [B, C, mix(B, C, .5)][i % 3]; g.beginPath(); g.moveTo(-z, -z * .4); g.lineTo(z * .3, -z * .8); g.lineTo(z, z * .2); g.lineTo(-z * .1, z * .7); g.fill(); }); } break; }
    case 'estrellas': for (const [x, y, k] of [[.25, .25, 1], [.75, .75, 1], [.75, .25, .5], [.25, .75, .5]]) wrap(x * s, y * s, 50, () => { g.fillStyle = k < 1 ? C : B; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = (i % 2 ? 13 : 30) * k; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.fill(); }); n = 1.4; break;
    case 'foto': { const im = fotos.get(f.foto); if (im) { const k = s * 3 / Math.max(im.width, im.height), c2 = cv(Math.round(im.width * k), Math.round(im.height * k)); c2.getContext('2d').drawImage(im, 0, 0, c2.width, c2.height); t = { c: c2, n: 1, w: c2.width }; tiles.set(k, t); return t; } }
  }
  t = { c, n, w: s }; tiles.set(k, t); if (tiles.size > 80) tiles.delete(tiles.keys().next().value); return t;
}
export function clearTiles() { tiles.clear(); }
// relleno de tela: 1 unidad de usuario = 1 cm; px = resolución
export function fill(g, f, ppc = 40) {
  if (f.pr === 'liso') return f.c1; const t = tile(f), cm = (f.esc || 3) * t.n; let c = t.c; t.mips ||= [c];
  // copias reducidas para que rayas y cuadros finos no formen aguas al alejar
  for (let i = 0; c.width > 4 && c.width > cm * ppc * 1.5; i++) { if (!t.mips[i + 1]) { const m = cv(Math.max(2, c.width >> 1), Math.max(2, c.height >> 1)), h = m.getContext('2d'); h.imageSmoothingQuality = 'high'; h.drawImage(c, 0, 0, m.width, m.height); t.mips.push(m); } c = t.mips[i + 1]; }
  const p = g.createPattern(c, 'repeat'); p.setTransform(new DOMMatrix().rotate(f.giro || 0).scale(cm / c.width)); return p;
}
export const DIRIGIDO = p => !['liso', 'vichy', 'lunares', 'ventana', 'tartan', 'terrazo', 'estrellas'].includes(p);
export function path(g, n) {
  g.beginPath(); g.moveTo(n[0].x, n[0].y);
  for (let i = 0; i < n.length; i++) { const a = n[i], b = n[(i + 1) % n.length]; if (!a.c) g.lineTo(b.x, b.y); else { const dx = b.x - a.x, dy = b.y - a.y, c = a.c; g.bezierCurveTo(a.x + c[0] * dx - c[1] * dy, a.y + c[0] * dy + c[1] * dx, a.x + c[2] * dx - c[3] * dy, a.y + c[2] * dy + c[3] * dx, b.x, b.y); } } g.closePath();
}
function inset(g, q, i, d) {              // línea paralela a un lado, hacia dentro
  const a = q.nodes[i], b = q.nodes[(i + 1) % q.nodes.length], n = a.c ? 40 : 1, p = edgePts(a, b, n); g.beginPath();
  p.forEach((v, k) => { const u = p[Math.max(0, k - 1)], w = p[Math.min(n, k + 1)], x = w[0] - u[0], y = w[1] - u[1], l = Math.hypot(x, y) || 1, e = !a.c ? (k ? -d : d) : 0; g[k ? 'lineTo' : 'moveTo'](v[0] - y / l * d * q.sgn + x / l * e, v[1] + x / l * d * q.sgn + y / l * e); }); g.stroke();
}
export function drawExtra(g, d, e, ppc) {
  g.save(); g.translate(e.x, e.y); g.rotate((e.r || 0) * Math.PI / 180); const f = d.fab[d.pfab?.['ex' + e.id] || 'B'];
  if (e.k === 'texto') { g.fillStyle = e.color || d.fab.B.c1; g.font = `${e.st === 'cursiva' ? '600' : '700'} ${e.h}px ${e.st === 'cursiva' ? '"Dancing Script", cursive' : e.st === 'serif' ? 'Georgia, serif' : 'Jost, sans-serif'}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e.txt || 'A', 0, 0); }
  else { const n = extraNodes(e); path(g, n); g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 5; g.fillStyle = fill(g, f, ppc); g.fill(); g.restore(); g.save(); g.clip(); path(g, n); g.lineWidth = .9; g.strokeStyle = 'rgba(0,0,0,.10)'; g.stroke(); g.restore(); g.save(); g.scale((e.w - .8) / e.w, (e.h - .8) / e.h); path(g, n); g.setLineDash([.35, .25]); g.lineWidth = .09; g.strokeStyle = 'rgba(255,255,255,.8)'; g.stroke(); g.restore(); if (e.k === 'bolsillo') { g.setLineDash([.35, .25]); g.lineWidth = .09; g.strokeStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.moveTo(-e.w / 2, -e.h / 2 + 2); g.lineTo(e.w / 2, -e.h / 2 + 2); g.stroke(); } }
  g.restore();
}
// pinta la pieza terminada en un lienzo. inst: para adornos que solo van en una de las copias
export function paint(d, q, inst, max = 2048, reuse) {
  const b = q.bb, k = Math.min(max / Math.max(b.w, b.h), 40), W = Math.max(4, Math.round(b.w * k)), H = Math.max(4, Math.round(b.h * k)), c = reuse || cv(W, H); c.width = W; c.height = H;
  const g = c.getContext('2d'); g.scale(W / b.w, H / b.h); g.translate(-b.x, -b.y); g.fillStyle = fill(g, d.fab[q.fab], k); g.fillRect(b.x, b.y, b.w, b.h);
  const lum = parseInt(d.fab[q.fab].c1.slice(1, 3), 16) + parseInt(d.fab[q.fab].c1.slice(3, 5), 16) + parseInt(d.fab[q.fab].c1.slice(5, 7), 16), st = lum > 330 ? 'rgba(60,45,40,.34)' : 'rgba(255,255,255,.4)';
  if (q.cen) { g.save(); path(g, q.nodes); g.clip(); path(g, q.nodes); g.lineWidth = q.cen * 2; g.lineJoin = 'miter'; g.strokeStyle = fill(g, d.fab.B, k); g.stroke(); g.restore(); g.strokeStyle = st; g.setLineDash([.35, .25]); g.lineWidth = Math.max(.08, 1.2 / k); q.nodes.forEach((_, i) => { inset(g, q, i, q.cen + .15); inset(g, q, i, q.cen - .25); }); }
  g.strokeStyle = st; g.lineCap = 'butt';
  q.nodes.forEach((n, i) => { const a = q.al[i]; if (a.k === 'doble' || a.k === 'simple' || a.k === 'jareta') { g.setLineDash([]); g.save(); g.lineWidth = a.w * 2; g.strokeStyle = 'rgba(0,0,0,.035)'; g.beginPath(); edgePts(n, q.nodes[(i + 1) % q.nodes.length], n.c ? 24 : 1).forEach((p, j) => g[j ? 'lineTo' : 'moveTo'](p[0], p[1])); g.stroke(); g.restore(); g.setLineDash([Math.max(.35, 3 / k), Math.max(.25, 2 / k)]); g.lineWidth = Math.max(.08, 1.1 / k); inset(g, q, i, a.w * .92); if (a.k === 'jareta') inset(g, q, i, .3); } else if (a.k === 'seam') { g.setLineDash([]); g.beginPath(); edgePts(n, q.nodes[(i + 1) % q.nodes.length], n.c ? 24 : 1).forEach((p, j) => g[j ? 'lineTo' : 'moveTo'](p[0], p[1])); g.strokeStyle = 'rgba(0,0,0,.09)'; g.lineWidth = Math.max(1, 4 / k); g.stroke(); g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = Math.max(.28, 1.6 / k); g.stroke(); g.strokeStyle = st; } else if (a.k === 'bies') { g.setLineDash([]); g.lineWidth = 2.2; g.strokeStyle = fill(g, { ...d.fab.B, pr: 'liso' }); g.beginPath(); edgePts(n, q.nodes[(i + 1) % q.nodes.length], n.c ? 30 : 1).forEach((p, j) => g[j ? 'lineTo' : 'moveTo'](p[0], p[1])); g.stroke(); g.strokeStyle = st; } else if (a.k === 'fleco') { g.setLineDash([.16, .2]); g.lineWidth = a.w * 2; g.strokeStyle = 'rgba(0,0,0,.28)'; g.beginPath(); edgePts(n, q.nodes[(i + 1) % q.nodes.length], n.c ? 30 : 1).forEach((p, j) => g[j ? 'lineTo' : 'moveTo'](p[0], p[1])); g.stroke(); g.strokeStyle = st; } });
  const J = panels(q, d.fab[q.fab].ancho, d.fin.seam, d.fab[q.fab].sentido).joins || []; g.setLineDash([]); for (const j of J) { g.lineWidth = Math.max(.12, 1.4 / k); g.strokeStyle = 'rgba(0,0,0,.28)'; g.beginPath(); if ('x' in j) { g.moveTo(j.x, b.y); g.lineTo(j.x, b.y + b.h); } else { g.moveTo(b.x, j.y); g.lineTo(b.x + b.w, j.y); } g.stroke(); }
  for (const e of d.ex || []) if (e.pid === q.id && (inst === 0 || e.todas)) drawExtra(g, d, e, k);
  return c;
}
export function swatch(f, s = 44) { const c = cv(s * 2, s * 2), g = c.getContext('2d'); const k = s * 2 / Math.max(4, (f.esc || 3) * 2.6); g.scale(k, k); g.fillStyle = fill(g, f); g.fillRect(0, 0, 999, 999); return c; }
