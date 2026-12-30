// Modelado libre de volúmenes: aros apilados en 3D que se despliegan en piezas planas.
// Con dos aros el desplegado es exacto (cono o cilindro, aunque el aro esté inclinado: así sale una manga).
// Con más aros la superficie se divide en gajos o bandas y se aplana repartiendo el error.
import { N, TAU, toNorm, lenPts, segDist, clamp, locator } from './geo.js';

const P = (k, l, v, min, max, x = {}) => ({ k, l, v, min, max, step: 1, ...x });
const cm = v => (Math.round(v * 10) / 10).toString().replace('.', ',');

function curveFit(p) {              // Bézier que sigue una polilínea
  const a = { x: p[0][0], y: p[0][1] }, q = p[p.length - 1], b = { x: q[0], y: q[1] }, L = lenPts(p);
  if (Math.max(...p.map(s => segDist(s[0], s[1], a.x, a.y, b.x, b.y))) < .004 * L + .01) return null;
  const n = p.length - 1, t = (i, j, k) => {   // tangente por parábola de tres puntos
    if (n < 2) return [p[j][0] - p[i][0], p[j][1] - p[i][1]];
    return [-1.5 * p[i][0] + 2 * p[j][0] - .5 * p[k][0], -1.5 * p[i][1] + 2 * p[j][1] - .5 * p[k][1]];
  };
  const u = t(0, 1, Math.min(2, n)), v = t(n, n - 1, Math.max(0, n - 2)), lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1, h = L / 3;
  return toNorm(a, b, a.x + u[0] / lu * h, a.y + u[1] / lu * h, b.x + v[0] / lv * h, b.y + v[1] / lv * h);
}
const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// rejilla 3D g[fila][columna] -> posiciones planas; devuelve también el error medio
let memo = [];
function flatten(g) {
  // los gajos iguales (o girados) comparten desplegado
  const key = []; for (const f of g) for (let j = 1; j < f.length; j++) key.push(d3(f[j - 1], f[j])); for (let i = 1; i < g.length; i++) for (let j = 0; j < g[0].length; j++) key.push(d3(g[i - 1][j], g[i][j])); for (let i = 1; i < g.length; i++) for (let j = 1; j < g[0].length; j++) key.push(d3(g[i - 1][j - 1], g[i][j]));
  const hit = memo.find(q => q.key.length === key.length && q.key.every((v, i) => Math.abs(v - key[i]) < 1e-3)); if (hit) return hit.res;
  const res = flat0(g); memo.push({ key, res }); if (memo.length > 60) memo.shift(); return res;
}
function flat0(g) {
  const A = relax(g, unrollStrip(g)); if (g.length < 3 || (!A.pliegues && A.err < 1)) return A;
  const B = relax(g, unrollRows(g)); return B.pliegues < A.pliegues || (B.pliegues === A.pliegues && B.err < A.err) ? B : A;
}
function unrollStrip(g) {                 // de abajo arriba en una sola tira de triángulos (exacto en conos)
  const R = g.length, C = g[0].length, F = Array.from({ length: R }, () => []), A = g[0], B = g[R - 1], a = [[0, 0]], b = [[0, d3(A[0], B[0])]];
  const third = (p, q, rp, rq, side) => { const dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1e-9, x = (rp * rp - rq * rq + d * d) / (2 * d), y = Math.sqrt(Math.max(0, rp * rp - x * x)) * side; return [p[0] + (x * dx - y * dy) / d, p[1] + (x * dy + y * dx) / d]; };
  for (let j = 1; j < C; j++) { a.push(third(a[j - 1], b[j - 1], d3(A[j - 1], A[j]), d3(B[j - 1], A[j]), -1)); b.push(third(b[j - 1], a[j], d3(B[j - 1], B[j]), d3(A[j], B[j]), 1)); }
  for (let j = 0; j < C; j++) { const L = [0]; for (let k = 1; k < R; k++) L.push(L[k - 1] + d3(g[k - 1][j], g[k][j])); for (let i = 0; i < R; i++) { const t = L[R - 1] ? L[i] / L[R - 1] : 0; F[i].push([a[j][0] + (b[j][0] - a[j][0]) * t, a[j][1] + (b[j][1] - a[j][1]) * t]); } }
  return F;
}
function unrollRows(g) {                  // línea central recta y cada fila con su ancho real
  const m = (g[0].length - 1) >> 1; let y = 0;
  return g.map((f, i) => { if (i) y += Math.max(.05, d3(g[i - 1][m], f[m])); const x = [0]; for (let j = 1; j < f.length; j++) x.push(x[j - 1] + d3(f[j - 1], f[j])); return x.map(v => [v - x[m], y]); });
}
function relax(g, F) {
  const R = g.length, C = g[0].length, sp = [], add = (i, j, k, l, w) => { if (k < R && l < C && l >= 0) sp.push([F[i][j], F[k][l], d3(g[i][j], g[k][l]), w]); };
  for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) { add(i, j, i, j + 1, .5); add(i, j, i + 1, j, .5); add(i, j, i + 1, j + 1, .3); add(i, j, i + 1, j - 1, .3); }
  if (R > 2) for (let it = 0; it < 500; it++) { let mv = 0; for (const [p, q, l, w] of sp) { const dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1e-9, k = (d - l) / d * w * .5; p[0] += dx * k; p[1] += dy * k; q[0] -= dx * k; q[1] -= dy * k; mv = Math.max(mv, Math.abs(k)); } if (mv < 2e-5) break; }
  let e = 0, n = 0; for (const [p, q, l] of sp) if (l > .01) { e += Math.abs(Math.hypot(q[0] - p[0], q[1] - p[1]) / l - 1); n++; }
  // celdas vueltas del revés: la pieza se pisa a sí misma
  let up = 0, dn = 0; for (let i = 1; i < R; i++) for (let j = 1; j < C; j++) { const a = F[i - 1][j - 1], b = F[i - 1][j], c = F[i][j], d = F[i][j - 1], v = (c[0] - a[0]) * (d[1] - b[1]) - (c[1] - a[1]) * (d[0] - b[0]); v > 0 ? up++ : v < -1e-6 ? dn++ : 0; }
  const m = C >> 1, t = [(F[R - 1][0][0] + F[R - 1][C - 1][0] - F[0][0][0] - F[0][C - 1][0]) / 2 + (F[R - 1][m][0] - F[0][m][0]), (F[R - 1][0][1] + F[R - 1][C - 1][1] - F[0][0][1] - F[0][C - 1][1]) / 2 + (F[R - 1][m][1] - F[0][m][1])];
  const an = -Math.PI / 2 - Math.atan2(t[1], t[0]), c = Math.cos(an), s = Math.sin(an), all = F.flat();
  all.forEach(p => { const x = p[0] * c - p[1] * s; p[1] = p[0] * s + p[1] * c; p[0] = x; });
  if (F[0][C - 1][0] + F[R - 1][C - 1][0] > F[0][0][0] + F[R - 1][0][0]) all.forEach(p => p[0] = -p[0]);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; all.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
  all.forEach(p => { p[0] -= (x0 + x1) / 2; p[1] -= (y0 + y1) / 2; });
  return { F, err: e / n * 100, pliegues: Math.min(up, dn) };
}

function build(p, o) {
  const n = +p.n, r = []; let y = 0, H = 0; for (let i = 1; i < n; i++) H += p['y' + i]; const Y0 = typeof o.y0 === 'function' ? o.y0(H) : o.y0 ?? 1;
  for (let i = 0; i < n; i++) { if (i) y += p['y' + i]; r.push({ w: p['w' + i] / 2, f: p['f' + i] / 2, y: Y0 + y, x: p['x' + i] || 0, t: Math.tan((p['t' + i] || 0) * Math.PI / 180) }); }
  const suave = p.suave === 'curvo' && n > 2, e = 2 / (2 + (p.cuad || 0) / 100 * 6), G = +p.gajos, bandas = p.corte === 'bandas' && n > 2, th0 = o.th0 ?? -Math.PI / 2;
  const at = (t, k) => { const i = clamp(Math.floor(t), 0, n - 2), u = t - i, a = r[i][k], b = r[i + 1][k]; if (!suave) return a + (b - a) * u; const m = r[Math.max(0, i - 1)][k], q = r[Math.min(n - 1, i + 2)][k], A = i ? (b - m) / 2 : b - a, B = i < n - 2 ? (q - a) / 2 : b - a; return (2 * u ** 3 - 3 * u * u + 1) * a + (u ** 3 - 2 * u * u + u) * A + (3 * u * u - 2 * u ** 3) * b + (u ** 3 - u * u) * B; };
  const pw = v => Math.sign(v) * Math.abs(v) ** e;
  const S = (t, th) => { const X = at(t, 'w') * pw(Math.cos(th)); return [at(t, 'x') + X, at(t, 'y') + X * at(t, 't'), at(t, 'f') * pw(Math.sin(th))]; };
  const K = Math.max(1, Math.ceil(8 / G)), sub = 6, C = K * sub, pcs = [], where = {}; let err = 0, pl = 0;
  const tapaT = p.tapa === 'arriba' || p.tapa === 'ambas', tapaB = p.tapa === 'abajo' || p.tapa === 'ambas';
  const levels = bandas ? r.slice(1).map((_, i) => [i, i + 1]) : [[0, n - 1]];
  levels.forEach(([ta, tb], lv) => {
    for (let j = 0; j < G; j++) {
      const a = th0 + TAU * j / G, b = th0 + TAU * (j + 1) / G, seg = tb - ta, rows = (seg > 1 || suave) ? seg * 6 : 1, g = [];
      for (let i = 0; i <= rows; i++) { const q = []; for (let c = 0; c <= C; c++) q.push(S(ta + seg * i / rows, a + (b - a) * c / C)); g.push(q); }
      const { F, err: er, pliegues } = flatten(g); err = Math.max(err, er); pl += pliegues;
      const top = ta + seg === n - 1, bot = ta === 0, nd = [], push = (pts, x) => { const m = N(pts[0][0], pts[0][1], x); m.c = curveFit(pts); nd.push(m); };
      const tT = { ty: top && !tapaT ? 'hem' : 'seam', lab: 'T', b: 'y' + tb, pinE: top && o.pin ? 1 : 0 }, tB = { ty: bot && !tapaB ? 'hem' : 'seam', lab: 'B', b: 'y' + (ta + 1) };
      for (let k = K; k > 0; k--) push(F[rows].slice((k - 1) * sub, k * sub + 1).reverse(), { ...tT, ...(k === K ? { nb: 'w' + tb } : {}) });
      const st = rows / seg;
      for (let k = seg; k > 0; k--) push(st >= 2 ? F.slice((k - 1) * st, k * st + 1).map(q => q[0]).reverse() : [F[k][0], F[k - 1][0]], { ty: 'seam', lab: 'R', nb: 'w' + (ta + k) });
      for (let k = 0; k < K; k++) push(F[0].slice(k * sub, (k + 1) * sub + 1), { ...tB, ...(k ? {} : { nb: 'w' + ta }) });
      for (let k = 0; k < seg; k++) push(st >= 2 ? F.slice(k * st, (k + 1) * st + 1).map(q => q[C]) : [F[k][C], F[k + 1][C]], { ty: 'seam', lab: 'L', nb: 'w' + (ta + k) });
      // colocación: del plano a la superficie
      const flat = F.flat(), sol = g.flat(), tri = [];
      for (let i = 0; i < rows; i++) for (let c = 0; c < C; c++) { const q = i * (C + 1) + c; tri.push(q, q + 1, q + C + 1, q + 1, q + C + 2, q + C + 1); }
      const loc = locator(flat, tri), place = (x, y) => { const h = loc(x, y); let R = [0, 0, 0]; for (let k = 0; k < 3; k++) { const s = sol[tri[h.t + k]]; R[0] += s[0] * h.w[k]; R[1] += s[1] * h.w[k]; R[2] += s[2] * h.w[k]; } return R; };
      const twin = pcs.find(q => q.lv === lv && q.nodes.every((s, i) => Math.hypot(s.x - nd[i].x, s.y - nd[i].y) < .12));
      if (twin) { twin.inst.push(place); where[lv + '_' + j] = [twin.id, twin.inst.length - 1]; }
      else { const id = 'g' + lv + '_' + j; pcs.push({ id, lv, name: bandas ? `Banda ${lv + 1}${G > 1 ? '.' + (j + 1) : ''}` : G > 1 ? `${o.pieza || 'Gajo'} ${j + 1}` : o.pieza || 'Cuerpo', nodes: nd, inst: [place] }); where[lv + '_' + j] = [id, 0]; }
    }
  });
  pcs.forEach(q => q.qty = q.inst.length);
  const seams = [];
  levels.forEach((_, lv) => { for (let j = 0; j < G; j++) { seams.push([...where[lv + '_' + j], 'L', ...where[lv + '_' + (j + 1) % G], 'R']); if (lv) seams.push([...where[lv + '_' + j], 'B', ...where[(lv - 1) + '_' + j], 'T']); } });
  const cap = (i, id, name, lv, lab) => {
    const q = r[i], co = Math.sqrt(1 + q.t * q.t), nd = [];
    for (let j = 0; j < G; j++) for (let k = 0; k < K; k++) { const pts = []; for (let s = 0; s <= sub; s++) { const th = th0 + TAU * (j + (k + s / sub) / K) / G; pts.push([q.w * pw(Math.cos(th)) * co, q.f * pw(Math.sin(th))]); } const m = N(pts[0][0], pts[0][1], { ty: 'seam', lab: 'c' + j, b: 'w' + i }); m.c = curveFit(pts); nd.push(m); }
    pcs.push({ id, name, nodes: nd, qty: 1, inst: [(x, z) => [q.x + x / co, q.y + x / co * q.t, z]] });
    for (let j = 0; j < G; j++) seams.push([id, 0, 'c' + j, ...where[lv + '_' + j], lab]);
  };
  if (tapaT) cap(n - 1, 'tapaT', 'Tapa de arriba', levels.length - 1, 'T');
  if (tapaB) cap(0, 'tapaB', 'Base', 0, 'B');
  const h3 = []; r.forEach((q, i) => { h3.push({ k: 'w' + i, at: [q.x + q.w + 2.5, q.y + q.w * q.t, 0], dir: [1, 0, 0] }, { k: 'f' + i, at: [q.x, q.y, q.f + 2.5], dir: [0, 0, 1] }); if (i) h3.push({ k: 'y' + i, at: [q.x - q.w - 2.5, q.y - q.w * q.t, 0], dir: [0, 1, 0] }, { k: 'x' + i, at: [q.x, q.y + 3, -q.f - 1], dir: [1, 0, 0] }); });
  return { pieces: pcs, seams, obj: o.obj ? o.obj(p, r) : [], cam: o.cam, near: o.near, h3, err, pliegues: pl, rings: r.map((_, i) => Array.from({ length: 65 }, (_, k) => S(i, TAU * k / 64))), sim: { hold: .02 + (p.rigido ?? 40) / 100 * .3, pres: 0, grav: .6 }, steps: [...(bandas ? ['Cerrar cada banda en aro.', 'Unir las bandas de abajo arriba haciendo coincidir las costuras.'] : G > 1 ? ['Coser los gajos de dos en dos y después las mitades.', 'Planchar las costuras abiertas sobre un cojín de sastre.'] : ['Cerrar la costura larga derecho con derecho.']), ...(tapaT || tapaB ? ['Marcar cuartos en la tapa y en el contorno, piquetear y coser.'] : []), 'Rematar los bordes libres.'], ...(o.fin ? { fin: o.fin } : {}) };
}

function vol(name, desc, d, presets, o = {}) {
  const params = p => {
    const n = +(p.n ?? d.n), q = [
      { k: 'n', l: 'Número de aros', v: '' + d.n, opts: { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6' }, g: 'Construcción' },
      { k: 'gajos', l: 'Piezas alrededor', v: '' + d.gajos, opts: { 1: '1', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 8: '8', 10: '10', 12: '12' }, g: 'Construcción' },
      ...(n > 2 ? [{ k: 'corte', l: 'Costuras', v: d.corte || 'gajos', opts: { gajos: 'Verticales (gajos)', bandas: 'Horizontales (bandas)' }, g: 'Construcción' }, { k: 'suave', l: 'Perfil', v: d.suave || 'curvo', opts: { curvo: 'Curvo', recto: 'Recto' }, g: 'Construcción' }] : []),
      { k: 'tapa', l: 'Cerrar con tapa', v: d.tapa || 'no', opts: { no: 'Abierto', abajo: 'Abajo', arriba: 'Arriba', ambas: 'Arriba y abajo' }, g: 'Construcción' },
      P('cuad', 'Sección cuadrada', d.cuad || 0, 0, 100, { u: '%', g: 'Construcción' }), P('rigido', 'Rigidez', d.rigido ?? 40, 0, 100, { u: '%', g: 'Construcción' })];
    for (let i = n - 1; i >= 0; i--) {
      const s = d.r[Math.min(i, d.r.length - 1)], x = i < d.r.length ? s : { ...s, y: 10 }, g = `Aro ${i + 1}${i === 0 ? ' (abajo)' : i === n - 1 ? ' (arriba)' : ''}`;
      if (i) q.push(P('y' + i, 'Altura desde el aro anterior', x.y, 1, 150, { g }));
      q.push(P('w' + i, 'Ancho', x.w, 2, 200, { g }), P('f' + i, 'Fondo', x.f ?? x.w, 2, 200, { g }), P('x' + i, 'Desplazado', x.x || 0, -40, 40, { g }), P('t' + i, 'Inclinación', x.t || 0, -50, 50, { g, u: '°' }));
    }
    return q;
  };
  return { cat: o.cat || 'Volumen', name, desc, params, presets, vol: 1, build: p => build(p, o) };
}
const R = (r) => { const o = {}; r.forEach((q, i) => { if (i) o['y' + i] = q.y; o['w' + i] = q.w; o['f' + i] = q.f ?? q.w; o['x' + i] = q.x || 0; o['t' + i] = q.t || 0; }); return o; };
export const VOLUMENES = {
  manga: vol('Manga sobre un brazo', 'Modela la manga en 3D y sale su patrón con copa', { n: 2, gajos: 1, rigido: 35, r: [{ w: 17, f: 17 }, { y: 24, w: 21, f: 19, t: 32 }] },
    [['Corta', { n: '2', ...R([{ w: 17 }, { y: 22, w: 21, f: 19, t: 32 }]) }], ['Larga', { n: '3', suave: 'recto', ...R([{ w: 11 }, { y: 27, w: 15 }, { y: 30, w: 21, f: 19, t: 32 }]) }], ['Farol', { n: '3', gajos: '4', suave: 'curvo', ...R([{ w: 13 }, { y: 12, w: 27 }, { y: 14, w: 21, f: 19, t: 32 }]) }], ['Campana', { n: '2', ...R([{ w: 32 }, { y: 45, w: 20, f: 18, t: 30 }]) }]],
    { y0: H => Math.max(20, 128 - H), cam: [.7, .22, 1], near: 7, th0: Math.PI, pieza: 'Manga', pin: 1, obj: (p, r) => [{ t: 'brazo', top: r[r.length - 1].y + 4, r: Math.min(6, r[r.length - 1].f * .72) }] }),
  pantalla: vol('Pantalla de lámpara', 'Cono o tambor, liso o por gajos', { n: 2, gajos: 1, rigido: 100, r: [{ w: 36 }, { y: 24, w: 20 }] }, [['Cónica', R([{ w: 36 }, { y: 24, w: 20 }])], ['Tambor', R([{ w: 35 }, { y: 22, w: 35 }])], ['Pagoda', { n: '3', gajos: '8', suave: 'curvo', ...R([{ w: 44 }, { y: 13, w: 25 }, { y: 14, w: 15 }]) }], ['Cuadrada', { cuad: 100, gajos: '4', ...R([{ w: 34 }, { y: 24, w: 20 }]) }]], { y0: 40, obj: (p, r) => [{ t: 'lampara', y: r[0].y, top: r[r.length - 1].y }] }),
  botella: vol('Funda para botella o jarrón', 'Sigue la silueta aro a aro', { n: 4, gajos: 4, tapa: 'abajo', rigido: 60, r: [{ w: 10 }, { y: 18, w: 10 }, { y: 6, w: 6 }, { y: 6, w: 5 }] }, [['Botella', {}], ['Jarrón', { ...R([{ w: 12 }, { y: 12, w: 24 }, { y: 12, w: 14 }, { y: 6, w: 17 }]), gajos: '6' }]]),
  gorro: vol('Gorro o campana', 'Copa por gajos', { n: 4, gajos: 6, rigido: 60, r: [{ w: 19, f: 22 }, { y: 9, w: 19, f: 22 }, { y: 7, w: 13, f: 15 }, { y: 3, w: 2, f: 2 }] }, [['Gorro', {}], ['Cubreplatos', { gajos: '8', ...R([{ w: 34 }, { y: 6, w: 32 }, { y: 7, w: 20 }, { y: 3, w: 2 }]) }]], { y0: 1 }),
  volumen: vol('Volumen libre', 'Aros que tú colocas: puf, cesta, falda, animal…', { n: 4, gajos: 6, tapa: 'ambas', rigido: 50, r: [{ w: 34 }, { y: 12, w: 50 }, { y: 14, w: 46 }, { y: 10, w: 26 }] }, [['Puf calabaza', {}], ['Falda', { n: '3', gajos: '4', tapa: 'no', ...R([{ w: 70, f: 60 }, { y: 40, w: 38, f: 28 }, { y: 18, w: 27, f: 20 }]) }], ['Cesta', { n: '2', gajos: '1', tapa: 'abajo', ...R([{ w: 24 }, { y: 22, w: 36 }]) }], ['Cono de fiesta', { n: '2', gajos: '1', tapa: 'no', ...R([{ w: 15 }, { y: 22, w: 2 }]) }]]),
  faldaEvase: vol('Falda evasé', 'Ajustada arriba y con caída, por paños', { n: 3, gajos: 4, suave: 'curvo', rigido: 6, r: [{ w: 58, f: 46 }, { y: 32, w: 41, f: 31 }, { y: 18, w: 28.5, f: 21 }] }, [['Corta', {}], ['Larga', R([{ w: 74, f: 60 }, { y: 58, w: 41, f: 31 }, { y: 18, w: 28.5, f: 21 }])], ['Tubo', R([{ w: 37, f: 28 }, { y: 36, w: 40, f: 30 }, { y: 18, w: 28.5, f: 21 }])]], { cat: 'Moda', y0: H => 108 - H, cam: [.4, .15, 1], pieza: 'Paño', pin: 1, obj: () => [{ t: 'busto' }] }),
  gorroNoel: vol('Gorro de Papá Noel', 'Cono con la punta caída', { n: 4, gajos: 2, suave: 'curvo', rigido: 60, r: [{ w: 18.5, f: 21 }, { y: 14, w: 14, f: 16 }, { y: 13, w: 8, f: 9, x: 4, t: -14 }, { y: 9, w: 1.8, f: 1.8, x: 11, t: -32 }] }, [['Adulto', {}], ['Infantil', R([{ w: 16, f: 18 }, { y: 11, w: 12, f: 14 }, { y: 10, w: 7, f: 8, x: 3, t: -14 }, { y: 7, w: 1.8, f: 1.8, x: 8, t: -32 }])]], { cat: 'Navidad' }),
  gorroCocinero: vol('Gorro de cocinero', 'Banda y copa abullonada', { n: 4, gajos: 6, suave: 'recto', corte: 'bandas', tapa: 'arriba', rigido: 50, r: [{ w: 18.5, f: 21 }, { y: 7, w: 18.5, f: 21 }, { y: 9, w: 29, f: 31 }, { y: 6, w: 25, f: 27 }] }, [['Adulto', {}], ['Infantil', R([{ w: 16, f: 18 }, { y: 6, w: 16, f: 18 }, { y: 7, w: 24, f: 26 }, { y: 5, w: 20, f: 22 }])]], { cat: 'Cocina' }),
  aro: vol('Aro servilletero', 'Tira cerrada en aro', { n: 2, gajos: 1, rigido: 90, r: [{ w: 5 }, { y: 4, w: 5 }] }, [['Liso', {}]], { cat: 'Mesa' }),
  tipi: vol('Tipi infantil', 'Cuatro paños en triángulo', { n: 2, gajos: 4, cuad: 100, rigido: 80, r: [{ w: 110 }, { y: 140, w: 12 }] }, [['Niños', {}], ['Mascota', R([{ w: 60 }, { y: 70, w: 8 }])]], { cat: 'Infantil', pieza: 'Paño', th0: -Math.PI * .75 }),
  tope: vol('Tope de puerta', 'Con asa y relleno pesado', { n: 2, gajos: 4, cuad: 100, tapa: 'ambas', rigido: 90, r: [{ w: 17 }, { y: 16, w: 10 }] }, [['Pirámide', {}], ['Cubo', R([{ w: 14 }, { y: 14, w: 14 }])]], { cat: 'Salón', th0: -Math.PI * .75 }),
};
