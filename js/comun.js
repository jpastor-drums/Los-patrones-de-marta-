// Tiradores compartidos por la vista 3D y el patrón.
import { evalEdge, edgeLen } from './geo.js';
import { normal, nodeNormal } from './modelo.js';
export const SEAMC = ['#d6293e', '#1f6fd6', '#0f8f5f', '#c25a00', '#8b3fc4', '#007f93', '#b3286f', '#5c7300', '#3d47b8', '#8a4b2a'];
export const HEMC = '#111';
// lados y nodos ligados a una medida; de cada medida solo los más largos de cada pieza
export function bound(m) {
  const o = [];
  for (const q of m.pieces) {
    if (q.ex) continue; const n = q.nodes, by = {};
    n.forEach((a, i) => { const j = a.e ?? i; if (a.b && !(a.t > 0)) (by[a.b] ||= []).push({ pid: q.id, i, e: j, k: a.b, L: edgeLen(a, n[(i + 1) % n.length]) }); if (a.nb) o.push({ pid: q.id, i, e: j, k: a.nb, node: 1 }); });
    for (const k in by) { const M = Math.max(...by[k].map(s => s.L)), seen = []; for (const s of by[k].sort((a, b) => b.L - a.L)) { const v = normal(n, s.i, q.sgn); if (s.L < M * .45 || seen.some(w => w[0] * v[0] + w[1] * v[1] > .6)) continue; seen.push(v); o.push(s); } }
  }
  return o;
}
export const hpos = (q, h) => { const n = q.nodes; return h.node ? [n[h.i].x, n[h.i].y] : evalEdge(n[h.i], n[(h.i + 1) % n.length], .5); };
export const hnor = (q, h) => h.node ? nodeNormal(q.nodes, h.i, q.sgn) : normal(q.nodes, h.i, q.sgn);
export const num = (v, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('es-ES', { maximumFractionDigits: d });
export function chip(g, x, y, t, o = {}) {
  g.font = `600 ${o.s || 13}px Jost, system-ui, sans-serif`; const w = g.measureText(t).width + 14, h = (o.s || 13) + 10; g.save(); g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 6; g.fillStyle = o.bg || '#3f2e4e'; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 5); g.fill(); g.restore(); g.fillStyle = o.fg || '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y + .5);
}
export function knob(g, x, y, a, on, c = '#7c57a8') {      // tirador con flechas en la dirección a
  g.save(); g.translate(x, y); g.rotate(a); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 5; g.fillStyle = on ? c : '#fff'; g.beginPath(); g.arc(0, 0, on ? 11 : 9.5, 0, 7); g.fill(); g.shadowBlur = 0; g.strokeStyle = on ? '#fff' : c; g.lineWidth = 2; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(-2, -3.5); g.lineTo(-5.5, 0); g.lineTo(-2, 3.5); g.moveTo(2, -3.5); g.lineTo(5.5, 0); g.lineTo(2, 3.5); g.stroke(); g.restore();
}
export function dot(g, x, y, on, sq, c = '#7c57a8') { g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 4; g.fillStyle = on ? c : '#fff'; g.strokeStyle = on ? '#fff' : c; g.lineWidth = 2; g.beginPath(); const r = on ? 7 : sq ? 5.5 : 4.5; sq ? g.rect(x - r, y - r, 2 * r, 2 * r) : g.arc(x, y, r, 0, 7); g.fill(); g.shadowBlur = 0; g.stroke(); g.restore(); }
