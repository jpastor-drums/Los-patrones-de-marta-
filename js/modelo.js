// Del diseño (medidas + retoques a mano) al patrón final y a la malla que se simula.
import { PLANTILLAS as T } from './plantillas.js';
import { N, evalEdge, edgeLen, splitEdge, offsetOutline, toPoly, bbox, area, mesh, locator, clamp, orient, clipX } from './geo.js';

export const HEMS = { doble: ['Dobladillo doble', 2], simple: ['Dobladillo sencillo', 1], bies: ['Ribete al bies', 0], fleco: ['Fleco', 1], zigzag: ['Corte sin remate', 0] };
const strip = n => { const { x, y, c, ...r } = n; return r; };

// piezas con los retoques aplicados
export function evaluate(d) {
  const m = T[d.t].build(d.p, d); m.seams ||= []; m.obj ||= []; m.sim ||= {}; m.steps ||= []; m.notions ||= []; m.h3 ||= []; m.bands ||= [];
  for (const q of m.pieces) {
    q.base = q.nodes; const md = d.mods?.[q.id];
    if (md) q.nodes = applyMods(q.base, md);
    q.fab = d.pfab?.[q.id] || q.fab || 'A'; q.sim ??= true; q.qty ??= q.inst?.length || 1;
    q.sgn = orient(q.nodes);
    const al = q.nodes.map((_, i) => allow(d, q, i)); q.al = al;
    q.cut = offsetOutline(q.nodes, al.map(a => a.m), i => ingl(d, q, i));
    q.poly = toPoly(q.nodes); q.bb = bbox(q.poly.pts); q.cb = bbox(q.cut); q.area = Math.abs(area(q.poly.pts));
  }
  for (const e of d.ex || []) if (e.k !== 'texto') { const q = m.pieces.find(p => p.id === e.pid); if (!q) continue; const nd = extraNodes(e), al = nd.map(() => ({ ty: 'seam', m: d.fin.seam })); if (e.k === 'bolsillo') al[0] = { ty: 'hem', m: 3 }; const cut = offsetOutline(nd, al.map(a => a.m)), poly = toPoly(nd); m.pieces.push({ id: 'ex' + e.id, ex: e, name: e.k === 'bolsillo' ? 'Bolsillo' : 'Aplique', nodes: nd, base: nd, sim: false, fab: d.pfab?.['ex' + e.id] || 'B', qty: q.inst.length > 1 && !e.todas ? 1 : q.inst.length, al, cut, poly, bb: bbox(poly.pts), cb: bbox(cut), sgn: 1, area: Math.abs(area(poly.pts)) }); }
  // letras de costura
  m.letters = {}; let L = 0;
  for (const s of m.seams) { const a = s[0] + '|' + s[2], b = s[3] + '|' + s[5], k = m.letters[a] ?? m.letters[b] ?? L++; m.letters[a] = m.letters[b] = k; }
  return m;
}
export const letter = i => String.fromCharCode(65 + i % 26) + (i >= 26 ? Math.floor(i / 26) : '');
import { SHAPES } from './geo.js';
export function extraNodes(e) {
  const o = { ty: 'seam' }, n = e.k === 'bolsillo' ? null : SHAPES[e.f || 'corazon'][1](e.w, e.h, o);
  if (n) return n.map(q => ({ ...q, ty: 'seam' }));
  const x = e.w / 2, y = e.h / 2, r = Math.min(e.w, e.h) * .18; return [N(-x, -y, { ty: 'hem' }), N(x, -y, o), N(x, y - r, o), N(x - r, y, o), N(-x + r, y, o), N(-x, y - r, o)];
}
export function applyMods(b, md) {
  const n = md.map(q => { const A = b[q.e % b.length], B = b[(q.e + 1) % b.length], p = evalEdge(A, B, q.t); return { ...strip(A), ...(q.o || {}), pin: q.t === 0 ? A.pin : 0, nb: undefined, x: p[0] + q.dx, y: p[1] + q.dy, c: q.c ? q.c.slice() : null, e: q.e, t: q.t }; });
  return n;
}
export const bake = b => b.map((q, i) => ({ e: i, t: 0, dx: 0, dy: 0, c: q.c ? q.c.slice() : null }));

export function allow(d, q, i) {
  const n = q.nodes[i], o = d.edge?.[q.id + ':' + (n.e ?? i)], ty = o?.ty || n.ty, f = d.fin; let m = 0, k = 'raw';
  if (o?.m != null) return { ty, m: o.m, k: ty === 'hem' ? 'doble' : ty, w: o.m / 2, own: 1 };
  if (ty === 'seam') return { ty, m: f.seam, k: 'seam' };
  if (ty === 'hem') {
    if (n.el) { const w = n.hw || 1.5; return { ty, m: w + 1, k: 'jareta', w }; }
    if (n.hw) return { ty, m: n.hw * 2, k: 'doble', w: n.hw };
    k = f.hem; const w = k === 'doble' && q.nodes.some(r => r.c && r.ty === 'hem' && !r.hw) ? Math.min(f.w, 1) : f.w; m = HEMS[k][1] * w; return { ty, m, k, w };
  }
  return { ty, m: 0, k };
}
function ingl(d, q, i) {
  const n = q.nodes.length, a = q.al[(i + n - 1) % n], b = q.al[i]; if (!d.fin.ingl || a.k !== 'doble' || b.k !== 'doble') return false;
  const A = q.nodes[(i + n - 1) % n], B = q.nodes[i], C = q.nodes[(i + 1) % n]; if (A.c || B.c) return false;
  const v = [A.x - B.x, A.y - B.y], u = [C.x - B.x, C.y - B.y], g = Math.acos(clamp((v[0] * u[0] + v[1] * u[1]) / Math.hypot(...v) / Math.hypot(...u), -1, 1)) * 180 / Math.PI; return g > 55 && g < 150;
}
// cuánto se mueve el lado (o nodo) i hacia fuera por cada unidad de la medida k
export function jac(d, q, i, k, node) {
  const P = +d.p[k], e = Math.max(.05, Math.abs(P) * .004), f = v => T[d.t].build({ ...d.p, [k]: v }, d).pieces.find(r => r.id === q.id)?.nodes;
  let a = f(P), b = f(P + e); if (!b || b.length !== q.base.length) return 0;
  const n = a.length, M = s => node ? [s[i].x, s[i].y] : evalEdge(s[i], s[(i + 1) % n], .5), p = M(a), r = M(b), v = node ? nodeNormal(a, i, q.sgn) : normal(a, i, q.sgn);
  const j = ((r[0] - p[0]) * v[0] + (r[1] - p[1]) * v[1]) / e; return Math.abs(j) < .05 ? .3 : j;
}
export function normal(n, i, s) { const a = n[i], b = n[(i + 1) % n.length], p = evalEdge(a, b, .48), q = evalEdge(a, b, .52), x = q[0] - p[0], y = q[1] - p[1], l = Math.hypot(x, y) || 1; return [y / l * s, -x / l * s]; }
export function nodeNormal(n, i, s) {
  const k = n.length, a = n[(i + k - 1) % k], b = n[i], c = n[(i + 1) % k], p = evalEdge(a, b, .97), q = evalEdge(b, c, .03);
  const u = [b.x - p[0], b.y - p[1]], v = [q[0] - b.x, q[1] - b.y], f = w => { const l = Math.hypot(...w) || 1; return [w[1] / l * s, -w[0] / l * s]; }, A = f(u), B = f(v), l = Math.hypot(A[0] + B[0], A[1] + B[1]) || 1; return [(A[0] + B[0]) / l, (A[1] + B[1]) / l];
}

// ---------- malla cosida ----------
const chainOf = (q, lab) => { const n = q.nodes, k = n.length, id = []; for (let i = 0; i < k; i++) if (n[i].lab === lab) id.push(i); if (!id.length) return null; let s = id.findIndex((v, j) => !id.includes((v + k - 1) % k)); if (s < 0) s = 0; const o = []; for (let v = id[s]; id.includes(v) && !o.includes(v); v = (v + 1) % k) o.push(v); return o; };

export function weld(m, target) {
  const ps = m.pieces.filter(q => q.sim && q.inst), by = Object.fromEntries(ps.map(q => [q.id, q]));
  const tot = ps.reduce((s, q) => s + q.area * q.inst.length, 0), h = Math.max(1.05, Math.sqrt(tot / target / .866));
  const CH = {}, get = (id, lab) => { const k = id + '|' + lab; if (k in CH) return CH[k]; const q = by[id], e = q && chainOf(q, lab); if (!e) return CH[k] = null; const n = q.nodes, L = e.map(i => edgeLen(n[i], n[(i + 1) % n.length])), T = L.reduce((a, b) => a + b, 0), br = [0]; L.forEach(l => br.push(br[br.length - 1] + l / T)); return CH[k] = { k, q, e, L: T, br, nb: [], root: null, rev: 0 }; };
  const end = (c, inst, s) => { const n = c.q.nodes, i = s ? (c.e[c.e.length - 1] + 1) % n.length : c.e[0]; return c.q.inst[inst](n[i].x, n[i].y); };
  const mid = (c, inst, t) => { let j = 0; while (j < c.e.length - 1 && c.br[j + 1] < t) j++; const n = c.q.nodes, i = c.e[j], p = evalEdge(n[i], n[(i + 1) % n.length], (t - c.br[j]) / (c.br[j + 1] - c.br[j])); return c.q.inst[inst](p[0], p[1]); };
  const D = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2, links = [];
  for (const s of m.seams) {
    const a = get(s[0], s[2]), b = get(s[3], s[5]); if (!a || !b || !a.q.inst[s[1]] || !b.q.inst[s[4]]) continue;
    const g = (r) => D(end(a, s[1], 0), end(b, s[4], r)) + D(end(a, s[1], 1), end(b, s[4], 1 - r)) + D(mid(a, s[1], .25), mid(b, s[4], r ? .75 : .25)) + D(mid(a, s[1], .75), mid(b, s[4], r ? .25 : .75));
    let rev = g(1) <= g(0) ? 1 : 0; if (s[6]) rev = 1 - rev; if (a === b && s[1] === s[4]) continue;
    links.push({ a, b, ia: s[1], ib: s[4], rev }); a.nb.push([b, rev]); b.nb.push([a, rev]);
  }
  // cortes comunes en cada grupo de lados cosidos
  for (const c of Object.values(CH)) {
    if (!c || c.root) continue; const G = [c]; c.root = c; c.rev = 0;
    for (let i = 0; i < G.length; i++) for (const [o, r] of G[i].nb) if (!o.root) { o.root = c; o.rev = G[i].rev ^ r; G.push(o); }
    let cut = [0, 1]; const Lm = Math.max(...G.map(g => g.L)), Ls = Math.min(...G.map(g => g.L));
    for (const g of G) for (const b of g.br.slice(1, -1)) { const v = g.rev ? 1 - b : b; if (!cut.some(x => Math.abs(x - v) < Math.min(.03, .4 * h / Ls))) cut.push(v); }
    cut.sort((x, y) => x - y); const o = []; const Lh = Lm > Ls * 1.15 ? (Lm * .75 + Ls * .25) : Lm;
    for (let i = 0; i < cut.length - 1; i++) { const k = Math.max(1, Math.round((cut[i + 1] - cut[i]) * Lh / h)); for (let j = 0; j < k; j++) o.push(cut[i] + (cut[i + 1] - cut[i]) * j / k); } o.push(1);
    const tol = Math.min(.03, .4 * h / Ls) + 1e-6;
    for (const g of G) { let s = g.rev ? o.map(v => 1 - v).reverse() : o.slice(); g.s = s.map(v => { const b = g.br.find(x => Math.abs(x - v) <= tol); return b ?? v; }); }
  }
  const insts = []; let off = 0;
  for (const q of ps) {
    const n = q.nodes, frs = n.map((a, i) => { const b = n[(i + 1) % n.length], L = edgeLen(a, b), k = Math.max(1, Math.round(L / h)); return Array.from({ length: k }, (_, j) => j / k); });
    for (const c of Object.values(CH)) if (c?.q === q && c.s) c.e.forEach((ei, j) => { const a = c.br[j], b = c.br[j + 1], f = c.s.filter(v => v >= a - 1e-7 && v < b - 1e-7).map(v => clamp((v - a) / (b - a), 0, 1)); frs[ei] = f.length && f[0] < 1e-6 ? f : [0, ...f]; });
    const M = mesh(n, frs, h), loc = locator(M.P, M.tri);
    for (const c of Object.values(CH)) if (c?.q === q && c.s) { c.v = []; c.e.forEach((ei, j) => { const E = M.edge[ei]; for (let k = j ? 1 : 0; k < E.length; k++) c.v.push(E[k]); }); }
    q.inst.forEach((pl, i) => { insts.push({ q, i, off, M, loc, pl }); off += M.P.length; });
  }
  const pa = new Int32Array(off).map((_, i) => i), fd = x => { while (pa[x] !== x) x = pa[x] = pa[pa[x]]; return x; };
  const I = (c, i) => insts.find(s => s.q === c.q && s.i === i).off;
  let bad = 0;
  for (const l of links) { const A = l.a.v, B = l.b.v; if (A.length !== B.length) { bad++; continue; } const oa = I(l.a, l.ia), ob = I(l.b, l.ib); for (let i = 0; i < A.length; i++) { const x = fd(oa + A[i]), y = fd(ob + B[l.rev ? B.length - 1 - i : i]); if (x !== y) pa[y] = x; } }
  const id = new Int32Array(off).fill(-1); let NP = 0; for (let i = 0; i < off; i++) { const r = fd(i); if (id[r] < 0) id[r] = NP++; }
  for (const s of insts) { s.map = new Int32Array(s.M.P.length); for (let i = 0; i < s.map.length; i++) s.map[i] = id[fd(s.off + i)]; }
  return { insts, NP, h, bad, links: links.length };
}

// ---------- plan de corte ----------
export function panels(q, F, seam, sent) {         // divide una pieza más ancha que la tela (sent: el dibujo no se puede girar)
  const U = F - 2, b = q.cb; if ((sent ? b.w : Math.min(b.w, b.h)) <= U + .01) return [{ poly: q.cut, joins: [] }];
  const rot = !sent && b.w > b.h, R = p => rot ? p.map(([x, y]) => [y, x]) : p, p = R(q.cut), B = bbox(p), W = B.w, cen = U - 2 * seam; let cuts;
  const side = (W - cen) / 2; if (side <= U - seam) cuts = [B.cx - cen / 2, B.cx + cen / 2]; else { const n = Math.ceil((W - U + 0) / (U - 2 * seam)) + 1, st = W / n; cuts = Array.from({ length: n - 1 }, (_, i) => B.x + st * (i + 1)); }
  const o = [], e = [-Infinity, ...cuts, Infinity];
  for (let i = 0; i < e.length - 1; i++) { let r = p; if (e[i] > -1e9) r = clipX(r, e[i] - seam, true); if (e[i + 1] < 1e9) r = clipX(r, e[i + 1] + seam, false); if (r.length > 2) o.push({ poly: r, part: `${i + 1}/${e.length - 1}` }); }
  o.joins = cuts.map(c => rot ? { y: c } : { x: c }); o.rot = rot; return o;
}
export function layout(d, m, slot) {
  const f = d.fab[slot], F = f.ancho, U = F - 2, items = [], gap = .6;
  for (const q of m.pieces) if (q.fab === slot) {
    const n = q.qty * (d.uds || 1), P = panels(q, F, d.fin.seam, f.sentido);
    for (const r of P) { let p = r.poly, b = bbox(p); for (let i = 0; i < Math.min(n, 400); i++) items.push({ q, p, b, part: r.part, rot: P.rot }); }
  }
  for (const it of items) { const { w, h } = it.b, canA = w <= U + .01, canB = h <= U + .01 && !f.sentido; it.A = canA; it.B = canB || !canA; it.max = Math.max(w, h); it.mn = Math.min(w, h); }
  const run = (ord) => {
    let sky = [{ x: 0, w: U, y: 0 }], len = 0; const out = [];
    for (const it of ord) {
      let best = null;
      for (const r of [0, 1]) { if (r ? !it.B : !it.A) continue; const w = (r ? it.b.h : it.b.w) + gap, h = (r ? it.b.w : it.b.h) + gap;
        for (let i = 0; i < sky.length; i++) { const x = sky[i].x; if (x + w > U + gap + .02) break; let y = 0; for (let j = i; j < sky.length && sky[j].x < x + w - .01; j++) y = Math.max(y, sky[j].y); const sc = y + h + x * .001; if (!best || sc < best.sc - .001) best = { sc, x, y, w, h, r }; } }
      if (!best) continue; out.push({ it, ...best }); len = Math.max(len, best.y + best.h - gap);
      const ns = []; for (const s of sky) { const a = Math.max(s.x, best.x), b = Math.min(s.x + s.w, best.x + best.w); if (b <= a + .001) { ns.push(s); continue; } if (s.x < best.x) ns.push({ x: s.x, w: best.x - s.x, y: s.y }); if (s.x + s.w > best.x + best.w) ns.push({ x: best.x + best.w, w: s.x + s.w - best.x - best.w, y: s.y }); }
      ns.push({ x: best.x, w: Math.min(best.w, U - best.x), y: best.y + best.h }); ns.sort((a, b) => a.x - b.x); sky = ns;
    }
    return { out, len };
  };
  const O = [(a, b) => b.max - a.max || b.mn - a.mn, (a, b) => b.mn - a.mn || b.max - a.max, (a, b) => b.b.w * b.b.h - a.b.w * a.b.h].map(c => run([...items].sort(c)));
  const R = O.reduce((a, b) => b.len < a.len - .01 ? b : a), A = items.reduce((s, i) => s + Math.abs(area(i.p)), 0);
  const L = Math.ceil((R.len + (R.len ? 4 : 0)) / 10) / 10;
  return { F, items: R.out, len: R.len, m: L, uso: R.len ? A / (F * R.len) : 0, coste: L * (f.precio || 0), kg: L * F / 100 * (f.g || 150) / 1000, falta: items.length - R.out.length };
}
// sentido del hilo de cada pieza según cómo queda en la tela (true: hilo en horizontal)
export function hilos(m, L) { for (const l of L) for (const i of l.items) i.it.q.hilo = !!i.it.rot !== !!i.r; }
