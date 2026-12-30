// Vista del patrón: dibujo a escala, edición de medidas, puntos y costuras, y plan de corte.
import { bbox, evalEdge, edgeLen, inside, segDist, clamp, centroid, ctrl, edgePts } from './geo.js';
import { bound, hpos, hnor, num, chip, knob, dot, SEAMC } from './comun.js';
import { letter, normal, layout, panels } from './modelo.js';
import { fill, path, drawExtra } from './telas.js';

export class Patron {
  constructor(el, app) {
    this.el = el; this.g = el.getContext('2d'); this.app = app; this.v = { k: 2, x: 0, y: 0 }; this.pos = {}; this.dirty = true; this.vista = 'patron'; this.ptr = new Map(); this.tela = true;
    el.addEventListener('pointerdown', e => this.down(e)); el.addEventListener('pointermove', e => this.move(e)); el.addEventListener('pointerup', e => this.up(e)); el.addEventListener('pointercancel', e => this.up(e)); el.addEventListener('pointerleave', () => { if (!this.drag) { this.hot = null; app.hover(null); } });
    el.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = this.xy(e); this.zoom(x, y, Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016))); }, { passive: false }); el.addEventListener('dblclick', e => this.dbl(e));
    new ResizeObserver(() => { this.size(); this.fit(); }).observe(el); this.size(); const f = () => { if (this.dirty) { this.dirty = false; this.draw(); } requestAnimationFrame(f); }; requestAnimationFrame(f);
  }
  size() { const d = Math.min(devicePixelRatio || 1, 2); this.w = this.el.clientWidth || 10; this.h = this.el.clientHeight || 10; this.el.width = this.w * d; this.el.height = this.h * d; this.dpr = d; this.dirty = true; }
  css() { const s = this.probe ||= this.el.parentNode.appendChild(Object.assign(document.createElement('i'), { hidden: true })), q = k => { s.style.color = `var(${k})`; return getComputedStyle(s).color; }; return this._css = { paper: q('--paper') || '#fff', ink: q('--ink') || '#111', mut: q('--mut') || '#666', grid: q('--grid') || '#dfe7f5', grid2: q('--grid2') || '#bccbe6', piece: q('--piece') || '#fff' }; }
  S(x, y) { return [x * this.v.k + this.v.x, y * this.v.k + this.v.y]; }
  U(x, y) { return [(x - this.v.x) / this.v.k, (y - this.v.y) / this.v.k]; }
  xy(e) { const r = this.el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  zoom(x, y, f) { const k = clamp(this.v.k * f, .15, 60), r = k / this.v.k; this.v.x = x - (x - this.v.x) * r; this.v.y = y - (y - this.v.y) * r; this.v.k = k; this.manual = true; this.dirty = true; this.app.tip(null); }
  set(m, keep) { this.m = m; if (!keep || m.pieces.some(q => !this.pos[q.id])) { this.arrange(); if (!this.manual || !keep) this.fit(); } else if (!this.manual && !this.drag) { const a = [1e9, 1e9, -1e9, -1e9]; for (const q of m.pieces) { const o = this.pos[q.id], p = this.S(q.cb.x + o[0], q.cb.y + o[1]), r = this.S(q.cb.x + q.cb.w + o[0], q.cb.y + q.cb.h + o[1]); a[0] = Math.min(a[0], p[0]); a[1] = Math.min(a[1], p[1]); a[2] = Math.max(a[2], r[0]); a[3] = Math.max(a[3], r[1]); } const f = Math.max((a[2] - a[0]) / (this.w - 60 - this.pal()), (a[3] - a[1]) / (this.h - this.pads()[0] - this.pads()[1])); if (f > 1.02 || f < .72 || a[0] < 14 + this.pal() || a[1] < 54 || a[2] > this.w - 14 || a[3] > this.h - 40 || !this.app.snap) { if (!this.app.d.pos || !Object.keys(this.app.d.pos).length) this.arrange(); this.fit(); } } this.dirty = true; }
  arrange() {
    const P = this.m.pieces, A = 1, mx = Math.max(...P.map(q => Math.max(q.cb.w, q.cb.h))), g = mx * .13 + 2, items = [...P].filter(q => !q.ex).concat(P.filter(q => q.ex)); let best = null;
    const tw = items.reduce((s, q) => s + q.cb.w + g, 0); for (let f = 0; f < 24; f++) { const W = Math.max(mx * .5, tw) * (f + 1) / 24; if (W < Math.max(...items.map(q => q.cb.w))) continue; let x = 0, y = 0, r = 0, w = 0; const o = {}; for (const q of items) { if (x && x + q.cb.w > W + .1) { y += r + g; x = 0; r = 0; } o[q.id] = [x, y]; x += q.cb.w + g; r = Math.max(r, q.cb.h + g * .35); w = Math.max(w, x - g); } const s = Math.min((this.w - 60 - this.pal()) / w, (this.h - this.pads()[0] - this.pads()[1]) / (y + r)); if (!best || s > best.s * 1.02) best = { s, o }; }
    this.pos = {}; for (const q of items) { const p = best.o[q.id], u = this.app.d.pos?.[q.id]; this.pos[q.id] = u || [p[0] - q.cb.x, p[1] - q.cb.y]; }
  }
  fit() {
    if (!this.m) return; let b; if (this.vista === 'corte') { const L = this.lay(); b = { x: -8, y: -12, w: Math.max(...L.map(l => l.x + l.l.F)) + 16, h: Math.max(60, ...L.map(l => l.l.len + 6)) + 22 }; }
    else { const p = []; for (const q of this.m.pieces) { const o = this.pos[q.id]; if (o) p.push([q.cb.x + o[0], q.cb.y + o[1]], [q.cb.x + q.cb.w + o[0], q.cb.y + q.cb.h + o[1]]); } b = bbox(p); }
    const [T, F] = this.pads(), PL = this.vista === 'corte' ? 0 : this.pal(), M = 30, k = clamp(Math.min((this.w - PL - 2 * M) / b.w, (this.h - T - F) / b.h), .1, 26); this.v = { k, x: PL + (this.w - PL) / 2 - (b.x + b.w / 2) * k, y: T + (this.h - T - F) / 2 - (b.y + b.h / 2) * k }; this.manual = false; this.dirty = true;
  }
  pal() { const e = this.el.parentNode.querySelector('#pal'); return e && !e.hidden ? e.offsetWidth + 8 : 0; }
  pads() { const P = this.el.parentNode, h = q => P.querySelector(q)?.offsetHeight || 40; const o = P.querySelector('#opt'); return [h('.tb') + 40, h('.st') + 44 + (o && !o.hidden ? o.offsetHeight : 0)]; }
  lay() { const { d } = this.app, o = []; let x = 0; for (const s of ['A', 'B']) { const l = layout(d, this.m, s); if (l.items.length) { o.push({ s, l, x }); x += l.F + 18; } } return o; }
  local(q, u) { const o = this.pos[q.id] || [0, 0]; return [u[0] - o[0], u[1] - o[1]]; }
  at(x, y) { const u = this.U(x, y); return [...this.m.pieces].reverse().find(q => { const p = this.local(q, u); return inside(q.cut.length > 2 ? q.cut : q.poly.pts, p[0], p[1]) || inside(q.poly.pts, p[0], p[1]); }); }
  handles() {
    const { app, m } = this, o = []; if (app.tool2 && !app.nt) return o;
    if (app.mode === 'medidas') for (const h of bound(m)) { const q = m.pieces.find(r => r.id === h.pid), p = hpos(q, h), n = hnor(q, h); o.push({ t: 'par', ...h, u: p, n }); }
    if (app.mode === 'puntos') for (const q of m.pieces) { if (q.ex || q.id.startsWith('cen')) continue; q.nodes.forEach((n, i) => { o.push({ t: 'node', pid: q.id, i, u: [n.x, n.y] }); o.push({ t: 'edge', pid: q.id, i, u: evalEdge(n, q.nodes[(i + 1) % q.nodes.length], .5) }); }); const S = app.sel; if (S?.pid === q.id && S.t === 'edge' && q.nodes[S.i]?.c) { const a = q.nodes[S.i], b = q.nodes[(S.i + 1) % q.nodes.length], c = ctrl(a, b, a.c); o.push({ t: 'ctl', pid: q.id, i: S.i, j: 0, u: [c[0], c[1]], v: [a.x, a.y] }, { t: 'ctl', pid: q.id, i: S.i, j: 1, u: [c[2], c[3]], v: [b.x, b.y] }); } }
    return o;
  }
  hs(h) { const o = this.pos[h.pid]; return this.S(h.u[0] + o[0], h.u[1] + o[1]); }
  hit(x, y) { let b = null, B = 15; for (const h of this.handles()) { const s = this.hs(h), d = Math.hypot(s[0] - x, s[1] - y) + (h.t === 'edge' ? 3 : h.t === 'ctl' ? -3 : 0); if (d < B) { B = d; b = h; } } return b; }
  edgeAt(x, y, r = 9) { const u = this.U(x, y); let b = null, B = r / this.v.k; for (const q of this.m.pieces) { const p = this.local(q, u), { pts, ei } = q.poly; for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length], d = segDist(p[0], p[1], a[0], a[1], c[0], c[1]); if (d < B) { B = d; b = { pid: q.id, i: ei[i], t: 'edge', q }; } } } return b; }
  down(e) {
    if (e.button === 2 || !this.m) return; const [x, y] = this.xy(e), app = this.app; this.el.setPointerCapture(e.pointerId); this.ptr.set(e.pointerId, [x, y]); app.tip(null);
    if (this.ptr.size === 2) { if (this.drag?.h) app.end(); const [a, b] = [...this.ptr.values()]; this.drag = { pinch: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; return; }
    const pan = () => this.drag = { pan: 1, x, y, v: { ...this.v } }; if (this.vista === 'corte' || e.button === 1) return pan();
    const u = this.U(x, y), q = this.at(x, y), t = app.tool2;
    if (t === 'pluma') return app.penDown(u, e.shiftKey);
    if (t === 'recto') { this.drag = { recto: [u, u] }; return; }
    if (t === 'curva') { const h = this.edgeAt(x, y, 20); if (h && !h.q.ex) { app.begin(); app.select({ pid: h.pid, t: 'edge', i: h.i }); app.startNodes({ t: 'edge', pid: h.pid, i: h.i }); this.drag = { bend: h, x, y, u }; } else pan(); return; }
    if (t === 'del') { const h = this.hit(x, y); if (h?.t === 'node') { app.select({ pid: h.pid, t: 'node', i: h.i }); app.delPoint(); } else pan(); return; }
    if (t === 'redondo') { const h = this.hit(x, y); if (h?.t === 'node') app.corner(h.pid, h.i); else pan(); return; }
    if (t === 'add') { const h = this.hit(x, y); if (!(h && h.t === 'node')) { const g = this.edgeAt(x, y, 24); if (g && !g.q.ex) { const p = this.local(g.q, u); app.addPoint(g.pid, p[0], p[1]); } else pan(); return; } }
    if (t === 'cortar' || t === 'dibujar') { this.drag = { draw: [u], pid: q?.id }; return; }
    if (app.tool2 === 'coser') { const h = this.edgeAt(x, y, 16); if (h) app.sewClick(h.pid, h.i); else pan(); return; }
    if (app.tool2 === 'adornos') { if (q) { const p = this.local(q, u), ex = app.exAt(q.id, p[0], p[1]); if (ex) { app.begin(); app.select({ t: 'ex', id: ex.id }); this.drag = { ex, dx: ex.x - p[0], dy: ex.y - p[1], q }; return; } if (app.placing && !q.ex && q.sim) { app.placeEx(q.id, p[0], p[1]); return; } } app.select(null); return pan(); }
    let h = this.hit(x, y); if (!h) { const g = this.edgeAt(x, y); if (g) { const n = g.q.nodes[g.i]; if (app.mode === 'medidas' && n.b && !g.q.ex) h = { t: 'par', pid: g.pid, i: g.i, e: n.e ?? g.i, k: n.b, u: hpos(g.q, g), n: normal(g.q.nodes, g.i, g.q.sgn) }; else if (app.mode === 'puntos' && !g.q.ex) h = { t: 'edge', pid: g.pid, i: g.i, u: [0, 0] }; else if (app.mode === 'medidas') { app.select({ pid: g.pid, t: 'edge', i: g.i }); } } }
    if (h) { app.begin(); this.drag = { h, x, y, u }; if (h.t === 'par') { this.drag.v = +app.d.p[h.k]; this.drag.j = app.jac2(h); app.select({ pid: h.pid, t: h.node ? 'node' : 'edge', i: h.i }); } else { app.select({ pid: h.pid, t: h.t === 'ctl' ? 'edge' : h.t, i: h.i }); app.startNodes(h); } this.dirty = true; return; }
    if (q && app.mode === 'puntos' && !q.ex) { app.select({ pid: q.id, t: 'piece' }); this.drag = { mv: q.id, x, y, o: this.pos[q.id].slice() }; return; }
    if (!q) app.select(null); if (q) this.drag = { mv: q.id, x, y, o: this.pos[q.id].slice() }; else pan();
  }
  move(e) {
    const [x, y] = this.xy(e), app = this.app, D = this.drag; if (this.ptr.has(e.pointerId)) this.ptr.set(e.pointerId, [x, y]);
    this.mouse = [x, y]; if (!D) { if (!this.m || this.vista === 'corte') return; if (app.tool2 === 'pluma') { app.penMove(this.U(x, y), e.shiftKey); this.dirty = true; return; } let h = this.hit(x, y); const g = h ? null : this.edgeAt(x, y, app.tool2 === 'coser' ? 16 : app.nt ? 22 : 9); this.hot = h; const n = g && g.q.nodes[g.i]; this.el.style.cursor = ['cortar', 'dibujar', 'recto', 'pluma', 'add'].includes(app.tool2) ? 'crosshair' : app.tool2 ? 'pointer' : h || g && (app.mode === 'puntos' || n.b) ? 'grab' : ''; app.hover(h ? { pid: h.pid, i: h.i, t: h.node || h.t === 'node' ? 'node' : 'edge' } : g ? { pid: g.pid, i: g.i, t: 'edge' } : null); this.dirty = true; return; }
    this.dirty = true;
    if (D.pinch) { if (this.ptr.size < 2) return; const [a, b] = [...this.ptr.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; this.zoom(c[0], c[1], l / D.pinch); this.v.x += c[0] - D.c[0]; this.v.y += c[1] - D.c[1]; D.pinch = l; D.c = c; return; }
    if (D.pan) { this.v.x = D.v.x + x - D.x; this.v.y = D.v.y + y - D.y; this.manual = true; return; }
    const u = this.U(x, y);
    if (D.recto) { let [a] = D.recto, dx = u[0] - a[0], dy = u[1] - a[1], l = Math.hypot(dx, dy), g = Math.atan2(dy, dx), s = Math.round(g / (Math.PI / 4)) * Math.PI / 4; if (e.shiftKey || Math.abs(g - s) < .075) { l *= Math.cos(g - s); g = s; } D.ang = g; D.recto[1] = [a[0] + Math.cos(g) * l, a[1] + Math.sin(g) * l]; return; }
    if (D.bend) { if (!D.m && Math.hypot(x - D.x, y - D.y) < 4) return; D.m = 1; const p = this.local(D.bend.q, u); app.bend(D.bend.pid, D.bend.i, p[0], p[1]); return; }
    if (D.draw) { const l = D.draw[D.draw.length - 1]; if (Math.hypot(u[0] - l[0], u[1] - l[1]) * this.v.k > 3) D.draw.push(u); return; }
    if (D.mv) { if (Math.hypot(x - D.x, y - D.y) < 4 && !D.m) return; D.m = 1; this.pos[D.mv] = [D.o[0] + (x - D.x) / this.v.k, D.o[1] + (y - D.y) / this.v.k]; return; }
    if (D.ex) { const p = this.local(D.q, u); app.moveEx(D.ex.id, p[0] + D.dx, p[1] + D.dy); return; }
    if (D.h) { if (!D.moved && Math.hypot(x - D.x, y - D.y) < 3) return; D.moved = 1; const h = D.h, dx = u[0] - D.u[0], dy = u[1] - D.u[1];
      if (h.t === 'par') app.setParam(h.k, D.v + (D.j ? (dx * h.n[0] + dy * h.n[1]) / D.j : 0), true); else if (h.t === 'ctl') app.dragCtl(h, dx, dy); else app.dragNodes(dx, dy, e.shiftKey); }
  }
  up(e) {
    this.ptr.delete(e.pointerId); const D = this.drag; if (!D || D.pinch && this.ptr.size) return; this.drag = null; this.dirty = true; const app = this.app;
    if (D.recto) { const [a, b] = D.recto; if (Math.hypot(a[0] - b[0], a[1] - b[1]) * this.v.k < 12) return app.toast('Pulsa, arrastra de un lado a otro y suelta'); const hit = this.m.pieces.filter(q => !q.ex).map(q => { let n = 0; for (let i = 0; i <= 50; i++) if (inside(q.poly.pts, ...this.local(q, [a[0] + (b[0] - a[0]) * i / 50, a[1] + (b[1] - a[1]) * i / 50]))) n++; return [n, q]; }).sort((p, q) => q[0] - p[0])[0]; if (hit?.[0]) app.cut(hit[1].id, [this.local(hit[1], a), this.local(hit[1], b)]); else app.toast('La línea tiene que pasar por encima de una pieza'); return; }
    if (D.bend) { app.end(); if (!D.m) app.curve(); return; }
    if (D.draw) { if (D.draw.length < 4) return app.toast('Mantén pulsado y traza la línea'); if (app.tool2 === 'dibujar') app.drawn(D.draw); else { const q = this.m.pieces.find(r => r.id === D.pid) || this.m.pieces.find(r => D.draw.some(u => inside(r.poly.pts, ...this.local(r, u)))); if (q) app.cut(q.id, D.draw.map(u => this.local(q, u))); else app.toast('La línea tiene que cruzar una pieza'); } return; }
    if (D.mv && D.m) { app.d.pos = { ...app.d.pos, [D.mv]: this.pos[D.mv] }; app.save(); return; }
    if (D.ex) return app.end(); if (D.h) { app.end(); if (!D.moved && D.h.t === 'par') app.askParam(D.h.k, this.el, [D.x, D.y]); }
  }
  dbl(e) { if (this.app.tool2 === 'pluma') return this.app.penEnd(); if (this.app.mode !== 'puntos' || this.app.tool2 || this.vista !== 'patron') return; const [x, y] = this.xy(e), g = this.edgeAt(x, y, 14); if (g && !g.q.ex) { const p = this.local(g.q, this.U(x, y)); this.app.addPoint(g.pid, p[0], p[1]); } }
  grid(c) {
    const g = this.g, { k } = this.v, st = k > 9 ? 1 : k > 1.7 ? 5 : k > .8 ? 10 : 20, [x0, y0] = this.U(0, 0), [x1, y1] = this.U(this.w, this.h); g.lineWidth = 1;
    for (const [s, col] of [[st, c.grid], [st === 1 ? 5 : st * (st === 5 ? 2 : 5), c.grid2]]) { g.strokeStyle = col; g.beginPath(); for (let x = Math.ceil(x0 / s) * s; x < x1; x += s) { const X = Math.round(this.S(x, 0)[0]) + .5; g.moveTo(X, 0); g.lineTo(X, this.h); } for (let y = Math.ceil(y0 / s) * s; y < y1; y += s) { const Y = Math.round(this.S(0, y)[1]) + .5; g.moveTo(0, Y); g.lineTo(this.w, Y); } g.stroke(); }
    const L = [1, 5, 10, 20, 50, 100].find(v => v * k > 60) || 100; g.fillStyle = c.paper; g.globalAlpha = .9; g.fillRect(this.w - 118, this.h - 30, 110, 22); g.globalAlpha = 1; g.strokeStyle = c.ink; g.lineWidth = 2; const X = this.w - 16 - L * k > this.w - 118 ? this.w - 16 : this.w - 16; g.beginPath(); g.moveTo(X, this.h - 16); g.lineTo(X, this.h - 12); g.lineTo(X - L * k, this.h - 12); g.lineTo(X - L * k, this.h - 16); g.stroke(); g.fillStyle = c.ink; g.font = '600 13px Jost, sans-serif'; g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.fillText(L + ' cm', X, this.h - 18);
  }
  world(o) { const { k, x, y } = this.v, d = this.dpr; this.g.setTransform(k * d, 0, 0, k * d, (x + o[0] * k) * d, (y + o[1] * k) * d); }
  screen() { this.g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); }
  draw() {
    const g = this.g, c = this.css(); this.screen(); g.globalAlpha = 1; g.setLineDash([]); g.fillStyle = c.paper; g.fillRect(0, 0, this.w, this.h); if (!this.m) return; this.grid(c); if (this.vista === 'corte') return this.drawLay(c);
    const { app, m } = this, d = app.d, k = this.v.k, px = 1 / k;
    for (const q of m.pieces) {
      const o = this.pos[q.id]; if (!o) continue; this.world(o); const P = p => { g.beginPath(); p.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](v[0], v[1])); g.closePath(); };
      P(q.cut); g.save(); g.shadowColor = 'rgba(20,30,60,.22)'; g.shadowBlur = 10 * this.dpr; g.shadowOffsetY = 3 * this.dpr; g.fillStyle = c.piece; g.fill(); g.restore();
      if (this.tela) { g.globalAlpha = .2; g.fillStyle = fill(g, d.fab[q.fab], k * this.dpr); g.fill(); path(g, q.nodes); g.save(); g.clip(); g.globalAlpha = 1; g.fillStyle = c.piece; g.fill(); g.globalAlpha = .62; g.fillStyle = fill(g, d.fab[q.fab], k * this.dpr); g.fill(); g.globalAlpha = 1; if (q.cen) { g.lineWidth = q.cen * 2; g.strokeStyle = c.piece; g.stroke(); g.globalAlpha = .62; g.strokeStyle = fill(g, d.fab.B, k * this.dpr); g.stroke(); } g.restore(); g.globalAlpha = 1; }
      for (const e of d.ex || []) if (e.pid === q.id) { g.globalAlpha = .92; drawExtra(g, d, e, k * this.dpr); g.globalAlpha = 1; }
      P(q.cut); g.strokeStyle = c.ink; g.lineWidth = 1.7 * px; g.setLineDash([]); g.stroke();
      // línea terminada, lado a lado
      q.nodes.forEach((n, i) => { const b = q.nodes[(i + 1) % q.nodes.length], a = q.al[i], L = m.letters[q.id + '|' + n.lab]; g.beginPath(); edgePts(n, b, n.c ? 24 : 1).forEach((v, j) => g[j ? 'lineTo' : 'moveTo'](v[0], v[1])); g.lineWidth = (L != null ? 2.6 : 1.4) * px; g.strokeStyle = L != null ? SEAMC[L % 10] : c.ink; g.setLineDash(L != null ? [] : [6 * px, 4 * px]); g.stroke(); });
      g.setLineDash([10 * px, 3 * px, 2 * px, 3 * px]); g.strokeStyle = c.mut; g.lineWidth = 1.2 * px;
      if (q.cb.w * k > 90) { for (const f of q.folds || []) { g.beginPath(); f[2] ? (g.moveTo(q.bb.x, f[0]), g.lineTo(q.bb.x + q.bb.w, f[0])) : (g.moveTo(f[0], q.bb.y), g.lineTo(f[0], q.bb.y + q.bb.h)); g.stroke(); } }
      const J = panels(q, d.fab[q.fab].ancho, d.fin.seam, d.fab[q.fab].sentido).joins || []; g.strokeStyle = '#d6293e'; for (const j of J) { g.beginPath(); 'x' in j ? (g.moveTo(j.x, q.cb.y), g.lineTo(j.x, q.cb.y + q.cb.h)) : (g.moveTo(q.cb.x, j.y), g.lineTo(q.cb.x + q.cb.w, j.y)); g.stroke(); } g.setLineDash([]);
      this.screen(); this.labels(q, o, c, J.length);
    }
    // resaltados
    for (const [s, col] of [[app.hov, '#e58ab4'], [app.sel, '#7c57a8'], [app.sew && { ...app.sew, t: 'edge' }, '#d6293e']]) { const q = s?.pid && m.pieces.find(r => r.id === s.pid); if (!q || s.i == null || !q.nodes[s.i] || s.t === 'ex') continue; const o = this.pos[q.id], n = q.nodes[s.i]; if (s.t === 'node') continue; g.beginPath(); edgePts(n, q.nodes[(s.i + 1) % q.nodes.length], n.c ? 24 : 1).forEach((v, j) => { const z = this.S(v[0] + o[0], v[1] + o[1]); g[j ? 'lineTo' : 'moveTo'](z[0], z[1]); }); g.lineCap = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 7.5; g.stroke(); g.strokeStyle = col; g.lineWidth = 4.5; g.stroke(); g.lineCap = 'butt'; }
    if (app.sel?.t === 'ex') { const e = app.exBy(app.sel.id), o = e && this.pos[e.pid]; if (o) { const s = this.S(e.x + o[0], e.y + o[1]); g.save(); g.translate(...s); g.rotate((e.r || 0) * Math.PI / 180); g.strokeStyle = '#7c57a8'; g.lineWidth = 2; g.setLineDash([5, 4]); g.strokeRect(-e.w * k / 2 - 3, -e.h * k / 2 - 3, e.w * k + 6, e.h * k + 6); g.restore(); } }
    const act = this.drag?.h || this.hot, S = app.sel; let lab = null;
    for (const h of this.handles()) { const s = this.hs(h), on = act && act.t === h.t && act.pid === h.pid && act.i === h.i && act.k === h.k && act.j === h.j && act.node === h.node || S && S.t === h.t && S.pid === h.pid && S.i === h.i;
      if (h.t === 'par') { knob(g, s[0], s[1], Math.atan2(h.n[1], h.n[0]), on); if (on) lab = [s, h]; } else if (h.t === 'ctl') { const o = this.pos[h.pid], a = this.S(h.v[0] + o[0], h.v[1] + o[1]); g.strokeStyle = '#7c57a8'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(...a); g.lineTo(...s); g.stroke(); dot(g, s[0], s[1], on, 0, '#d6293e'); } else dot(g, s[0], s[1], on, h.t === 'node'); }
    if (lab) { const q = app.par(lab[1].k), n = lab[1].n; if (q) chip(g, clamp(lab[0][0] - n[0] * 10, 80, this.w - 80), lab[0][1] - n[1] * 28 - (Math.abs(n[1]) < .5 ? 24 : 0), `${q.l}: ${num(d.p[q.k])}${q.u || ' cm'}`); }
    if (this.drag?.h && this.drag.h.t === 'node' && S) { const q = m.pieces.find(r => r.id === S.pid), n = q?.nodes[S.i]; if (n) { const o = this.pos[q.id], s = this.S(n.x + o[0], n.y + o[1]), a = q.nodes[(S.i + q.nodes.length - 1) % q.nodes.length]; chip(g, s[0], s[1] - 24, `${num(edgeLen(a, n))} | ${num(edgeLen(n, q.nodes[(S.i + 1) % q.nodes.length]))} cm`); } }
    const ln = (p, c, w, ds = []) => { g.beginPath(); p.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](...v)); g.strokeStyle = c; g.lineWidth = w; g.setLineDash(ds); g.stroke(); g.setLineDash([]); };
    if (app.st?.guide) for (const [pid, ax, v] of app.st.guide) { const o = this.pos[pid]; if (!o) continue; const z = ax ? this.S(0, v + o[1])[1] : this.S(v + o[0], 0)[0]; ln(ax ? [[0, z], [this.w, z]] : [[z, 0], [z, this.h]], '#a04a32', 1.3, [5, 4]); }
    if (app.tool2 === 'add' && !this.drag && app.hov?.t === 'edge' && this.mouse) { const q = m.pieces.find(r => r.id === app.hov.pid); if (q && !q.ex) { const p = this.local(q, this.U(...this.mouse)), b = app.near(q, p[0], p[1]), v = evalEdge(q.nodes[b[0]], q.nodes[(b[0] + 1) % q.nodes.length], b[1]), o = this.pos[q.id], z = this.S(v[0] + o[0], v[1] + o[1]); dot(g, z[0], z[1], 1, 0); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(z[0] - 4, z[1]); g.lineTo(z[0] + 4, z[1]); g.moveTo(z[0], z[1] - 4); g.lineTo(z[0], z[1] + 4); g.stroke(); } }
    if (this.drag?.recto) { const [a, b] = this.drag.recto, A = this.S(...a), B = this.S(...b), L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, u = [(B[0] - A[0]) / L * 2000, (B[1] - A[1]) / L * 2000]; ln([[A[0] - u[0], A[1] - u[1]], [B[0] + u[0], B[1] + u[1]]], 'rgba(160,74,50,.35)', 1.5, [6, 5]); ln([A, B], '#fff', 6); ln([A, B], '#a04a32', 3, [9, 5]); const d = Math.abs(Math.round((this.drag.ang || 0) * 180 / Math.PI)) % 180; chip(g, B[0], B[1] - 24, d === 0 ? 'Horizontal' : d === 90 ? 'Vertical' : d + '°'); }
    if (app.pen) { g.save(); g.globalAlpha = .72; g.fillStyle = c.paper; g.fillRect(0, 0, this.w, this.h); g.restore(); const P = app.pen, p = P.pts.map(v => this.S(...v)), c1 = P.cur && this.S(...P.cur); if (c1) { ln([p[p.length - 1], c1], 'rgba(124,87,168,.6)', 2.5, [7, 5]); for (const [ax, v] of P.guide || []) { const z = this.S(v, v)[ax]; ln(ax ? [[0, z], [this.w, z]] : [[z, 0], [z, this.h]], '#a04a32', 1.2, [5, 4]); } } if (p.length > 1) { if (p.length > 2) { g.beginPath(); p.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](...v)); g.fillStyle = 'rgba(124,87,168,.12)'; g.fill(); } ln(p, '#7c57a8', 3); }
      const lb = (a, b, A, B) => { const L = Math.hypot(a[0] - b[0], a[1] - b[1]); if (L * k > 34) chip(g, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - 15, num(L) + ' cm', { s: 12 }); }; for (let i = 1; i < p.length; i++) lb(P.pts[i - 1], P.pts[i], p[i - 1], p[i]); if (c1) lb(P.pts[P.pts.length - 1], P.cur, p[p.length - 1], c1); p.forEach((v, i) => dot(g, v[0], v[1], i === 0 && p.length > 2, 1)); if (P.close) chip(g, p[0][0], p[0][1] - 24, 'Cerrar'); }
    if (this.drag?.draw) { const p = this.drag.draw.map(u => this.S(...u)); for (const [cl, w, ds] of [['#fff', 5, []], ['#d6293e', 2.5, [8, 5]]]) { g.beginPath(); p.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](...v)); g.strokeStyle = cl; g.lineWidth = w; g.setLineDash(ds); g.stroke(); } g.setLineDash([]); }
  }
  labels(q, o, c, joins) {
    const g = this.g, k = this.v.k, { m, app } = this, n = q.nodes, W = q.cb.w * k, H = q.cb.h * k;
    const txt = (x, y, t, a = 0, f = '600 13px Jost, sans-serif', col = c.ink) => { g.save(); g.translate(x, y); g.rotate(a); g.font = f; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = c.paper; g.strokeText(t, 0, 0); g.fillStyle = col; g.fillText(t, 0, 0); g.restore(); };
    const seen = new Set(), circ = n.length === 4 && n.every(a => a.c) && Math.abs(q.bb.w - q.bb.h) < .2;
    n.forEach((a, i) => { const b = n[(i + 1) % n.length], L = edgeLen(a, b), p = evalEdge(a, b, .5), v = normal(n, i, q.sgn), s = this.S(p[0] + o[0] + v[0] * q.al[i].m, p[1] + o[1] + v[1] * q.al[i].m); let an = Math.atan2(v[0], -v[1]); if (an > 1.6) an -= Math.PI; if (an < -1.6) an += Math.PI; if (an > 1.55) an -= Math.PI;
      if (!circ && L * k > 40 && !(a.c && n.length > 7) && (!a.c || Math.min(W, H) > 120)) txt(s[0] + v[0] * 13, s[1] + v[1] * 13, num(L), an);
      const le = m.letters[q.id + '|' + a.lab]; if (le != null && !seen.has(a.lab) && L * k > 16) { seen.add(a.lab); const e = evalEdge(a, b, L * k > 90 ? .25 : .5), z = this.S(e[0] + o[0] - v[0] * 13 / k, e[1] + o[1] - v[1] * 13 / k); g.fillStyle = SEAMC[le % 10]; g.beginPath(); g.arc(z[0], z[1], 9, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '700 12px Jost, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letter(le), z[0], z[1] + .5); } });
    let [cx, cy] = centroid(q.poly.pts); if (!inside(q.poly.pts, cx, cy)) { cx = q.bb.cx; cy = q.bb.cy; } const big = W > 150 && H > 92, s = this.S(cx + o[0], cy + o[1]), u = q.qty * (app.d.uds || 1), l1 = q.name, l2 = `Cortar ${u}${joins ? ` · ${joins + 1} paños` : ''}`, l3 = circ ? `Ø ${num(q.cb.w)} cm` : `${num(q.cb.w)} × ${num(q.cb.h)} cm`;
    if (big) { const w = 156; g.fillStyle = c.piece; g.globalAlpha = .9; g.beginPath(); g.roundRect(s[0] - w / 2, s[1] - 31, w, 62, 6); g.fill(); g.globalAlpha = 1; g.fillStyle = c.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 16px Jost, sans-serif'; g.fillText(l1, s[0], s[1] - 18, w - 10); g.font = '600 14px Jost, sans-serif'; g.fillText(l3, s[0], s[1] + 1); g.font = '500 13px Jost, sans-serif'; g.fillStyle = c.mut; g.fillText(l2, s[0], s[1] + 19);
      { const h = q.hilo, x = s[0] + (h ? 0 : w / 2 + 14), y = s[1] + (h ? 46 : 0); if (h ? H > 170 : W > w + 60) { g.save(); g.translate(x, y); if (h) g.rotate(Math.PI / 2); g.strokeStyle = c.piece; g.lineWidth = 5; for (let z = 0; z < 2; z++) { g.beginPath(); g.moveTo(0, -26); g.lineTo(0, 26); g.moveTo(-4, -20); g.lineTo(0, -27); g.lineTo(4, -20); g.moveTo(-4, 20); g.lineTo(0, 27); g.lineTo(4, 20); g.stroke(); g.strokeStyle = c.ink; g.lineWidth = 1.5; } g.restore(); } } }
    else { const z = this.S(q.cb.cx + o[0], q.cb.y + q.cb.h + o[1]), y = z[1] + 34; g.font = '600 13px Jost, sans-serif'; const mx = Math.max(60, W + 26); let t = [`${l1} · ${l3} · ×${u}`, `${l3} · ×${u}`, l3].find(v => g.measureText(v).width <= mx) || l3; txt(z[0], y, t); }
  }
  drawLay(c) {
    const g = this.g, d = this.app.d, L = this.lay(), k = this.v.k, px = 1 / k;
    for (const { s, l, x } of L) {
      this.world([x, 0]); const R = Math.max(l.len + 4, 20); g.fillStyle = c.piece; g.fillRect(0, 0, l.F, R); g.globalAlpha = .42; g.fillStyle = fill(g, d.fab[s], k * this.dpr); g.fillRect(0, 0, l.F, R); g.globalAlpha = 1; g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(0, 0, 1, R); g.fillRect(l.F - 1, 0, 1, R); g.strokeStyle = c.ink; g.lineWidth = 1.5 * px; g.strokeRect(0, 0, l.F, R);
      l.items.forEach((it) => { const o = [x + 1 + it.x, it.y]; this.world(o); const p = it.r ? it.it.p.map(([a, b]) => [it.it.b.y + it.it.b.h - b, a - it.it.b.x]) : it.it.p.map(([a, b]) => [a - it.it.b.x, b - it.it.b.y]); g.beginPath(); p.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](v[0], v[1])); g.closePath(); g.fillStyle = c.piece; g.globalAlpha = .9; g.fill(); g.globalAlpha = .55; g.fillStyle = fill(g, d.fab[s], k * this.dpr); g.fill(); g.globalAlpha = 1; g.strokeStyle = c.ink; g.lineWidth = 1.6 * px; g.stroke(); this.screen(); const w = it.r ? it.it.b.h : it.it.b.w, h = it.r ? it.it.b.w : it.it.b.h, z = this.S(o[0] + w / 2, o[1] + h / 2), t = it.it.q.name + (it.it.part ? ` ${it.it.part}` : ''); if (w * k > 46 && h * k > 18) { g.font = '700 14px Jost, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = c.piece; g.strokeText(t, z[0], z[1], w * k - 6); g.fillStyle = c.ink; g.fillText(t, z[0], z[1], w * k - 6); if (h * k > 44) { g.font = '500 13px Jost, sans-serif'; const q = `${num(it.it.b.w)} × ${num(it.it.b.h)}`; g.strokeText(q, z[0], z[1] + 17, w * k - 6); g.fillText(q, z[0], z[1] + 17, w * k - 6); } } });
      this.screen(); const a = this.S(x, 0), b = this.S(x + l.F, 0), e = this.S(x, R); g.fillStyle = c.ink; g.font = '700 15px Jost, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(`Tela ${s === 'A' ? '1' : '2'} · ancho ${num(l.F)} cm`, (a[0] + b[0]) / 2, a[1] - 9); g.save(); g.translate(a[0] - 9, (a[1] + e[1]) / 2); g.rotate(-Math.PI / 2); g.fillText(`${num(l.len / 100, 2)} m ocupados · comprar ${num(l.m)} m`, 0, 0); g.restore();
    }
  }
}
