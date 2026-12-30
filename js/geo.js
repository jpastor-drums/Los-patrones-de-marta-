// Geometría plana del patrón. Unidades: centímetros. Eje y hacia abajo.
// Un contorno es una lista de nodos. El lado i va del nodo i al i+1:
//   x, y  posición
//   c     curva Bézier del lado, en el marco de su cuerda [u1,v1,u2,v2], o null si es recto
//   lab   etiqueta de costura: los lados con etiquetas emparejadas se cosen
//   ty    'hem' (remate), 'seam' (costura), 'fold' (doblez), 'raw' (sin margen)
//   b     medida que cambia al arrastrar el lado;  nb: medida que cambia al arrastrar el nodo
//   el    proporción de goma (0.5 = la goma mide la mitad)
//   hw    ancho de remate propio de ese lado

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function ctrl(a, b, c) {
  const dx = b.x - a.x, dy = b.y - a.y;
  return [a.x + c[0] * dx - c[1] * dy, a.y + c[0] * dy + c[1] * dx,
          a.x + c[2] * dx - c[3] * dy, a.y + c[2] * dy + c[3] * dx];
}
export function toNorm(a, b, x1, y1, x2, y2) {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1e-9;
  const f = (x, y) => [((x - a.x) * dx + (y - a.y) * dy) / l, (-(x - a.x) * dy + (y - a.y) * dx) / l];
  return [...f(x1, y1), ...f(x2, y2)];
}
export function evalEdge(a, b, t) {
  if (!a.c) return [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t];
  const k = ctrl(a, b, a.c), s = 1 - t, q = s * s * s, r = 3 * s * s * t, w = 3 * s * t * t, z = t * t * t;
  return [q * a.x + r * k[0] + w * k[2] + z * b.x, q * a.y + r * k[1] + w * k[3] + z * b.y];
}
// n+1 puntos repartidos por igual a lo largo del lado
export function edgePts(a, b, n) {
  if (!a.c) { const o = []; for (let i = 0; i <= n; i++) o.push(evalEdge(a, b, i / n)); return o; }
  return resample(fine(a, b), n);
}
function fine(a, b) { const o = []; for (let i = 0; i <= 48; i++) o.push(evalEdge(a, b, i / 48)); return o; }
export function resample(p, n) {
  const L = [0];
  for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const T = L[L.length - 1], o = [];
  let j = 1;
  for (let i = 0; i <= n; i++) {
    const s = T * i / n;
    while (j < p.length - 1 && L[j] < s) j++;
    const d = L[j] - L[j - 1] || 1, t = clamp((s - L[j - 1]) / d, 0, 1);
    o.push([p[j - 1][0] + (p[j][0] - p[j - 1][0]) * t, p[j - 1][1] + (p[j][1] - p[j - 1][1]) * t]);
  }
  return o;
}
export const lenPts = p => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };
export const edgeLen = (a, b) => a.c ? lenPts(fine(a, b)) : Math.hypot(b.x - a.x, b.y - a.y);

export function splitEdge(a, b, t) {
  if (!a.c) { const p = evalEdge(a, b, t); return { p, c1: null, c2: null }; }
  const k = ctrl(a, b, a.c), L = (p, q) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const A = [a.x, a.y], B = [k[0], k[1]], C = [k[2], k[3]], D = [b.x, b.y];
  const ab = L(A, B), bc = L(B, C), cd = L(C, D), abc = L(ab, bc), bcd = L(bc, cd), p = L(abc, bcd), m = { x: p[0], y: p[1] };
  return { p, c1: toNorm(a, m, ...ab, ...abc), c2: toNorm(m, b, ...bcd, ...cd) };
}

// contorno -> polilínea cerrada, con el lado al que pertenece cada tramo
export function toPoly(nodes, tol = 1) {
  const pts = [], ei = [], n = nodes.length;
  for (let i = 0; i < n; i++) {
    const a = nodes[i], b = nodes[(i + 1) % n];
    const m = a.c ? clamp(Math.round(edgeLen(a, b) / tol), 8, 60) : 1, q = edgePts(a, b, m);
    for (let j = 0; j < m; j++) { pts.push(q[j]); ei.push(i); }
  }
  return { pts, ei };
}
export function area(p) { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; }
export function bbox(p) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, y] of p) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }
  return { x: a, y: b, w: c - a, h: d - b, cx: (a + c) / 2, cy: (b + d) / 2 };
}
export function inside(p, x, y) {
  let r = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const yi = p[i][1], yj = p[j][1];
    if ((yi > y) !== (yj > y) && x < (p[j][0] - p[i][0]) * (y - yi) / (yj - yi) + p[i][0]) r = !r;
  }
  return r;
}
export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? clamp(((px - ax) * dx + (py - ay) * dy) / l, 0, 1) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
export function centroid(p) {
  let A = 0, X = 0, Y = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const k = p[j][0] * p[i][1] - p[i][0] * p[j][1]; A += k; X += (p[j][0] + p[i][0]) * k; Y += (p[j][1] + p[i][1]) * k; }
  return A ? [X / (3 * A), Y / (3 * A)] : p[0];
}
export const edgeNormal = (nodes, i, sgn) => {           // normal hacia fuera en el centro del lado
  const a = nodes[i], b = nodes[(i + 1) % nodes.length], p = evalEdge(a, b, .48), q = evalEdge(a, b, .52);
  const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
  return [dy / l * sgn, -dx / l * sgn];
};
export const orient = nodes => area(toPoly(nodes, 4).pts) >= 0 ? 1 : -1;

// Línea de corte: desplaza cada lado hacia fuera su propio margen.
// chaf(i): true si en el nodo i se recorta el pico para hacer esquina en inglete.
export function offsetOutline(nodes, allow, chaf, tol = 1) {
  const { pts, ei } = toPoly(nodes, tol), n = pts.length, s = area(pts) >= 0 ? 1 : -1, seg = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    if (l < 1e-6) continue;
    const m = allow[ei[i]], nx = dy / l * s, ny = -dx / l * s;
    seg.push({ a: [a[0] + nx * m, a[1] + ny * m], b: [b[0] + nx * m, b[1] + ny * m], dx: dx / l, dy: dy / l, nx, ny, m, e: ei[i], v: a, first: i === 0 || ei[i] !== ei[i - 1] });
  }
  const out = [];
  for (let i = 0; i < seg.length; i++) {
    const p = seg[(i - 1 + seg.length) % seg.length], q = seg[i], cr = p.dx * q.dy - p.dy * q.dx;
    if (Math.abs(cr) < .02 || (Math.abs(p.m - q.m) > .01 && p.dx * q.dx + p.dy * q.dy > .9)) { if (Math.abs(p.m - q.m) > .01) out.push(p.b); out.push(q.a); continue; }
    const t = ((q.a[0] - p.a[0]) * q.dy - (q.a[1] - p.a[1]) * q.dx) / cr, X = [p.a[0] + p.dx * t, p.a[1] + p.dy * t];
    const convex = cr * s > 0, D = Math.hypot(X[0] - q.v[0], X[1] - q.v[1]), M = Math.max(p.m, q.m);
    if (convex && q.first && chaf && chaf(q.e) && M > 0) {
      // el corte une los puntos donde el borde de un lado se cruza con la línea terminada del otro
      const at = (o, r, l) => { const c = o.dx * l.dy - o.dy * l.dx, k = ((q.v[0] - r[0]) * l.dy - (q.v[1] - r[1]) * l.dx) / c; return [r[0] + o.dx * k, r[1] + o.dy * k]; };
      out.push(at(p, p.a, q), at(q, q.a, p));
    } else if (convex && D > 3.2 * M + .01) {
      out.push([p.b[0] + p.dx * M, p.b[1] + p.dy * M], [q.a[0] - q.dx * M, q.a[1] - q.dy * M]);
    } else if (!convex && D > 4 * M + .01) out.push([(p.b[0] + q.a[0]) / 2, (p.b[1] + q.a[1]) / 2]);
    else out.push(X);
  }
  return out;
}

// recorta un polígono con x>=a o x<=a
export function clipX(p, a, keepRight) {
  const o = [], In = q => keepRight ? q[0] >= a : q[0] <= a;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const A = p[j], B = p[i], ia = In(A), ib = In(B);
    if (ia !== ib) { const t = (a - A[0]) / (B[0] - A[0]); o.push([a, A[1] + (B[1] - A[1]) * t]); }
    if (ib) o.push(B);
  }
  return o;
}
export function simplify(p, tol) {
  if (p.length < 3) return p.slice();
  let m = 0, k = 0; const a = p[0], b = p[p.length - 1];
  for (let i = 1; i < p.length - 1; i++) { const d = segDist(p[i][0], p[i][1], a[0], a[1], b[0], b[1]); if (d > m) { m = d; k = i; } }
  return m > tol ? [...simplify(p.slice(0, k + 1), tol).slice(0, -1), ...simplify(p.slice(k), tol)] : [a, b];
}
// curva suave por los nodos (Catmull-Rom) en el lado a-b
export const smooth = (p, a, b, n) => toNorm(a, b, a.x + (b.x - p.x) / 6, a.y + (b.y - p.y) / 6, b.x - (n.x - a.x) / 6, b.y - (n.y - a.y) / 6);

// ---------- formas ----------
const K = .5522847498;
export const N = (x, y, o = {}) => ({ x, y, c: null, ty: 'hem', ...o });
export function rect(w, h, o = {}) {      // centrado; o.l = [arriba, derecha, abajo, izquierda]
  const x = w / 2, y = h / 2, l = o.l || [{}, {}, {}, {}], r = Math.min(o.r || 0, x - .01, y - .01);
  if (r < .3) return [N(-x, -y, l[0]), N(x, -y, l[1]), N(x, y, l[2]), N(-x, y, l[3])];
  const arc = (a, b, cx, cy) => { a.c = toNorm(a, b, a.x + (cx - a.x) * K, a.y + (cy - a.y) * K, b.x + (cx - b.x) * K, b.y + (cy - b.y) * K); };
  const e = { ...l[0], b: undefined, ...(o.corner || {}) };
  const p = [N(-x + r, -y, l[0]), N(x - r, -y, e), N(x, -y + r, l[1]), N(x, y - r, e), N(x - r, y, l[2]), N(-x + r, y, e), N(-x, y - r, l[3]), N(-x, -y + r, e)];
  arc(p[1], p[2], x, -y); arc(p[3], p[4], x, y); arc(p[5], p[6], -x, y); arc(p[7], p[0], -x, -y);
  return p;
}
export function ellipse(rx, ry, o = {}, n = 4, ph = 0) {
  const p = [], k = 4 / 3 * Math.tan(Math.PI / n / 2);
  for (let i = 0; i < n; i++) { const a = ph + TAU * i / n; p.push(N(Math.cos(a) * rx, Math.sin(a) * ry, typeof o === 'function' ? o(i) : o)); }
  for (let i = 0; i < n; i++) {
    const a = ph + TAU * i / n, b = ph + TAU * (i + 1) / n, A = p[i], B = p[(i + 1) % n];
    A.c = toNorm(A, B, A.x - Math.sin(a) * rx * k, A.y + Math.cos(a) * ry * k, B.x + Math.sin(b) * rx * k, B.y - Math.cos(b) * ry * k);
  }
  return p;
}
export function smoothClosed(pts, o = {}, sharp = []) {   // sharp: índices de nodo en pico
  const n = pts.length, p = pts.map(q => N(q[0], q[1], typeof o === 'function' ? o(q) : o));
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n], pr = sharp.includes(i) ? a : p[(i - 1 + n) % n], nx = sharp.includes((i + 1) % n) ? b : p[(i + 2) % n];
    a.c = smooth(pr, a, b, nx);
  }
  return p;
}
export const polyN = (n, rx, ry, o = {}, ph = -Math.PI / 2) => Array.from({ length: n }, (_, i) => N(Math.cos(ph + TAU * i / n) * rx, Math.sin(ph + TAU * i / n) * ry, o));
const fit = (p, w, h) => { const b = bbox(toPoly(p, .02).pts); return p.map(q => ({ ...q, x: (q.x - b.cx) / b.w * w, y: (q.y - b.cy) / b.h * h })); };
export const SHAPES = {
  rectangulo: ['Rectángulo', (w, h, o) => rect(w, h, { l: [o, o, o, o] })],
  redondeado: ['Rectángulo redondeado', (w, h, o) => rect(w, h, { l: [o, o, o, o], r: Math.min(w, h) * .18 })],
  ovalo: ['Óvalo o círculo', (w, h, o) => ellipse(w / 2, h / 2, o)],
  hexagono: ['Hexágono', (w, h, o) => fit(polyN(6, 1, 1, o, 0), w, h)],
  triangulo: ['Triángulo', (w, h, o) => [N(0, -h / 2, o), N(w / 2, h / 2, o), N(-w / 2, h / 2, o)]],
  corazon: ['Corazón', (w, h, o) => fit(smoothClosed([[0, -.42], [.3, -.8], [.78, -.72], [.98, -.25], [.72, .3], [0, 1], [-.72, .3], [-.98, -.25], [-.78, -.72], [-.3, -.8]], o, [0, 5]), w, h)],
  estrella: ['Estrella', (w, h, o) => fit(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + Math.PI * i / 5, r = i % 2 ? .52 : 1; return N(Math.cos(a) * r, Math.sin(a) * r, o); }), w, h)],
  nube: ['Nube', (w, h, o) => fit(smoothClosed([[-.95, .55], [-1, .1], [-.68, -.08], [-.55, -.5], [-.05, -.62], [.2, -.38], [.62, -.45], [.72, -.05], [1, .15], [.92, .55], [.0, .62]], o, [2, 5, 7]), w, h)],
  luna: ['Luna', (w, h, o) => fit(smoothClosed([[.45, -1], [-.35, -.72], [-.72, 0], [-.35, .72], [.45, 1], [-.02, .55], [-.14, 0], [-.02, -.55]], o, [0, 4]), w, h)],
  hoja: ['Hoja', (w, h, o) => fit(smoothClosed([[0, -1], [.55, -.3], [.5, .4], [0, 1], [-.5, .4], [-.55, -.3]], o, [0, 3]), w, h)],
  gota: ['Gota', (w, h, o) => fit(smoothClosed([[0, -1], [.5, .1], [.48, .72], [0, 1], [-.48, .72], [-.5, .1]], o, [0]), w, h)],
  pez: ['Pez', (w, h, o) => fit(smoothClosed([[-1, 0], [-.45, -.5], [.2, -.42], [.55, -.12], [1, -.5], [.86, 0], [1, .5], [.55, .12], [.2, .42], [-.45, .5]], o, [0, 3, 4, 6, 7]), w, h)],
  casa: ['Casa', (w, h, o) => [N(0, -h / 2, o), N(w / 2, -h * .12, o), N(w / 2, h / 2, o), N(-w / 2, h / 2, o), N(-w / 2, -h * .12, o)]],
  manopla: ['Manopla', (w, h, o) => fit(smoothClosed([[-.5, 1], [-.52, .3], [-.5, -.45], [-.28, -.95], [.12, -.95], [.3, -.5], [.32, -.08], [.6, -.36], [.86, -.3], [.84, .0], [.5, .42], [.42, 1]], q => ({ ...o }), [0, 6, 11]), w, h).map((q, i) => i === 11 ? { ...q, c: null, ty: 'hem', lab: undefined } : q)],
  babero: ['Babero', (w, h, o) => fit(smoothClosed([[.16, -.98], [.36, -.72], [.3, -.38], [0, -.22], [-.3, -.38], [-.36, -.72], [-.16, -.98], [-.62, -.88], [-.8, -.3], [-.82, .45], [-.45, .98], [.45, .98], [.82, .45], [.8, -.3], [.62, -.88]], o), w, h)],
  conejo: ['Conejo', (w, h, o) => fit(smoothClosed([[-.12, -.38], [-.2, -.95], [-.42, -1], [-.5, -.7], [-.4, -.3], [-.58, -.02], [-.46, .3], [-.7, .62], [-.55, .95], [0, .9], [.55, .95], [.7, .62], [.46, .3], [.58, -.02], [.4, -.3], [.5, -.7], [.42, -1], [.2, -.95], [.12, -.38]], o, [6, 12]), w, h)],
  oso: ['Osito', (w, h, o) => fit(smoothClosed([[0, -.72], [-.38, -.62], [-.62, -.9], [-.92, -.72], [-.78, -.36], [-.88, .1], [-.6, .6], [0, .8], [.6, .6], [.88, .1], [.78, -.36], [.92, -.72], [.62, -.9], [.38, -.62]], o, [1, 4, 10, 13]), w, h)],
  gato: ['Gato', (w, h, o) => fit(smoothClosed([[0, -.55], [-.42, -.58], [-.78, -1], [-.86, -.3], [-.9, .15], [-.56, .62], [0, .78], [.56, .62], [.9, .15], [.86, -.3], [.78, -1], [.42, -.58]], o, [1, 2, 10, 11]), w, h)],
  ballena: ['Ballena', (w, h, o) => fit(smoothClosed([[-1, .15], [-.86, -.35], [-.35, -.6], [.2, -.42], [.55, .02], [.72, -.3], [.52, -.72], [.82, -.66], [1, -.86], [1, -.42], [.88, -.1], [.8, .35], [.4, .62], [-.3, .66], [-.85, .5]], o, [6, 7, 8, 9]), w, h)],
  mariposa: ['Mariposa', (w, h, o) => fit(smoothClosed([[0, -.42], [.3, -.88], [.86, -.92], [.96, -.42], [.6, -.02], [.8, .36], [.56, .84], [.2, .72], [0, .4], [-.2, .72], [-.56, .84], [-.8, .36], [-.6, -.02], [-.96, -.42], [-.86, -.92], [-.3, -.88]], o, [0, 4, 8, 12]), w, h)],
  flor: ['Flor', (w, h, o) => { const p = [], sh = []; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + TAU * i / 5, q = (r, d) => p.push([Math.cos(a + d) * r, Math.sin(a + d) * r]); sh.push(p.length); q(.5, -.628); q(.92, -.36); q(1, 0); q(.92, .36); } return fit(smoothClosed(p, o, sh), w, h); }],
  arbol: ['Árbol de Navidad', (w, h, o) => fit([[0, -1], [.42, -.45], [.24, -.45], [.62, .1], [.38, .1], [.82, .7], [.16, .7], [.16, 1], [-.16, 1], [-.16, .7], [-.82, .7], [-.38, .1], [-.62, .1], [-.24, -.45], [-.42, -.45]].map(q => N(q[0], q[1], o)), w, h)],
  calcetin: ['Calcetín', (w, h, o) => fit(smoothClosed([[-.42, -1], [.42, -1], [.42, -.2], [.46, .22], [.82, .44], [.96, .72], [.72, .98], [.1, 1], [-.34, .8], [-.46, .35], [-.42, -.2]], o, [0, 1]), w, h)],
  seta: ['Seta', (w, h, o) => fit(smoothClosed([[0, -1], [.62, -.78], [1, -.12], [.82, .1], [.3, .08], [.26, .5], [.36, .92], [0, 1], [-.36, .92], [-.26, .5], [-.3, .08], [-.82, .1], [-1, -.12], [-.62, -.78]], o, [4, 10]), w, h)],
  u: ['Forma de U', (w, h, o) => fit(smoothClosed([[-.3, .9], [-.62, 1], [-.95, .7], [-1, 0], [-.7, -.72], [0, -1], [.7, -.72], [1, 0], [.95, .7], [.62, 1], [.3, .9], [.36, .5], [.42, .05], [.26, -.26], [0, -.36], [-.26, -.26], [-.42, .05], [-.36, .5]], o), w, h)],
  medialuna: ['Media luna', (w, h, o) => fit(smoothClosed([[-1, -.5], [1, -.5], [.86, .3], [.45, .86], [0, 1], [-.45, .86], [-.86, .3]], o, [0, 1]), w, h)],
  bandana: ['Bandana', (w, h, o) => fit(smoothClosed([[-1, -.62], [-.5, -.5], [0, -.46], [.5, -.5], [1, -.62], [.98, -.42], [.5, .3], [.12, .92], [-.12, .92], [-.5, .3], [-.98, -.42]], o, [0, 4]), w, h)],
  ondas: ['Borde de ondas', (w, h, o) => { const nx = Math.max(3, Math.round(w / 9)), ny = Math.max(2, Math.round(h / 9)), p = [], a = w / nx, b = h / ny, d = Math.min(a, b) * .3, X = w / 2 - d, Y = h / 2 - d, q = [];
    const A = (w - 2 * d) / nx, B = (h - 2 * d) / ny;
    for (let i = 0; i < nx; i++) q.push([-X + A * i, -Y]); for (let i = 0; i < ny; i++) q.push([X, -Y + B * i]);
    for (let i = 0; i < nx; i++) q.push([X - A * i, Y]); for (let i = 0; i < ny; i++) q.push([-X, Y - B * i]);
    q.forEach(([x, y]) => p.push(N(x, y, o)));
    p.forEach((s, i) => { const e = p[(i + 1) % p.length], dx = e.x - s.x, dy = e.y - s.y, L = Math.hypot(dx, dy), k = d * 1.33 / L; s.c = [.12, -k, .88, -k]; });
    return p; }],
};

// ---------- malla ----------
// frs[i]: posiciones (0..1, empezando en 0) de los vértices del lado i, medidas en longitud.
// Devuelve vértices planos, triángulos y los vértices de cada lado.
export function edgeAt(a, b, fr) {
  if (!a.c) return fr.map(t => evalEdge(a, b, t));
  const p = fine(a, b), L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const T = L[48];
  return fr.map(f => { let j = 1; while (j < 48 && L[j] < f * T) j++; const t = clamp((f * T - L[j - 1]) / (L[j] - L[j - 1] || 1), 0, 1); return [p[j - 1][0] + (p[j][0] - p[j - 1][0]) * t, p[j - 1][1] + (p[j][1] - p[j - 1][1]) * t]; });
}
export function mesh(nodes, frs, h) {
  const P = [], edge = [], n = nodes.length;
  for (let i = 0; i < n; i++) {
    const q = edgeAt(nodes[i], nodes[(i + 1) % n], frs[i]); edge.push([]);
    for (let j = 0; j < q.length; j++) { edge[i].push(P.length); P.push(q[j]); }
  }
  const B = P.length, poly = P.slice();
  for (let i = 0; i < n; i++) edge[i].push(edge[(i + 1) % n][0]);
  const b = bbox(poly), dy = h * .866, rows = Math.max(1, Math.round(b.h / dy)), ry = b.h / rows;
  // rejilla triangular, centrada para que salga simétrica
  for (let r = 1; r < rows; r++) {
    const y = b.y + r * ry, m = Math.max(1, Math.round(b.w / h)), off = r % 2 ? .5 : 0;
    for (let k = 0; k <= m; k++) {
      const x = b.x + (k + off) * b.w / m; if (x <= b.x || x >= b.x + b.w) continue;
      let ok = true;
      for (let i = 0, j = B - 1; i < B; j = i++) {
        const lim = .56 * h;
        if (Math.min(poly[i][0], poly[j][0]) - lim > x || Math.max(poly[i][0], poly[j][0]) + lim < x || Math.min(poly[i][1], poly[j][1]) - lim > y || Math.max(poly[i][1], poly[j][1]) + lim < y) continue;
        if (segDist(x, y, poly[j][0], poly[j][1], poly[i][0], poly[i][1]) < lim) { ok = false; break; }
      }
      if (ok && inside(poly, x, y)) P.push([x, y]);
    }
  }
  const D = new Delaunator(Float64Array.from(P.flat())), T = D.triangles, tri = [];
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i], c = T[i + 1], d = T[i + 2], k = (a < B) + (c < B) + (d < B);
    const ar = (P[c][0] - P[a][0]) * (P[d][1] - P[a][1]) - (P[d][0] - P[a][0]) * (P[c][1] - P[a][1]);
    if (Math.abs(ar) < 1e-5 * h * h) continue;
    if (k >= 2 && !inside(poly, (P[a][0] + P[c][0] + P[d][0]) / 3, (P[a][1] + P[c][1] + P[d][1]) / 3)) continue;
    ar > 0 ? tri.push(a, c, d) : tri.push(a, d, c);
  }
  return { P, tri, edge, B };
}

// localizador punto plano -> triángulo + coordenadas baricéntricas
export function locator(P, tri) {
  const b = bbox(P), n = Math.max(1, Math.round(Math.sqrt(tri.length / 6))), sx = n / (b.w || 1), sy = n / (b.h || 1), G = Array.from({ length: n * n }, () => []);
  const ix = x => clamp(Math.floor((x - b.x) * sx), 0, n - 1), iy = y => clamp(Math.floor((y - b.y) * sy), 0, n - 1);
  for (let t = 0; t < tri.length; t += 3) {
    const A = P[tri[t]], B = P[tri[t + 1]], C = P[tri[t + 2]];
    for (let j = iy(Math.min(A[1], B[1], C[1])); j <= iy(Math.max(A[1], B[1], C[1])); j++)
      for (let i = ix(Math.min(A[0], B[0], C[0])); i <= ix(Math.max(A[0], B[0], C[0])); i++) G[j * n + i].push(t);
  }
  const bary = (t, x, y) => {
    const A = P[tri[t]], B = P[tri[t + 1]], C = P[tri[t + 2]], d = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
    const v = ((x - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (y - A[1])) / d, w = ((B[0] - A[0]) * (y - A[1]) - (x - A[0]) * (B[1] - A[1])) / d;
    return [1 - v - w, v, w];
  };
  return (x, y) => {
    let best = null, bm = -Infinity; const I = ix(x), J = iy(y);
    for (let r = 0; r < n; r++) {
      for (let j = J - r; j <= J + r; j++) for (let i = I - r; i <= I + r; i++) {
        if (i < 0 || j < 0 || i >= n || j >= n || Math.max(Math.abs(i - I), Math.abs(j - J)) !== r) continue;
        for (const t of G[j * n + i]) { const q = bary(t, x, y), m = Math.min(q[0], q[1], q[2]); if (m > bm) { bm = m; best = { t, w: q }; } }
      }
      if (best && (bm > -1e-6 || r > 1)) break;
    }
    if (best && bm < -1.5) {           // muy fuera: no extrapolar sin límite
      const q = best.w.map(v => Math.max(0, v)), s = q[0] + q[1] + q[2]; best.w = q.map(v => v / s);
    }
    return best;
  };
}
