// Ropa sobre maniquí. Cada pieza se dibuja plana y se coloca ya envuelta en el cuerpo, así que se ve puesta desde el principio.
// Origen del patrón: punto del cuello en el hombro. y hacia abajo, x desde el centro hacia el costado.
import { N, rect, toNorm, evalEdge, edgeLen, edgePts, clamp } from './geo.js';

const cm = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
const P = (k, l, v, min, max, x = {}) => ({ k, l, v, min, max, step: 1, ...x });
const S = (lab, b) => ({ ty: 'seam', lab, b }), H = (b, x) => ({ ty: 'hem', b, ...x });
const HY = 146, FZ = .72;                    // altura del hombro junto al cuello; fondo/ancho del torso
const lerp = (a, b, t) => a + (b - a) * t;
const rev = c => c && [1 - c[2], c[3], 1 - c[0], c[1]];

// arco de elipse: longitud desde el centro delantero -> ángulo, con el costado siempre en 90°
const TB = [[0, 0]]; { let s = 0; for (let i = 1; i <= 90; i++) { const a = (i - .5) / 90 * Math.PI / 2; s += Math.hypot(Math.cos(a), FZ * Math.sin(a)) * Math.PI / 180; TB.push([s, i / 90 * Math.PI / 2]); } }
const QL = TB[90][0];                        // cuarto de contorno con semieje 1
function cuerpo(s, q) {                      // s: distancia al centro, q: cuarto de contorno a esa altura
  const a = q / QL, u = Math.abs(s) / a; let i = 1; while (i < 90 && TB[i][0] < u) i++; const t = (u - TB[i - 1][0]) / (TB[i][0] - TB[i - 1][0]), f = lerp(TB[i - 1][1], TB[i][1], t); return [Math.sign(s) * a * Math.sin(f), a * FZ * Math.cos(f)];
}
const curva = (a, b, x1, y1, x2, y2) => { a.c = toNorm(a, b, x1, y1, x2, y2); return a; };
function entera(R) {                         // mitad derecha (empieza en el centro de arriba) -> pieza entera
  const r = R.map(n => ({ ...n, lab: n.lab && n.lab + 'R' })), m = R.length - 1, o = r.slice();
  for (let i = m; i > 0; i--) { const e = R[i - 1]; o.push({ ...e, x: -R[i].x, y: R[i].y, c: rev(e.c), lab: e.lab && e.lab + 'L', nb: undefined }); }
  o[m] = { ...o[m], ...H('largo'), lab: undefined, c: null }; return o;
}

function prenda(p, o) {
  const G = p.pecho + p.holg, q = G / 4, ah = p.pecho / 8 + 10 + p.holg * .1, sw = p.hombro / 2, sl = 4.6, nw = o.nw || 7.8, L = p.largo, W = Math.min(41, L - 4), ent = (p.entalle || 0) / 4, hq = q + (p.vuelo || 0) / 4, corto = L < 46;
  const qy = y => y <= ah ? q : corto ? lerp(q, hq, (y - ah) / (L - ah)) : y < W ? lerp(q, q - ent, (y - ah) / (W - ah)) : lerp(q - ent, hq, clamp((y - W) / Math.max(14, Math.min(24, L - W)), 0, 1) ** .8 * (L - W < 24 ? 1 : 1) + Math.max(0, 0));
  const lado = (l, b) => { const n = [N(q, ah, S(l, 'holg'))]; if (!corto) { const w = N(q - ent, W, S(l, 'entalle')); n.push(w); curva(n[0], w, q - ent * .1, lerp(ah, W, .4), q - ent, lerp(ah, W, .75)); if (L - W > 26) { const k = N(hq, W + 24, S(l, 'vuelo')); curva(w, k, q - ent, W + 7, hq - .3, W + 15); if (p.vuelo > 14) { k.x = lerp(q - ent, hq, 24 / (L - W)); w.c = null; } n.push(k); } } return n; };
  const recta = p.vuelo > 14, qv = y => recta && !corto && y > W ? lerp(q - ent, hq, (y - W) / (L - W)) : qy(y);
  const sisa = (a, b, f) => curva(a, b, sw - (f ? 2.6 : 1.4), sl + (ah - sl) * .52, sw + (q - sw) * .1 - (f ? 1 : .2), ah);
  const pos = (s, y, f, out = 0) => {        // punto del torso; f: 1 delante, -1 detrás
    const Q = Math.max(qv(y), 1), [X0, Z0] = cuerpo(s, Q), t = y < ah ? clamp((ah - y) / ah, 0, 1.1) : 0, X = lerp(X0, s, Math.min(1, t)), z1 = f > 0 ? 2.4 + Math.max(0, 7 - Math.abs(s)) * .55 : 3.2 + Math.max(0, 9 - Math.abs(s)) * .38, Z = lerp(Z0, z1, Math.min(1, t) ** (f > 0 ? 2.3 : 2.8)); const d = Math.hypot(X, Z / FZ) || 1; return [X + X / d * out, HY - y, f * (Z + Z / FZ / d * out)];
  };
  // espalda
  const e0 = N(0, 2.2, o.cuello ? S('n') : H()), e1 = N(nw, 0, S('h', 'hombro')), e2 = N(sw, sl, S('s')), ls = lado('l');
  curva(e0, e1, nw * .55, 2.2, nw * .92, 1.5); sisa(e2, ls[0], 0);
  const esp = { id: 'espalda', name: 'Espalda', nodes: entera([e0, e1, e2, ...ls, N(hq, L, H('largo'))]), qty: 1, inst: [(x, y) => pos(x, y, -1)] };
  const pcs = [], sm = [], bot = [], bands = [], ext = o.abre ? (o.ext ?? 2) : 0;
  // delantero
  const nd = o.pico ? p.escote : o.solapa ? 8.5 : p.escote || 8, d1 = N(sw, sl, S('s')), lf = lado('l'); sisa(d1, lf[0], 1);
  let del, dn, cuello3;
  if (!o.abre) {
    const d0 = N(0, nd, o.cuello ? S('n') : H('escote')), h = N(nw, 0, S('h', 'hombro')); o.pico ? d0.c = null : curva(d0, h, nw * .62, nd, nw, nd * .5);
    del = { id: 'delantero', name: 'Delantero', nodes: entera([d0, h, d1, ...lf, N(hq, L, H('largo'))]), qty: 1, inst: [(x, y) => pos(x, y, 1)] };
    cuello3 = [d0, h];
  } else {
    const brk = o.solapa ? p.cruce : 0, R0 = [nw + .4, -1], R1 = [-ext, brk], rl = Math.hypot(R1[0] - R0[0], R1[1] - R0[1]), rn = [(R1[1] - R0[1]) / rl, -(R1[0] - R0[0]) / rl];   // normal hacia el costado
    const h = N(nw, 0, S('h', 'hombro')), nod = [h, d1, ...lf, N(hq, L, H('largo'))]; dn = nod;
    const rd = o.solapa ? Math.min(9, L * .12) : 0; if (rd) { const a = N(-ext + rd, L, H('largo', { hw: .01 })), b = N(-ext, L - rd, { ty: 'seam' }); curva(a, b, -ext + rd * .4, L, -ext, L - rd * .4); a.ty = 'seam'; nod.push(a, b); } else nod.push(N(-ext, L, { ty: 'seam' }));
    if (o.solapa) { const tip = N(R0[0] + (R1[0] - R0[0]) * .26 - rn[0] * p.solapa, R0[1] + (R1[1] - R0[1]) * .26 - rn[1] * p.solapa, { ty: 'seam', nb: 'solapa' }), g = N(lerp(tip.x, nw, .42), tip.y - .6, S('n')); const br = N(-ext, brk, { ty: 'seam', nb: 'cruce' }); curva(br, tip, -ext - 1.6, brk * .72, tip.x - 1.2, tip.y + 9); nod.push(br, tip, g); }
    else { const c = N(-ext, nd, o.cuello ? S('n') : { ty: 'seam', b: 'escote' }); if (o.pico) curva(c, h, -ext + 1, nd * .62, nw * .7, nd * .3); else curva(c, h, nw * .5, nd, nw, nd * .5); nod.push(c); }
    const pl = sd => (x, y) => { let k = 0; if (o.solapa) { const d = (x - R0[0]) * rn[0] + (y - R0[1]) * rn[1]; if (d < 0 && y < brk) { x -= 2 * d * rn[0]; y -= 2 * d * rn[1]; k = Math.min(1, -d / 1.4) * 1.1; } } const a = pos(x, Math.max(y, -1), 1, k + (sd < 0 && x < ext + 3 ? .55 : 0)); return [sd * a[0], a[1], a[2]]; };
    del = { id: 'delantero', name: 'Delantero', nodes: nod, qty: 2, inst: [pl(1), pl(-1)], note: 'Uno en espejo' };
    const nB = p.botones ?? (o.solapa ? 2 : 0); for (let i = 0; i < nB; i++) bot.push({ p: ['delantero', 1, 0, (o.solapa ? brk + 1.5 : nd + 2) + i * (o.solapa ? 10 : (L - nd - 12) / Math.max(1, nB - 1))], r: o.solapa ? 1.15 : .65 });
    cuello3 = o.solapa ? [nod[nod.length - 1], h] : [nod[nod.length - 1], h];
    if (o.solapa) { const y = Math.min(L - 14, 56), x = q * .3, w = 13.5; pcs.push({ id: 'tapeta', name: 'Tapeta de bolsillo', sim: false, qty: 4, nodes: rect(w, 5.5, { l: [0, 1, 2, 3].map(() => S()) }), note: 'Dos por bolsillo' }); for (const i of [0, 1]) bands.push({ pts: Array.from({ length: 7 }, (_, k) => ['delantero', i, x + w * k / 6, y - k * .12]), w: 5, col: 'A' }); pcs.push({ id: 'vista', name: 'Vista del delantero', sim: false, qty: 2, nodes: rect(11, L - 2, { l: [0, 1, 2, 3].map(() => S()) }), note: 'Copiar la forma del borde delantero y la solapa' }); }
  }
  pcs.unshift(del, esp); const DN = del.nodes, E = esp.nodes, ab = !!o.abre;
  for (const [i, k] of [[0, 'R'], [1, 'L']]) { const D = (l) => ab ? ['delantero', i, l] : ['delantero', 0, l + k]; sm.push([...D('h'), 'espalda', 0, 'h' + k], [...D('l'), 'espalda', 0, 'l' + k]); }
  // mangas
  if (p.manga > 0) {
    const len = (n, lab) => n.reduce((s, a, i) => a.lab === lab ? s + edgeLen(a, n[(i + 1) % n.length]) : s, 0), AH = (len(DN, ab ? 's' : 'sR') + len(E, 'sR')) / 2 * 1.02, ch = (ah - sl) * .74; let a = 6, b = 45;
    const copa = w => { const A = N(-w, 0), B = N(0, -ch); curva(A, B, -w * .52, .2, -w * .5, -ch); return A.c && edgeLen(A, B); }; for (let i = 0; i < 30; i++) { const w = (a + b) / 2; copa(w) < AH ? a = w : b = w; }
    const w = a, Lm = Math.max(p.manga, ch + 3), cw = lerp(w, Math.min(w, p.puno / 2), clamp((Lm - ch) / 44, .25, 1)), n = [N(-w, 0, S('mb')), N(0, -ch, S('mf')), N(w, 0, S('u1')), N(cw, Lm - ch, H('manga')), N(-cw, Lm - ch, S('u2', 'puno'))]; n[2].b = 'puno';
    curva(n[0], n[1], -w * .52, .2, -w * .5, -ch); curva(n[1], n[2], w * .5, -ch, w * .52, .2);
    const ax = q / QL, al = .1, r0 = w / Math.PI, pl = sd => (x, v) => { const hw = v > 0 ? lerp(w, cw, v / (Lm - ch)) : w, r = hw / Math.PI, t = clamp(x / hw, -1.05, 1.05) * Math.PI, u = clamp(-v / ch, 0, 1.05), k = Math.max(0, v); let X = ax - 3.2 + r0 + Math.sin(al) * k + r * Math.cos(t), Y = HY - ah - Math.cos(al) * k + u * (ah - sl), Z = r * .95 * Math.sin(t) + k * k * .0011; X = lerp(X, sw + .4, Math.min(1, u) ** 1.7); return [sd * X, Y, Z]; };
    pcs.splice(2, 0, { id: 'manga', name: 'Manga', nodes: n, qty: 2, inst: [pl(1), pl(-1)], note: 'Una en espejo' });
    for (const [i, k] of [[0, 'R'], [1, 'L']]) sm.push(['manga', i, 'mf', ...(ab ? ['delantero', i, 's'] : ['delantero', 0, 's' + k])], ['manga', i, 'mb', 'espalda', 0, 's' + k], ['manga', i, 'u1', 'manga', i, 'u2']);
  }
  // cuello
  if (o.cuello) {
    const st = o.cuello === 'tira' ? 3.5 : 3, fall = o.cuello === 'tira' ? 0 : p.cuelloH || 5, h = st + fall, half = [], f = del.inst[0], b = esp.inst[0];
    for (const q3 of edgePts(e0, e1, 16)) half.push(b(q3[0], q3[1])); const Lb = edgeLen(e0, e1), Lf = edgeLen(...cuello3), rv = edgePts(...cuello3, 16).reverse(); rv.slice(1).forEach(v => half.push(f(v[0], v[1])));
    const at = s => { const a = Math.abs(s); let i, t; if (a <= Lb) { const k = a / Lb * 16; i = Math.min(15, Math.floor(k)); t = k - i; } else { const k = 16 + (a - Lb) / Lf * 16; i = Math.min(31, Math.floor(k)); t = k - i; } const A = half[i], B = half[i + 1]; return [Math.sign(s || 1) * lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]; };
    const T = Lb + Lf, n = [N(-T - (fall ? 1.2 : 0), -h / 2, H(0, { ty: 'seam' })), N(T + (fall ? 1.2 : 0), -h / 2, { ty: 'seam' }), N(T, h / 2, S('cR')), N(Lb, h / 2, S('cB')), N(-Lb, h / 2, S('cL')), N(-T, h / 2, { ty: 'seam' })];
    const pl = (x, y) => { const v = h / 2 - y, c = at(clamp(x, -T, T)), d = Math.hypot(c[0], c[2] + 1) || 1, ux = c[0] / d, uz = (c[2] + 1) / d, back = clamp(-c[2] / 5 + .5, .25, 1), s = st * (o.solapa ? back : 1); if (v <= st) return [c[0] - ux * v * .12 + (x - clamp(x, -T, T)) * .3, c[1] + v / st * s * .95, c[2] - uz * v * .12]; const w = v - st, r = Math.min(1, w); return [c[0] + ux * (r * .9 + w * .66), c[1] + s * .95 - w * .7, c[2] + uz * (r * .9 + w * .66)]; };
    pcs.splice(p.manga > 0 ? 3 : 2, 0, { id: 'cuello', name: o.cuello === 'tira' ? 'Tira de cuello' : 'Cuello', nodes: n, qty: 2, inst: [pl], note: 'Dos: una por arriba y otra por debajo' }); pcs.find(x => x.id === 'cuello').inst.length = 1;
    sm.push(['cuello', 0, 'cB', 'espalda', 0, 'n']); sm.push(['cuello', 0, 'cR', 'delantero', 0, ab ? 'n' : 'nR'], ['cuello', 0, 'cL', 'delantero', ab ? 1 : 0, ab ? 'n' : 'nL']);
    E.forEach(v => { if (v.lab === 'nR' || v.lab === 'nL') v.lab = 'n'; });
  }
  return { pieces: pcs, seams: sm, obj: [{ t: 'maniqui' }], near: 13, cam: [.42, .14, 1], bands, botones: bot, sim: { hold: o.hold ?? .09, grav: .5, puesta: 1 }, h3: [{ k: 'largo', at: [hq * .5, HY - L - 5, 14], dir: [0, -1, 0] }, ...(p.manga > 0 ? [{ k: 'manga', at: [q / QL + 10, HY - sl - p.manga * .97 - 4, 2], dir: [0, -1, 0] }] : []), { k: 'hombro', at: [sw + 5, HY + 1, 0], dir: [1, 0, 0] }], notions: o.notions || [], steps: o.steps };
}
const base = (x = {}) => { const v = { pecho: 94, holg: 12, hombro: 42, largo: 68, manga: 60, puno: 26, entalle: 10, vuelo: 0, ...x }; return [P('pecho', 'Contorno de pecho', v.pecho, 60, 140, { g: 'Cuerpo' }), P('hombro', 'Ancho de hombros', v.hombro, 28, 60, { g: 'Cuerpo' }), P('holg', 'Holgura', v.holg, 2, 50, { g: 'Prenda' }), P('largo', 'Largo', v.largo, 30, 135, { g: 'Prenda' }), ...(v.sinManga ? [] : [P('manga', 'Largo de manga', v.manga, 0, 70, { g: 'Prenda' }), P('puno', 'Ancho del puño', v.puno, 16, 50, { g: 'Prenda' })]), P('entalle', 'Entalle en la cintura', v.entalle, 0, 28, { g: 'Prenda' }), P('vuelo', 'Vuelo del bajo', v.vuelo, 0, 120, { g: 'Prenda' })]; };
const tallas = (f = x => x) => [['XS', 82, 38], ['S', 88, 40], ['M', 94, 42], ['L', 102, 44], ['XL', 112, 46]].map(([n, pecho, hombro]) => [n, f({ pecho, hombro })]);
const AVISO = 'Es un patrón base. Antes de cortar la tela buena, prueba con una glasilla y ajusta.';
const sin = p => ({ ...p, manga: 0 });
export const PRENDAS = {
  americana: { cat: 'Moda', name: 'Chaqueta de traje', desc: 'Americana con solapa, cuello y bolsillos', params: [...base({ holg: 14, largo: 70, entalle: 12, vuelo: 4 }), P('solapa', 'Ancho de solapa', 8, 4, 13, { g: 'Delantero' }), P('cruce', 'Altura del primer botón', 40, 24, 55, { g: 'Delantero' }), P('cuelloH', 'Alto del cuello', 5, 3, 8, { g: 'Delantero' }), P('botones', 'Botones', 2, 1, 4, { g: 'Delantero', u: 'ud' })], presets: [...tallas(), ['Oversize', { holg: 28, hombro: 48, largo: 76, entalle: 0 }], ['Corta', { largo: 54 }]],
    build: p => prenda(p, { abre: 1, solapa: 1, cuello: 'solapa', notions: ['Entretela para delanteros, vistas, cuello y tapetas', 'Forro: delantero, espalda y mangas', 'Hombreras finas', `${Math.round(p.botones)} botones grandes y 6 pequeños para las mangas`], steps: [AVISO, 'Entretelar delanteros, vistas y cuello.', 'Montar los bolsillos con su tapeta.', 'Coser hombros y costados y planchar las costuras abiertas.', 'Coser el cuello al escote hasta la muesca de la solapa.', 'Coser las vistas al borde del delantero, volver y planchar la solapa sobre la línea de quiebre.', 'Montar las mangas embebiendo la copa.', 'Poner hombreras y forro, y terminar con ojales y botones.'] }) },
  chaqueta: { cat: 'Moda', name: 'Chaqueta abierta o kimono', desc: 'Sin cuello, recta y fácil', params: [...base({ holg: 24, hombro: 48, largo: 72, manga: 46, puno: 42, entalle: 0 }), P('escote', 'Profundidad del escote', 22, 8, 45, { g: 'Prenda' })], presets: [...tallas(({ pecho, hombro }) => ({ pecho, hombro: hombro + 6 })), ['Bata larga', { largo: 105 }]],
    build: p => prenda(p, { abre: 1, pico: 1, ext: -1, steps: [AVISO, 'Coser los hombros.', 'Coser las mangas en plano.', 'Cerrar costados y mangas en una sola costura.', 'Rematar delanteros y escote con una tira de la misma tela.', 'Hacer los bajos.'] }) },
  camiseta: { cat: 'Moda', name: 'Camiseta', desc: 'Delantero, espalda y mangas', params: [...base({ holg: 6, hombro: 40, largo: 62, manga: 21, puno: 34, entalle: 2 }), P('escote', 'Profundidad del escote', 9, 5, 25, { g: 'Prenda' })], presets: [...tallas(({ pecho, hombro }) => ({ pecho, hombro: hombro - 2 })), ['Manga larga', { manga: 60, puno: 20 }], ['Oversize', { holg: 26, hombro: 52, largo: 70, manga: 24, puno: 42 }]],
    build: p => prenda(p, { notions: ['Tira de cuello en tejido elástico de 4 cm de ancho', 'Aguja para punto'], steps: [AVISO, 'Coser los hombros.', 'Coser la tira del cuello estirándola un poco.', 'Coser las mangas en plano.', 'Cerrar costados y mangas de una vez.', 'Hacer los bajos con aguja doble.'] }) },
  camisa: { cat: 'Moda', name: 'Camisa', desc: 'Con cuello y botones', params: [...base({ holg: 14, largo: 74, manga: 61, puno: 24, entalle: 4 }), P('cuelloH', 'Alto del cuello', 4.5, 3, 8, { g: 'Prenda', step: .5 }), P('botones', 'Botones', 6, 3, 9, { g: 'Prenda', u: 'ud' })], presets: [...tallas(), ['Manga corta', { manga: 24, puno: 38 }], ['Vestido camisero', { largo: 100, vuelo: 24, entalle: 12 }]],
    build: p => prenda({ ...p, escote: 8 }, { abre: 1, cuello: 'camisa', notions: [`${Math.round(p.botones)} botones de 11 mm`, 'Entretela para el cuello y las tapetas'], steps: [AVISO, 'Entretelar cuello y tapetas.', 'Doblar y pespuntear las tapetas del delantero.', 'Coser hombros y montar el cuello.', 'Coser las mangas y cerrar costados.', 'Hacer puños, bajo, ojales y botones.'] }) },
  chaleco: { cat: 'Moda', name: 'Chaleco', desc: 'Escote en pico, sin mangas', params: [...base({ holg: 8, hombro: 36, largo: 56, entalle: 10, sinManga: 1 }), P('escote', 'Profundidad del escote', 26, 10, 40, { g: 'Prenda' }), P('botones', 'Botones', 4, 1, 7, { g: 'Prenda', u: 'ud' })], presets: tallas(({ pecho, hombro }) => ({ pecho, hombro: hombro - 6 })),
    build: p => prenda(sin(p), { abre: 1, pico: 1, notions: [`${Math.round(p.botones)} botones`, 'Forro: las mismas piezas', 'Entretela para los delanteros'], steps: [AVISO, 'Coser los hombros de la tela y del forro.', 'Unir tela y forro por delanteros, escote y sisas.', 'Volver por los costados y cerrarlos.', 'Hacer ojales y poner botones.'] }) },
  vestido: { cat: 'Moda', name: 'Vestido', desc: 'De línea A, con o sin mangas', params: [...base({ holg: 6, hombro: 38, largo: 95, manga: 0, puno: 32, entalle: 14, vuelo: 50 }), P('escote', 'Profundidad del escote', 12, 6, 28, { g: 'Prenda' })], presets: [...tallas(({ pecho, hombro }) => ({ pecho, hombro: hombro - 4 })), ['Recto', { vuelo: 6 }], ['Con mucho vuelo', { vuelo: 110 }], ['Con manga corta', { manga: 20 }]],
    build: p => prenda(p, { hold: .035, notions: ['Cremallera invisible de 50 cm en la espalda o el costado', 'Vistas de escote y sisas, o bies'], steps: [AVISO, 'Coser hombros y costados, dejando sitio para la cremallera.', 'Poner la cremallera.', 'Rematar escote y sisas con vistas o bies.', 'Colgarlo un día, igualar el bajo y coserlo.'] }) },
  pantalon: { cat: 'Moda', name: 'Pantalón', desc: 'De traje, con dos delanteros y dos traseros', params: [P('cintura', 'Contorno de cintura', 78, 50, 130, { g: 'Cuerpo' }), P('cadera', 'Contorno de cadera', 100, 66, 150, { g: 'Cuerpo' }), P('tiro', 'Tiro', 27, 18, 36, { g: 'Cuerpo' }), P('largo', 'Largo total', 98, 30, 104, { g: 'Prenda' }), P('bajo', 'Ancho del bajo', 42, 26, 80, { g: 'Prenda' }), P('holg', 'Holgura', 6, 0, 30, { g: 'Prenda' })], presets: [['S', { cintura: 72, cadera: 94 }], ['M', {}], ['L', { cintura: 86, cadera: 108 }], ['Pitillo', { bajo: 32, holg: 2 }], ['Ancho', { bajo: 64, holg: 14 }], ['Corto', { largo: 45, bajo: 60 }]],
    build(p) {
      const CY = 108, q = (p.cadera + p.holg) / 4, w = Math.min(q, p.cintura / 4 + 1), T = p.tiro, L = p.largo, bj = p.bajo / 4, ax = 9.6, mk = (f, baja = 0) => {
        const g = f > 0 ? p.cadera * .045 : p.cadera * .1, ex = f > 0 ? 0 : 1, fork = N(-g, T + baja, S('en')), mid = q / 2 - .8, hem = Math.min(L, 105), kn = Math.min(52, L - 6), wk = (y => lerp((q + g) / 2, bj, clamp((y - T) / (hem - T), 0, 1) ** .62)), M = y => lerp((q - g) / 2, mid, clamp((y - T) / 26, 0, 1)), cad = T * .66;
        const n = [N(0, 0, S('ci', 'cintura')), N(w, 0, S('co')), N(q, cad, S('co', 'holg'))]; curva(n[1], n[2], w + (q - w) * .6, cad * .4, q, cad * .7); const kx = M(kn) + wk(kn), hx = M(hem) + bj; curva(n[2], { x: kx, y: kn }, q, lerp(cad, kn, .3), kx, lerp(cad, kn, .75)); n.push(N(kx, kn, S('co')), N(hx, hem, H('largo')), N(M(hem) - bj, hem, S('en', 'bajo')), N(M(kn) - wk(kn), kn, S('en'))); const kk = n[n.length - 1]; curva(kk, fork, kk.x, lerp(kn, T, .5), -g * .4, T + 9); fork.lab = 'ti'; const f2 = N(0, T * .55, S('ti')); curva(fork, f2, -g * .3, T + baja * .5 - .4, 0, T * .85); n.push(fork, f2);
        const pl = sd => (x, y) => { const Q = lerp(w, q, clamp(y / cad, 0, 1)), a = cuerpo(clamp(x, 0, Q), Math.max(Q, 5)), A = [a[0], a[1]]; if (x < 0) { A[0] = -.2; A[1] = lerp(a[1], 0, clamp(-x / g, 0, 1)); } const c = M(y), hw = wk(Math.max(y, T)), t = clamp((x - c) / hw, -1, 1) * Math.PI / 2, r = hw * 2 / Math.PI, B = [ax + (y > T ? (y - T) * .015 : 0) + r * Math.sin(t), r * Math.cos(t)], k = clamp((y - T * .8) / (T * .55), 0, 1), s = k * k * (3 - 2 * k); return [sd * Math.max(.15, lerp(A[0], B[0], s)), CY - y, f * lerp(A[1], B[1], s) - (f > 0 ? 0 : .3)]; };
        return { id: f > 0 ? 'delantero' : 'trasero', name: f > 0 ? 'Delantero' : 'Trasero', nodes: n, qty: 2, inst: [pl(1), pl(-1)], note: 'Uno en espejo' };
      }, ent = q => q.nodes.reduce((s, a, i, n) => a.lab === 'en' ? s + edgeLen(a, n[(i + 1) % n.length]) : s, 0), D = mk(1), lD = ent(D); let u0 = 0, u1 = 5; for (let i = 0; i < 16; i++) { const u = (u0 + u1) / 2; ent(mk(-1, u)) > lD ? u0 = u : u1 = u; } const T2 = mk(-1, u0), sm = []; /* la entrepierna de atrás baja lo justo para medir igual que la de delante */ for (const i of [0, 1]) sm.push(['delantero', i, 'co', 'trasero', i, 'co'], ['delantero', i, 'en', 'trasero', i, 'en']); sm.push(['delantero', 0, 'ti', 'delantero', 1, 'ti'], ['trasero', 0, 'ti', 'trasero', 1, 'ti']);
      const cin = p.cintura + 8; return { pieces: [D, T2, { id: 'cinturilla', name: 'Cinturilla', sim: false, qty: 1, nodes: rect(cin, 8, { l: [0, 1, 2, 3].map(() => S()) }), note: 'Se dobla a lo largo: queda de 4 cm' }], seams: sm, obj: [{ t: 'maniqui' }], near: 13, cam: [.42, .1, 1], sim: { hold: .09, grav: .5, puesta: 1 }, h3: [{ k: 'largo', at: [10, CY - L - 4, 12], dir: [0, -1, 0] }, { k: 'cadera', at: [q / QL + 4, CY - 18, 0], dir: [1, 0, 0] }], notions: ['Cremallera de 18 cm', '1 botón o gancho', 'Entretela para la cinturilla'], steps: [AVISO, 'Coser las pinzas de la espalda si hace falta ajustar la cintura.', 'Coser costados y entrepiernas de cada pierna.', 'Meter una pierna dentro de la otra y coser el tiro.', 'Poner la cremallera y la cinturilla.', 'Probar, marcar el bajo y coserlo.'] };
    } },
};

// chaqueta y pantalón a la vez
{ const A = PRENDAS.americana, B = PRENDAS.pantalon, ren = k => ({ largo: 'largoP', holg: 'holgP' }[k] || k);
  PRENDAS.traje = { cat: 'Moda', name: 'Traje completo', desc: 'Chaqueta y pantalón juntos', params: [...A.params.map(q => ({ ...q, g: { Cuerpo: 'Cuerpo', Prenda: 'Chaqueta', Delantero: 'Chaqueta' }[q.g] })).sort((a, b) => (a.g === 'Chaqueta') - (b.g === 'Chaqueta')), ...B.params.map(q => ({ ...q, k: ren(q.k), g: 'Pantalón' }))], presets: [['S', { pecho: 88, hombro: 40, cintura: 72, cadera: 94 }], ['M', {}], ['L', { pecho: 102, hombro: 44, cintura: 86, cadera: 108 }], ['XL', { pecho: 112, hombro: 46, cintura: 98, cadera: 118 }]],
    build(p) { const a = A.build(p), b = B.build({ ...p, largo: p.largoP, holg: p.holgP }), id = k => 'pan_' + k; b.pieces.forEach(q => { q.id = id(q.id); q.name = q.name === 'Cinturilla' ? q.name : 'Pantalón, ' + q.name.toLowerCase(); q.nodes.forEach(n => { if (n.b) n.b = ren(n.b); }); }); a.pieces.forEach(q => { if (['delantero', 'espalda'].includes(q.id)) q.name = 'Chaqueta, ' + q.name.toLowerCase(); }); return { ...a, near: 0, cam: [.42, .06, 1], pieces: [...a.pieces, ...b.pieces], seams: [...a.seams, ...b.seams.map(s => [id(s[0]), s[1], s[2], id(s[3]), s[4], s[5]])], h3: [...a.h3, ...b.h3.map(h => ({ ...h, k: ren(h.k) }))], notions: [...a.notions, ...b.notions], steps: [...a.steps, ...b.steps.slice(1).map(t => 'Pantalón: ' + t[0].toLowerCase() + t.slice(1))] }; } }; }
// envuelve en el torso una pieza libre colocada delante o detrás (altura y en cm: hombro 146, cintura 105, cadera 90)
export function envolver(T, tr) {
  const y0 = ((T.ry % 360) + 360) % 360, f = y0 < 35 || y0 > 325 ? 1 : Math.abs(y0 - 180) < 35 ? -1 : 0; if (!f || Math.abs(T.rx) > 35) return tr;
  return (x, y) => { const [X, Y] = tr(x, y), q = 27.5, s = Math.min(Math.abs(X), q), [a, b] = cuerpo(s, q), t = clamp((Y - 122) / 24, 0, 1), ex = Math.max(0, Math.abs(X) - q); return [Math.sign(X || 1) * (lerp(a, s, t) + ex), Y, f * (lerp(b, 3, t ** 2.4) + .6)]; };
}
