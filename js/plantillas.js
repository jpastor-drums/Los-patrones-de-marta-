// Catálogo de diseños. Cada plantilla recibe sus medidas (cm) y devuelve las piezas del patrón,
// qué lados se cosen entre sí, cómo se colocan en 3D al empezar y los pasos de confección.
import { N, rect, ellipse, SHAPES, TAU, toNorm, edgeLen, smooth, toPoly, bbox, clamp } from './geo.js';
import { VOLUMENES } from './volumen.js';
import { PRENDAS, envolver } from './prendas.js';

const cm = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
const P = (k, l, v, min, max, x = {}) => ({ k, l, v, min, max, step: 1, ...x });
const SEL = (k, l, v, opts) => ({ k, l, v, opts });
const S = (lab, b) => ({ ty: 'seam', lab, b });
const H = (b, x) => ({ ty: 'hem', b, ...x });
const flat = y => (x, z) => [x, y, z];
const sum = (a, f = x => x) => a.reduce((s, x) => s + f(x), 0);

// tira: lados superior e inferior divididos en tramos
function strip(top, bot, h, l = {}, r = {}) {
  const L = sum(top, s => s.l), o = []; let x = -L / 2;
  for (const { l: q, ...s } of top) { o.push(N(x, -h / 2, s)); x += q; }
  o.push(N(L / 2, -h / 2, r)); x = L / 2;
  for (const { l: q, ...s } of [...bot].reverse()) { o.push(N(x, h / 2, s)); x -= q; }
  o.push(N(-L / 2, h / 2, l));
  return o;
}
// tiras con las que se hace la cenefa (contorno de lados rectos)
function cenefa(main, w) {
  const n = main.nodes, k = n.length, L = [];
  if (!w || n.some(q => q.c)) { if (w) { main.cen = w; } return []; }
  main.cen = w;
  const seen = [];
  for (let i = 0; i < k; i++) {
    const p = n[(i + k - 1) % k], a = n[i], b = n[(i + 1) % k], c = n[(i + 2) % k];
    const ang = (o, q, r) => { const v = [q.x - o.x, q.y - o.y], u = [r.x - o.x, r.y - o.y]; return Math.acos(clamp((v[0] * u[0] + v[1] * u[1]) / Math.hypot(...v) / Math.hypot(...u), -1, 1)); };
    const l = Math.hypot(b.x - a.x, b.y - a.y), e1 = w / Math.tan(ang(a, p, b) / 2), e2 = w / Math.tan(ang(b, a, c) / 2);
    const s = seen.find(q => Math.abs(q.l - l) < .05 && Math.abs(q.e1 - e1) < .05);
    if (s) s.n++; else seen.push({ l, e1, e2, n: 1 });
    a.ty = 'seam';
  }
  seen.forEach((s, i) => L.push({ id: 'cen' + i, name: `Cenefa ${cm(s.l)}`, fab: 'B', sim: false, qty: s.n, nodes: [N(-s.l / 2, -w / 2, { ty: 'seam', b: i ? undefined : undefined }), N(s.l / 2, -w / 2, { ty: 'seam' }), N(s.l / 2 - s.e2, w / 2, { ty: 'seam', b: 'cenefa' }), N(-s.l / 2 + s.e1, w / 2, { ty: 'seam' })] }));
  return L;
}

// ---------- objetos sobre los que se coloca la tela ----------
export const OBJ = { mesa: 'Mesa rectangular', mesaR: 'Mesa redonda', esfera: 'Bola', colgada: 'Colgada de un gancho', barra: 'Sobre una barra', suelo: 'Extendida en el suelo' };
function lugar(p) {
  switch (p.obj) {
    case 'mesaR': return { obj: [{ t: 'mesaR', D: 90, H: 74 }], y: 76 };
    case 'esfera': return { obj: [{ t: 'esfera', R: 22, y: 60 }], y: 84 };
    case 'colgada': return { obj: [{ t: 'gancho', y: 150 }], y: 150, colg: true };
    case 'barra': return { obj: [{ t: 'barra', L: 160, y: 120, R: 2 }], y: 124 };
    case 'suelo': return { obj: [], y: 1.5 };
    default: return { obj: [{ t: 'mesa', L: 130, W: 80, H: 74 }], y: 76 };
  }
}
const pObj = v => SEL('obj', 'Colocar en', v, OBJ);

// ---------- mesa ----------
const mesaH3 = p => [
  { k: 'L', at: [p.L / 2 + 4, p.H + 3, 0], dir: [1, 0, 0] }, { k: 'W', at: [0, p.H + 3, p.W / 2 + 4], dir: [0, 0, 1] }];
const pMesa = [P('L', 'Largo de la mesa', 160, 40, 400, { g: 'Mesa' }), P('W', 'Ancho de la mesa', 90, 40, 200, { g: 'Mesa' }), P('H', 'Alto de la mesa', 75, 30, 110, { g: 'Mesa' })];

function volantes(edges, vol, fr) {        // edges: [{lab, len, at(t)->[x,z], n:[x,z]}]
  const pcs = [], seams = [];
  edges.forEach((e, i) => {
    const nx = edges[(i + 1) % edges.length].lab;
    pcs.push({
      id: 'vol' + (i + 1), name: `Volante ${i + 1}`, fab: 'B', nodes: strip([{ l: e.len * fr, ty: 'seam', lab: 'v' + e.lab }], [{ l: e.len * fr, ty: 'hem', b: 'volante' }], vol, S('i' + e.lab), S('d' + e.lab)),
      inst: [(x, y) => { const q = e.at(x / (e.len * fr) + .5), k = (y + vol / 2); return [q[0] + e.nn(x / (e.len * fr) + .5)[0] * (.6 + k * .35), e.y - k * .93, q[1] + e.nn(x / (e.len * fr) + .5)[1] * (.6 + k * .35)]; }],
      note: `Fruncir el lado largo de ${cm(e.len * fr)} hasta ${cm(e.len)} cm`,
    });
    seams.push(['tapa', 0, e.lab, 'vol' + (i + 1), 0, 'v' + e.lab], ['vol' + (i + 1), 0, 'd' + e.lab, 'vol' + ((i + 1) % edges.length + 1), 0, 'i' + nx]);
  });
  return { pcs, seams };
}

const T = {};
T.mantelRect = {
  cat: 'Mesa', name: 'Mantel rectangular', desc: 'Cuadrado o rectangular, con cenefa o volante',
  params: [...pMesa, P('caida', 'Caída', 25, 5, 90, { g: 'Mantel' }), P('radio', 'Esquinas redondeadas', 0, 0, 60, { g: 'Mantel' }), P('cenefa', 'Cenefa de otra tela', 0, 0, 25, { g: 'Mantel' }), P('volante', 'Volante', 0, 0, 40, { g: 'Mantel' }), P('frunce', 'Fruncido del volante', 1.6, 1, 3, { g: 'Mantel', step: .1, u: '×', if: p => p.volante >= 3 })],
  presets: [['2 personas', { L: 80, W: 80 }], ['4 personas', { L: 120, W: 80 }], ['6 personas', { L: 160, W: 90 }], ['8 personas', { L: 200, W: 100 }], ['12 personas', { L: 280, W: 100 }]],
  build(p) {
    const v = p.volante >= 3 ? Math.min(p.volante, p.caida - 1) : 0, c = p.caida - v, X = p.L + 2 * c, Y = p.W + 2 * c, y = p.H + 2;
    const l = v ? ['a', 'b', 'c', 'd'].map(q => S(q, 'caida')) : [0, 1, 2, 3].map(() => H('caida'));
    const tapa = { id: 'tapa', name: 'Mantel', nodes: rect(X, Y, { l, r: v ? 0 : Math.min(p.radio, p.caida), corner: { b: 'radio' } }), inst: [flat(y)] };
    const o = { pieces: [tapa], seams: [], obj: [{ t: 'mesa', L: p.L, W: p.W, H: p.H }], h3: mesaH3(p) };
    if (v) {
      const x = X / 2, z = Y / 2, E = (lab, a, b, n) => ({ lab, len: Math.hypot(b[0] - a[0], b[1] - a[1]), y, at: t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], nn: t => n });
      const r = volantes([E('a', [-x, -z], [x, -z], [0, -1]), E('b', [x, -z], [x, z], [1, 0]), E('c', [x, z], [-x, z], [0, 1]), E('d', [-x, z], [-x, -z], [-1, 0])], v, p.frunce);
      o.pieces.push(...r.pcs); o.seams = r.seams;
    } else o.pieces.push(...cenefa(tapa, p.cenefa));
    o.steps = [`Cortar el mantel con su margen de remate.`, ...(v ? ['Unir los volantes por los lados cortos hasta cerrar el aro.', 'Hacer el dobladillo del bajo del volante.', 'Pasar dos hilos de fruncir por arriba, repartir los frunces y coserlo al mantel derecho con derecho.', 'Sobrehilar y pespuntear la costura hacia el mantel.']
      : p.cenefa ? ['Unir las cuatro tiras de cenefa por los ingletes, dejando 1 cm sin coser en el borde interior.', 'Coser la cenefa al canto del mantel, derecho de la cenefa contra revés del mantel.', 'Volver hacia el derecho, planchar, doblar 1 cm hacia dentro y pespuntear.']
      : ['Planchar los dobleces del dobladillo.', p.radio > 0 ? 'En las esquinas redondas, pasar un hilo flojo para embeber la curva.' : 'Recortar los picos y montar las esquinas en inglete.', 'Pespuntear a 2 mm del doblez interior.'])];
    return o;
  },
};
T.mantelRedondo = {
  cat: 'Mesa', name: 'Mantel redondo', desc: 'Para mesa redonda, liso o con volante',
  params: [P('D', 'Diámetro de la mesa', 110, 40, 220, { g: 'Mesa' }), P('H', 'Alto de la mesa', 75, 30, 110, { g: 'Mesa' }), P('caida', 'Caída', 30, 5, 110, { g: 'Mantel' }), P('volante', 'Volante', 0, 0, 40, { g: 'Mantel' }), P('frunce', 'Fruncido del volante', 1.6, 1, 3, { g: 'Mantel', step: .1, u: '×', if: p => p.volante >= 3 })],
  presets: [['Velador 60', { D: 60, H: 72 }], ['4 personas', { D: 110 }], ['6 personas', { D: 140 }], ['Hasta el suelo', { D: 110, H: 75, caida: 74 }]],
  build(p) {
    const v = p.volante >= 3 ? Math.min(p.volante, p.caida - 1) : 0, R = p.D / 2 + p.caida - v, y = p.H + 2, L = 'abcd';
    const o = { pieces: [{ id: 'tapa', name: 'Mantel', nodes: ellipse(R, R, i => v ? S(L[i], 'caida') : H('caida')), inst: [flat(y)] }], seams: [], obj: [{ t: 'mesaR', D: p.D, H: p.H }], h3: [{ k: 'D', at: [p.D / 2 + 4, p.H + 3, 0], dir: [1, 0, 0] }] };
    if (v) {
      const E = i => ({ lab: L[i], len: TAU * R / 4, y, at: t => { const a = TAU * (i + t) / 4; return [Math.cos(a) * R, Math.sin(a) * R]; }, nn: t => { const a = TAU * (i + t) / 4; return [Math.cos(a), Math.sin(a)]; } });
      const r = volantes([0, 1, 2, 3].map(E), v, p.frunce); o.pieces.push(...r.pcs); o.seams = r.seams;
    }
    o.steps = ['Doblar la tela en cuatro y marcar el radio desde el centro con una cinta métrica.', 'Cortar el círculo.', ...(v ? ['Unir los volantes en aro, hacer el dobladillo del bajo y fruncir.', 'Coser el volante al canto del mantel.'] : ['Pasar un hilo flojo a 5 mm del borde para embeber la curva.', 'Doblar el dobladillo estrecho, planchar y pespuntear.'])];
    return o;
  },
};
T.mantelOval = {
  cat: 'Mesa', name: 'Mantel ovalado', desc: 'Para mesas ovaladas o extensibles',
  params: [...pMesa.map(q => q.k === 'L' ? { ...q, v: 180 } : q.k === 'W' ? { ...q, v: 105 } : q), P('caida', 'Caída', 28, 5, 90, { g: 'Mantel' })],
  presets: [['6 personas', { L: 160, W: 100 }], ['8 personas', { L: 200, W: 110 }]],
  build: p => ({
    pieces: [{ id: 'tapa', name: 'Mantel', nodes: ellipse(p.L / 2 + p.caida, p.W / 2 + p.caida, H('caida')), inst: [flat(p.H + 2)] }], obj: [{ t: 'mesaO', L: p.L, W: p.W, H: p.H }], h3: mesaH3(p),
    steps: ['Colocar la tela sobre la mesa y comprobar la forma antes de cortar: no todas las mesas ovaladas son elipses.', 'Cortar el óvalo.', 'Embeber la curva con un hilo flojo y hacer un dobladillo estrecho.'],
  }),
};
T.camilla = {
  cat: 'Mesa', name: 'Falda de mesa camilla', desc: 'Tapa redonda y falda fruncida hasta el suelo',
  params: [P('D', 'Diámetro de la mesa', 80, 40, 160, { g: 'Mesa' }), P('H', 'Alto de la mesa', 72, 30, 110, { g: 'Mesa' }), P('suelo', 'Separación del suelo', 1, 0, 40, { g: 'Falda' }), P('frunce', 'Vuelo de la falda', 1.5, 1, 2.5, { g: 'Falda', step: .1, u: '×' })],
  presets: [['Camilla 80', { D: 80 }], ['Camilla 100', { D: 100 }], ['Mesita 50', { D: 50, H: 60 }]],
  build(p) {
    const R = p.D / 2 + 1.2, h = p.H - p.suelo, L = 'abcd', q = TAU * R / 4 * p.frunce, W = 4 * q;
    return {
      pieces: [{ id: 'tapa', name: 'Tapa', nodes: ellipse(R, R, i => S(L[i], 'D')), inst: [flat(p.H + 1.5)] },
        { id: 'falda', name: 'Falda', nodes: strip([0, 1, 2, 3].map(i => ({ l: q, ty: 'seam', lab: 'f' + L[i] })), [{ l: W, ty: 'hem', b: 'suelo' }], h, S('i', 'frunce'), S('d')), inst: [(x, y) => { const a = (x / W + .5) * TAU, k = 1 + .06 * (y / h + .5) + .035 * (p.frunce - 1) * Math.sin(a * 16) * (y / h + .5); return [Math.cos(a) * (R + .4) * k, p.H + 1.2 - (y + h / 2) * .99, Math.sin(a) * (R + .4) * k]; }], note: `Fruncir los ${cm(W)} cm de arriba hasta ${cm(TAU * R)} cm` }],
      seams: [...[0, 1, 2, 3].map(i => ['tapa', 0, L[i], 'falda', 0, 'f' + L[i]]), ['falda', 0, 'i', 'falda', 0, 'd']],
      obj: [{ t: 'mesaR', D: p.D, H: p.H }], h3: [{ k: 'D', at: [p.D / 2 + 4, p.H + 4, 0], dir: [1, 0, 0] }],
      steps: ['Cerrar la falda por el lateral.', 'Hacer el dobladillo del bajo.', 'Fruncir el borde superior y repartirlo en cuatro cuartos.', 'Coser la falda a la tapa haciendo coincidir los cuartos.', 'Opcional: vivo de otra tela entre la tapa y la falda.'],
    };
  },
};
function ajustada(W0, W1, d, e, el, y0, obj, h3, names) {      // tapa con esquinas cosidas
  const a = d + e, X = W0 / 2, Y = W1 / 2, A = X + a, B = Y + a, h = { ty: 'hem', b: names.b, el };
  const n = [N(-X, -B, h), N(X, -B, S('e1')), N(X, -Y, S('e2')), N(A, -Y, h), N(A, Y, S('g1')), N(X, Y, S('g2')), N(X, B, h), N(-X, B, S('m1')), N(-X, Y, S('m2')), N(-A, Y, h), N(-A, -Y, S('k1')), N(-X, -Y, S('k2'))];
  const f = (v, L) => { const k = Math.abs(v) - L; if (k <= 0) return [v, 0]; const s = Math.sign(v); return k <= d ? [s * (L + .4), k] : [s * (L + .4 - (k - d) * .9), d + .6]; };
  return {
    pieces: [{ id: 'tapa', name: names.n, nodes: n, inst: [(x, y) => { const p = f(x, X), q = f(y, Y); return [p[0], y0 + .5 - Math.max(p[1], q[1]), q[0]]; }] }],
    seams: [['e1', 'e2'], ['g1', 'g2'], ['m1', 'm2'], ['k1', 'k2']].map(([s, t]) => ['tapa', 0, s, 'tapa', 0, t]), obj, h3,
  };
}
T.fundaMesa = {
  cat: 'Mesa', name: 'Funda de mesa ajustada', desc: 'Con esquinas cosidas, para eventos',
  params: [...pMesa.map(q => q.k === 'L' ? { ...q, v: 180 } : q.k === 'W' ? { ...q, v: 75 } : q), P('baja', 'Largo del faldón', 72, 5, 109, { g: 'Funda' })],
  presets: [['Mesa plegable 180', { L: 180, W: 75, H: 74, baja: 72 }], ['Corta', { baja: 25 }]],
  build: p => { const d = Math.min(p.baja, p.H - 1); return { ...ajustada(p.L + 1, p.W + 1, d, 0, 0, p.H + 1, [{ t: 'mesa', L: p.L, W: p.W, H: p.H }], mesaH3(p), { n: 'Funda', b: 'baja' }), sim: { hold: .02 }, steps: ['Cortar el rectángulo y quitar los cuatro cuadrados de las esquinas.', 'Coser cada esquina derecho con derecho, juntando los dos lados del cuadrado.', 'Sobrehilar las costuras.', 'Hacer el dobladillo del bajo.'] }; },
};
T.camino = {
  cat: 'Mesa', name: 'Camino de mesa', desc: 'Con puntas rectas o en pico',
  params: [...pMesa, P('ancho', 'Ancho del camino', 40, 15, 80, { g: 'Camino' }), P('caida', 'Caída en los extremos', 20, -40, 80, { g: 'Camino' }), P('pico', 'Largo del pico', 15, 0, 50, { g: 'Camino' }), P('cenefa', 'Cenefa de otra tela', 0, 0, 12, { g: 'Camino' })],
  presets: [['Recto', { pico: 0 }], ['En pico', { pico: 15 }], ['Corto', { caida: -20, pico: 0 }]],
  build(p) {
    const x = p.L / 2 + p.caida, y = p.ancho / 2, k = Math.min(p.pico, x - 5);
    const n = k < 1 ? rect(2 * x, 2 * y, { l: [H('ancho'), H('caida'), H('ancho'), H('caida')] })
      : [N(-x + k, -y, H('ancho')), N(x - k, -y, H('pico')), N(x, 0, H('pico', { nb: 'caida' })), N(x - k, y, H('ancho')), N(-x + k, y, H('pico')), N(-x, 0, H('pico', { nb: 'caida' }))];
    const m = { id: 'tapa', name: 'Camino', nodes: n, inst: [flat(p.H + 1.5)] };
    return { pieces: [m, ...cenefa(m, p.cenefa)], obj: [{ t: 'mesa', L: p.L, W: p.W, H: p.H }], h3: mesaH3(p), steps: ['Cortar el camino al hilo.', 'Planchar los dobleces y recortar los picos.', 'Montar las esquinas en inglete y pespuntear.', 'Opcional: borla en cada punta.'] };
  },
};
T.individual = {
  cat: 'Mesa', name: 'Mantel individual', desc: 'También salvamanteles, posavasos y agarradores', uds: 4,
  params: [SEL('forma', 'Forma', 'redondeado', { rectangulo: 'Rectángulo', redondeado: 'Esquinas redondas', ovalo: 'Óvalo o redondo', hexagono: 'Hexágono', ondas: 'Ondas' }), P('ancho', 'Ancho', 45, 8, 70, {}), P('alto', 'Alto', 32, 8, 60, {}), P('cenefa', 'Cenefa de otra tela', 0, 0, 10, {})],
  presets: [['Individual 45 × 32', { ancho: 45, alto: 32 }], ['Redondo 38', { forma: 'ovalo', ancho: 38, alto: 38 }], ['Posavasos', { forma: 'rectangulo', ancho: 11, alto: 11 }], ['Agarrador', { forma: 'redondeado', ancho: 20, alto: 20 }]],
  build(p) {
    const n = SHAPES[p.forma][1](p.ancho, p.alto, {});
    n.forEach((q, i) => { if (n.length === 4) q.b = p.forma === 'rectangulo' ? (i % 2 ? 'ancho' : 'alto') : undefined; if (n.length === 8) { if (i % 4 === 0) q.b = 'alto'; if (i % 4 === 2) q.b = 'ancho'; } });
    if (p.forma === 'ovalo') { n[0].nb = n[2].nb = 'ancho'; n[1].nb = n[3].nb = 'alto'; }
    const m = { id: 'tapa', name: 'Individual', nodes: n, inst: [(x, y) => [x, 76, y + 12]] };
    return { pieces: [m, ...cenefa(m, p.cenefa)], obj: [{ t: 'mesa', L: 110, W: 75, H: 74 }, ...(Math.min(p.ancho, p.alto) > 27 ? [{ t: 'plato', x: 0, y: 74.8, z: 12 }, { t: 'cubierto', k: 'tenedor', x: -16, y: 74.8, z: 12 }, { t: 'cubierto', x: 16, y: 74.8, z: 12 }] : [])], near: 6, cam: [.35, 1, .95], fin: { hem: 'bies' }, steps: ['Cortar dos caras y una entretela o guata por unidad si se quiere con cuerpo.', 'Hilvanar las capas y acolchar si se desea.', 'Rematar el contorno con bies.'] };
  },
};
T.servilleta = {
  cat: 'Mesa', name: 'Servilleta', desc: 'Con esquinas en inglete', uds: 6,
  params: [P('lado', 'Ancho', 45, 15, 70, {}), P('alto', 'Alto', 45, 15, 70, {}), P('cenefa', 'Cenefa de otra tela', 0, 0, 10, {}), pObj('mesa')],
  presets: [['Cóctel 25', { lado: 25, alto: 25 }], ['Merienda 35', { lado: 35, alto: 35 }], ['Comida 45', { lado: 45, alto: 45 }], ['Gala 55', { lado: 55, alto: 55 }], ['Paño de cocina', { lado: 50, alto: 70, obj: 'barra' }]],
  build(p) {
    const g = lugar(p), en = p.obj === 'mesa' && p.alto < 75, m = { id: 'tapa', name: 'Servilleta', nodes: rect(p.lado, p.alto, { l: [H('alto'), H('lado'), H('alto'), H('lado')] }), inst: [en ? (x, z) => [x + p.lado / 2 - 6, 76, z] : colocar(g)] };
    return { pieces: [m, ...cenefa(m, p.cenefa)], obj: [...g.obj, ...(en ? [{ t: 'plato', x: -22, y: 74, z: 4 }, { t: 'cubierto', k: 'tenedor', x: p.lado / 2 - 9, y: 74.8, z: 4 }, { t: 'cubierto', x: p.lado / 2 - 4, y: 74.8, z: 4 }] : [])], near: en ? 14 : 0, cam: en ? [.35, 1, .95] : undefined, sim: { colg: g.colg }, steps: ['Cortar los cuadrados siguiendo el hilo de la tela.', 'Planchar dos dobleces iguales en cada lado.', 'Desdoblar, plegar la esquina en diagonal y recortar el pico.', 'Volver a doblar: la esquina cierra en inglete. Pespuntear.'] };
  },
};
function colocar(g) {
  if (!g.colg) return flat(g.y);
  return (x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x), k = .34 + .1 * Math.cos(4 * a), s = Math.min(1, r / 4); return [Math.cos(a) * r * k * s, g.y - r * Math.sqrt(1 - k * k * s * s * .9), Math.sin(a) * r * k * s]; };
}
T.cubreBol = {
  cat: 'Cocina', name: 'Cubrebol con goma', desc: 'Tapa de tela para cuencos y fuentes', uds: 3,
  params: [P('D', 'Diámetro del cuenco', 24, 8, 50, {}), P('vuelo', 'Tela que baja', 5, 2, 12, {}), P('goma', 'Goma respecto al contorno', 70, 45, 95, { u: '%' })],
  presets: [['Pequeño 14', { D: 14, vuelo: 4 }], ['Mediano 20', { D: 20 }], ['Grande 28', { D: 28, vuelo: 6 }]],
  build(p) {
    const R = p.D / 2 + p.vuelo, r0 = p.D / 2 + .6;
    return {
      pieces: [{ id: 'tapa', name: 'Cubrebol', nodes: ellipse(R, R, { ty: 'hem', b: 'vuelo', el: p.goma / 100 * p.D / (2 * R) }), inst: [(x, y) => { const r = Math.hypot(x, y) || 1, k = r > r0 ? r0 / r : 1; return [x * k, 90.6 - Math.max(0, r - r0), y * k]; }] }],
      obj: [{ t: 'mesa', L: 80, W: 60, H: 74 }, { t: 'bol', D: p.D, y: 74, H: 16 }], h3: [{ k: 'D', at: [p.D / 2 + 3, 92, 0], dir: [1, 0, 0] }],
      notions: [`Goma de 6 mm: ${cm(Math.PI * p.D * p.goma / 100 + 2)} cm por unidad (incluye 2 cm de solape)`],
      steps: ['Cortar el círculo.', 'Hacer una jareta en el borde dejando una abertura de 3 cm.', 'Pasar la goma con un imperdible, coser los extremos y cerrar.'],
    };
  },
};
T.delantal = {
  cat: 'Cocina', name: 'Delantal', desc: 'Con peto y tiras',
  params: [P('ancho', 'Ancho de falda', 76, 40, 110, {}), P('largo', 'Largo de falda', 52, 20, 85, {}), P('petoA', 'Ancho del peto', 26, 14, 40, {}), P('petoH', 'Alto del peto', 30, 15, 42, {}), P('redondo', 'Bajo redondeado', 8, 0, 30, {}), P('tira', 'Largo de cada tira', 85, 40, 130, {})],
  presets: [['Adulto', {}], ['Corto', { largo: 38 }], ['Largo', { largo: 68 }], ['Infantil', { ancho: 54, largo: 34, petoA: 20, petoH: 22, tira: 60 }]],
  build(p) {
    const a = p.petoA / 2, w = p.ancho / 2, T0 = -(p.petoH + p.largo) / 2, y1 = T0 + p.petoH, y2 = -T0, r = Math.min(p.redondo, w - 5, p.largo - 5), K = .55, R = (w0) => { };
    const n = [N(-a, T0, H('petoH', { pin: 1 })), N(a, T0, H('petoA', { pin: 1 })), N(w, y1, H('ancho', { pin: 1 }))];
    n[1].c = toNorm(n[1], n[2], a + 1, T0 + p.petoH * .62, a + (w - a) * .45, y1 - .5);
    if (r > 1) { n.push(N(w, y2 - r, H()), N(w - r, y2, H('largo')), N(-w + r, y2, H()), N(-w, y2 - r, H('ancho'))); n[3].c = toNorm(n[3], n[4], w, y2 - r + r * K, w - r + r * K, y2); n[5].c = toNorm(n[5], n[6], -w + r - r * K, y2, -w, y2 - r + r * K); }
    else n.push(N(w, y2, H('largo')), N(-w, y2, H('ancho')));
    const l = N(-w, y1, H('petoA', { pin: 1 })); l.c = toNorm(l, n[0], -a - (w - a) * .45, y1 - .5, -a - 1, T0 + p.petoH * .62); n.push(l);
    const pl = (x, y) => { const f = clamp((y - T0) / p.petoH, 0, 1.3), rx = 18 + 2.5 * f, rz = 13.5 + 1.5 * f, m = (rx + rz) / 2, t = clamp(x / m, -2.7, 2.7); return [rx * Math.sin(t), 134 - (y - T0), rz * Math.cos(t)]; };
    const st = (id, name, l, q) => ({ id, name, sim: false, fab: 'B', qty: q, nodes: rect(l, 6, { l: [0, 1, 2, 3].map(() => ({ ty: 'seam' })) }), note: 'Se dobla a lo largo: queda de 3 cm' });
    return {
      pieces: [{ id: 'tapa', name: 'Delantal', nodes: n, inst: [pl] }, st('tiras', 'Tira de cintura', p.tira, 2), st('cuello', 'Tira de cuello', 60, 1)],
      obj: [{ t: 'busto' }], cam: [.3, .1, 1], bands: [{ a: ['tapa', 0, -a + 1, T0 + 1], b: ['tapa', 0, a - 1, T0 + 1], w: 3, via: [[-9.5, 146, 3], [-6.5, 150, -6], [6.5, 150, -6], [9.5, 146, 3]] }, { a: ['tapa', 0, -w + .5, y1 + 1], b: ['tapa', 0, w - .5, y1 + 1], w: 3, via: [[-8, 103, -15.5], [8, 103, -15.5]] }],
      steps: ['Hacer el dobladillo de las sisas del peto y después el del resto del contorno.', 'Coser las tiras dobladas a lo largo, volverlas y planchar.', 'Fijar la tira de cuello al peto y las de cintura a los laterales con un cuadro y un aspa.', 'Añadir un bolsillo desde Tela y adornos si se quiere.'],
    };
  },
};
const GORRA = (p, forma) => SHAPES[forma][1](p.ancho, p.alto, { ty: 'seam', lab: 's' });
function relleno(nodes, p, name, extra = {}) {      // dos caras iguales cosidas por el contorno
  const b = bbox(toPoly(nodes, 1).pts), m = Math.min(b.w, b.h), y = 6 + m * .12;
  const g = s => (x, z) => { const ex = 1 - Math.min(1, Math.hypot(x / (b.w / 2), z / (b.h / 2)) ** 2); return [s < 0 ? x : x, y + s * (.2 + ex * m * .06), z]; };
  return { pieces: [{ id: 'cara', name, nodes, inst: [g(1), g(-1)], qty: 2, note: 'Una de las dos, en espejo' }], seams: [['cara', 0, 's', 'cara', 1, 's']], obj: [], sim: { pres: p.relleno * 55, grav: .25 }, cam: [.25, 1.15, .85], ...extra };
}
T.manopla = {
  cat: 'Cocina', name: 'Manopla de horno', desc: 'Dos caras acolchadas',
  params: [P('ancho', 'Ancho', 20, 12, 30, {}), P('alto', 'Alto', 30, 18, 45, {}), P('relleno', 'Volumen', 14, 0, 60, { u: '%' })],
  presets: [['Adulto', {}], ['Infantil', { ancho: 15, alto: 22 }]],
  build: p => { const n = GORRA(p, 'manopla'); n[11] = { ...n[11], ty: 'hem', lab: undefined, b: 'alto' }; return relleno(n, p, 'Manopla', { fin: { hem: 'bies' }, steps: ['Cortar dos caras de tela, dos de forro y dos de guata o insul-bright.', 'Acolchar cada cara con su guata y su forro.', 'Coser el contorno derecho con derecho y piquetear la curva del pulgar.', 'Volver y rematar la boca con bies.'] }); },
};
// ---------- cojines y asientos ----------
T.cojin = {
  cat: 'Salón', name: 'Cojín cuadrado', desc: 'Cierre de sobre o con cremallera', uds: 2,
  params: [P('ancho', 'Ancho', 45, 20, 90, {}), P('alto', 'Alto', 45, 20, 90, {}), SEL('cierre', 'Cierre', 'sobre', { sobre: 'De sobre (solapado)', cremallera: 'Cremallera' }), P('solape', 'Solape', 12, 6, 25, { if: p => p.cierre === 'sobre' }), P('relleno', 'Relleno', 45, 5, 100, { u: '%' })],
  presets: [['40 × 40', { ancho: 40, alto: 40 }], ['45 × 45', { ancho: 45, alto: 45 }], ['50 × 30 riñonera', { ancho: 50, alto: 30 }], ['60 × 60', { ancho: 60, alto: 60 }]],
  build(p) {
    const w = p.ancho / 2, h = p.alto / 2;
    if (p.cierre !== 'sobre') {
      const n = rect(p.ancho, p.alto, { l: [S('s', 'alto'), S('s', 'ancho'), S('s', 'alto'), S('s', 'ancho')] });
      return relleno(n, p, 'Cara', { notions: [`Cremallera de ${cm(Math.max(15, p.ancho - 6))} cm`], steps: ['Coser la cremallera entre las dos caras en el lado de abajo.', 'Abrir la cremallera y coser los otros tres lados derecho con derecho.', 'Recortar las esquinas, volver y planchar.'] });
    }
    const s = Math.min(p.solape, p.ancho - 6), g = s / 2, y = 6 + Math.min(p.ancho, p.alto) * .12, m = Math.min(p.ancho, p.alto), ex = (x, z) => .2 + (1 - Math.min(1, Math.hypot(x / w, z / h) ** 2)) * m * .06;
    const fr = [N(-w, -h, S('t1', 'alto')), N(-g, -h, S('t2', 'alto')), N(g, -h, S('t3', 'alto')), N(w, -h, S('r', 'ancho')), N(w, h, S('b3', 'alto')), N(g, h, S('b2', 'alto')), N(-g, h, S('b1', 'alto')), N(-w, h, S('l', 'ancho'))];
    const W = w + g, bk = (id, name, sg) => { const c = sg * (w - W / 2);      // trasera izquierda (sg=-1) y derecha
      const q = sg < 0 ? [N(-W / 2, -h, S('t1')), N(W / 2 - s, -h, S('t2')), N(W / 2, -h, H('solape', { hw: 2 })), N(W / 2, h, S('b2')), N(W / 2 - s, h, S('b1')), N(-W / 2, h, S('l'))]
        : [N(-W / 2, -h, S('t2')), N(-W / 2 + s, -h, S('t3')), N(W / 2, -h, S('r')), N(W / 2, h, S('b3')), N(-W / 2 + s, h, S('b2')), N(-W / 2, h, H('solape', { hw: 2 }))];
      return { id, name, fab: 'A', layer: sg < 0 ? 1 : 0, nodes: q, inst: [(x, z) => [x + c, y - ex(x + c, z) - (sg < 0 ? .4 : 0), z]] }; };
    return {
      pieces: [{ id: 'cara', name: 'Delantera', nodes: fr, inst: [(x, z) => [x, y + ex(x, z), z]] }, bk('tr1', 'Trasera izquierda', -1), bk('tr2', 'Trasera derecha', 1)],
      seams: [...['t1', 't2', 'l', 'b1', 'b2'].map(k => ['cara', 0, k, 'tr1', 0, k]), ...['t2', 't3', 'r', 'b2', 'b3'].map(k => ['cara', 0, k, 'tr2', 0, k])],
      obj: [], sim: { pres: p.relleno * 55, grav: .25 },
      steps: ['Hacer el dobladillo del borde de apertura en las dos traseras.', `Colocar la delantera del derecho y encima las traseras, solapadas ${cm(s)} cm.`, 'Coser todo el contorno y reforzar los extremos del solape.', 'Recortar las esquinas, sobrehilar y volver.'],
    };
  },
};
T.cojinRedondo = {
  cat: 'Salón', name: 'Cojín redondo o puf', desc: 'Dos círculos y banda lateral',
  params: [P('D', 'Diámetro', 42, 20, 110, {}), P('G', 'Grosor', 9, 3, 60, {}), P('relleno', 'Relleno', 30, 0, 100, { u: '%' })],
  presets: [['Silla 38', { D: 38, G: 5 }], ['Suelo 60', { D: 60, G: 15 }], ['Mascota 80', { D: 80, G: 12 }], ['Puf', { D: 50, G: 38 }]],
  build: p => cilindro(p.D / 2, p.G, p, { a: 'D', b: 'G' }, (x, y, z) => [x, y + p.G / 2 + 1, z], ['Tapa', 'Banda lateral'], { hold: .03 }),
};
function cilindro(R, G, p, k, at, nm, sim, x = {}) {
  const L = 'abcd', C = TAU * R, seg = q => [0, 1, 2, 3].map(i => ({ l: C / 4, ty: 'seam', lab: q + L[i], b: k.b }));
  return {
    pieces: [{ id: 'tapa', name: nm[0], nodes: ellipse(R, R, i => S(L[i], k.a)), qty: 2, inst: [(a, b) => at(a, G / 2, b), (a, b) => at(a, -G / 2, b)] },
      { id: 'banda', name: nm[1], fab: x.fabB || 'A', nodes: strip(seg('s'), seg('i'), G, S('u'), S('v')), inst: [(a, b) => { const t = (a / C + .5) * TAU; return at(Math.cos(t) * R, -b, Math.sin(t) * R); }] }],
    seams: [...[0, 1, 2, 3].flatMap(i => [['tapa', 0, L[i], 'banda', 0, 's' + L[i]], ['tapa', 1, L[i], 'banda', 0, 'i' + L[i]]]), ['banda', 0, 'u', 'banda', 0, 'v']],
    obj: [], sim: { pres: p.relleno * 55, grav: .25, ...sim }, notions: [`Cremallera de ${cm(Math.max(15, Math.min(C * .4, x.zip || 999)))} cm`],
    h3: x.h3 || [{ k: k.b, at: at(0, G / 2 + 4, 0), dir: x.dir || [0, 1, 0] }, { k: k.a, at: at(R + 4, 0, 0), dir: [1, 0, 0] }],
    steps: ['Coser la cremallera en la banda y cerrarla en aro.', 'Marcar los cuartos en la banda y en los círculos.', 'Hacer piquetes en el margen de la banda y coser el primer círculo.', 'Abrir la cremallera, coser el segundo círculo y volver.'],
  };
}
T.rulo = {
  cat: 'Salón', name: 'Rulo', desc: 'Cojín cilíndrico para sofá o cama',
  params: [P('L', 'Largo', 60, 20, 180, {}), P('D', 'Diámetro', 18, 8, 40, {}), P('relleno', 'Relleno', 25, 0, 100, { u: '%' })],
  presets: [['Sofá', { L: 50, D: 16 }], ['Cama 135', { L: 135, D: 20 }], ['Yoga', { L: 65, D: 22 }]],
  build: p => cilindro(p.D / 2, p.L, p, { a: 'D', b: 'L' }, (x, y, z) => [y, x + p.D / 2 + 1, z], ['Tapa lateral', 'Cuerpo'], { hold: .02 }, { zip: p.L - 8, h3: [{ k: 'L', at: [p.L / 2 + 5, p.D / 2, 0], dir: [1, 0, 0] }, { k: 'D', at: [0, p.D + 5, 0], dir: [0, 1, 0] }] }),
};
function caja(W, D, A, p, k, o = {}) {              // o.tapa, o.base, y0
  const y0 = o.y0 ?? 1, id = 'banda', per = 2 * (W + D);
  const seg = q => [['c', W, k.A], ['b', D, k.A], ['a', W, k.A], ['d', D, k.A]].map(([s, l, b]) => ({ l, b, ...(o[q === 's' ? 'tapa' : 'base'] ? { ty: 'seam', lab: q + s } : { ty: 'hem', ...(o.hem || {}) }) }));
  const pr = u => { u += per / 2; if (u <= W) return [-W / 2 + u, D / 2]; u -= W; if (u <= D) return [W / 2, D / 2 - u]; u -= D; if (u <= W) return [W / 2 - u, -D / 2]; u -= W; return [-W / 2, -D / 2 + u]; };
  const panel = rect(W, D, { l: [S('a', k.D), S('b', k.W), S('c', k.D), S('d', k.W)] }), pcs = [], sm = [[id, 0, 'u', id, 0, 'v']], ins = [];
  if (o.tapa) { ins.push(flat(y0 + A)); 'abcd'.split('').forEach(q => sm.push(['tapa', ins.length - 1, q, id, 0, 's' + q])); }
  if (o.base) { const i = ins.push((x, z) => [x, y0, z]) - 1; 'abcd'.split('').forEach(q => sm.push(['tapa', i, q, id, 0, 'i' + q])); }
  pcs.push({ id: 'tapa', name: o.n?.[0] || 'Tapa y base', nodes: panel, qty: ins.length, inst: ins }, { id, name: o.n?.[1] || 'Banda lateral', fab: o.fabB || 'A', nodes: strip(seg('s'), seg('i'), A, S('u'), S('v')), inst: [(u, v) => { const q = pr(u); return [q[0], y0 + A / 2 - v, q[1]]; }] });
  return { pieces: pcs, seams: sm, obj: [], h3: [{ k: k.W, at: [W / 2 + 5, y0 + A / 2, 0], dir: [1, 0, 0] }, { k: k.D, at: [0, y0 + A / 2, D / 2 + 5], dir: [0, 0, 1] }, { k: k.A, at: [0, y0 + A + 5, 0], dir: [0, 1, 0] }] };
}
T.asiento = {
  cat: 'Salón', name: 'Colchoneta o asiento', desc: 'Con grosor, para bancos, palés y pufs cuadrados',
  params: [P('W', 'Ancho', 50, 20, 200, {}), P('D', 'Fondo', 50, 20, 120, {}), P('A', 'Grosor', 8, 3, 60, {}), P('relleno', 'Relleno', 18, 0, 100, { u: '%' })],
  presets: [['Silla 40', { W: 40, D: 40, A: 5 }], ['Banco 120', { W: 120, D: 40, A: 8 }], ['Palé 120 × 80', { W: 120, D: 80, A: 12 }], ['Puf 45', { W: 45, D: 45, A: 42 }]],
  build: p => ({ ...caja(p.W, p.D, p.A, p, { W: 'W', D: 'D', A: 'A' }, { tapa: 1, base: 1 }), sim: { pres: p.relleno * 55, grav: .2, hold: .06 }, notions: [`Cremallera de ${cm(p.W)} cm para la parte de atrás de la banda`, `Vivo opcional: ${cm(4 * (p.W + p.D) + 10)} cm`], steps: ['Partir la banda trasera por la mitad a lo largo, añadir margen y coser la cremallera.', 'Cerrar la banda en aro.', 'Coser la tapa haciendo un piquete en la banda en cada esquina.', 'Abrir la cremallera, coser la base y volver.'] }),
};
T.cojinForma = {
  cat: 'Salón', name: 'Cojín con forma', desc: 'Corazón, estrella, nube, luna, pez… o la tuya',
  params: [SEL('forma', 'Forma', 'corazon', Object.fromEntries(['corazon', 'estrella', 'nube', 'luna', 'hoja', 'gota', 'pez', 'casa', 'conejo', 'oso', 'gato', 'ballena', 'mariposa', 'flor', 'seta', 'arbol', 'hexagono', 'triangulo', 'ovalo'].map(k => [k, SHAPES[k][0]]))), P('ancho', 'Ancho', 42, 12, 100, {}), P('alto', 'Alto', 38, 12, 100, {}), P('relleno', 'Relleno', 40, 5, 100, { u: '%' })],
  presets: [['Corazón', { forma: 'corazon', ancho: 42, alto: 38 }], ['Estrella', { forma: 'estrella', ancho: 48, alto: 46 }], ['Nube', { forma: 'nube', ancho: 55, alto: 36 }], ['Luna', { forma: 'luna', ancho: 34, alto: 50 }], ['Osito', { forma: 'oso', ancho: 42, alto: 38 }], ['Gato', { forma: 'gato', ancho: 42, alto: 40 }], ['Ballena', { forma: 'ballena', ancho: 55, alto: 40 }], ['Flor', { forma: 'flor', ancho: 45, alto: 44 }], ['Mariposa', { forma: 'mariposa', ancho: 50, alto: 42 }]],
  build: p => relleno(GORRA(p, p.forma), p, 'Cara', { h3: [{ k: 'ancho', at: [p.ancho / 2 + 5, 8, 0], dir: [1, 0, 0] }, { k: 'alto', at: [0, 8, p.alto / 2 + 5], dir: [0, 0, 1] }], steps: ['Coser las dos caras derecho con derecho dejando 10 cm abiertos en un tramo recto.', 'Piquetear las curvas hacia dentro y recortar los picos.', 'Volver, rellenar y cerrar con puntada invisible.'] }),
};
T.cortina = {
  cat: 'Salón', name: 'Cortina', desc: 'Fruncida, en ondas o recta', uds: 2,
  params: [P('ancho', 'Ancho que cubre cada hoja', 75, 20, 250, {}), P('alto', 'Alto terminado', 220, 40, 320, {}), P('frunce', 'Cantidad de tela', 2, 1, 3, { step: .1, u: '×' }), P('bajo', 'Dobladillo del bajo', 10, 2, 20, {}), P('cabeza', 'Remate de arriba', 8, 2, 15, {})],
  presets: [['Ventana', { alto: 140, ancho: 70 }], ['Puerta de balcón', { alto: 230, ancho: 90 }], ['Visillo', { frunce: 2.5 }], ['Panel recto', { frunce: 1, ancho: 60 }]],
  build(p) {
    const W = p.ancho * p.frunce, Y = p.alto + 6, per = p.ancho / Math.max(3, Math.round(p.ancho / 11));
    const len = A => { let s = 0, q = 0; for (let i = 1; i <= 60; i++) { const v = A * Math.sin(TAU * i / 60); s += Math.hypot(per / 60, v - q); q = v; } return s; };
    let a = 0, b = 60; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; len(m) < per * p.frunce ? a = m : b = m; }
    const tab = [[0, 0]]; { let s = 0, q = 0; for (let i = 1; i <= 60; i++) { const v = a * Math.sin(TAU * i / 60); s += Math.hypot(per / 60, v - q); q = v; tab.push([s, per * i / 60]); } }
    const LP = tab[60][0], X = u => { const k = Math.floor(u / LP), r = u - k * LP; let i = 1; while (i < 60 && tab[i][0] < r) i++; const t = (r - tab[i - 1][0]) / (tab[i][0] - tab[i - 1][0]); return k * per + tab[i - 1][1] + (tab[i][1] - tab[i - 1][1]) * t; };
    return {
      pieces: [{ id: 'tapa', name: 'Cortina', nodes: rect(W, p.alto, { l: [H('alto', { hw: p.cabeza / 2, pinE: 1 }), H('frunce', { hw: 2.5 }), H('alto', { hw: p.bajo }), H('frunce', { hw: 2.5 })] }), inst: [(x, y) => { const q = X((x / W + .5) * LP * Math.round(p.ancho / per)); return [q - p.ancho / 2, Y - 3 - (y + p.alto / 2), a * Math.sin(TAU * q / per)]; }] }],
      cam: [.4, .12, 1], obj: [{ t: 'barra', L: p.ancho + 24, y: Y, R: 1.4 }], h3: [{ k: 'ancho', at: [p.ancho / 2 + 5, Y + 6, 0], dir: [1, 0, 0] }],
      notions: [`Cinta fruncidora: ${cm(W + 6)} cm por hoja`, `Hilo a juego y ganchos: unos ${Math.round(p.ancho / 8)} por hoja`],
      steps: ['Lavar o planchar con vapor la tela antes de cortar: puede encoger.', 'Hacer los dobladillos laterales.', 'Doblar la cabecilla y coser la cinta fruncidora.', 'Colgar la cortina un día, marcar el bajo y coserlo con las esquinas en inglete.'],
    };
  },
};
// ---------- dormitorio ----------
const pCama = [P('W', 'Ancho del colchón', 150, 60, 200, { g: 'Colchón' }), P('L', 'Largo del colchón', 190, 100, 220, { g: 'Colchón' }), P('G', 'Grosor', 25, 8, 45, { g: 'Colchón' })];
const camas = [['Cuna 60 × 120', { W: 60, L: 120, G: 12 }], ['90 × 190', { W: 90, L: 190 }], ['135 × 190', { W: 135, L: 190 }], ['150 × 190', { W: 150, L: 190 }], ['160 × 200', { W: 160, L: 200 }], ['180 × 200', { W: 180, L: 200 }]];
const cama = p => [{ t: 'cama', W: p.W, L: p.L, G: p.G, y: 28 }], camaH3 = p => [{ k: 'W', at: [p.W / 2 + 5, 30 + p.G, 0], dir: [1, 0, 0] }, { k: 'L', at: [0, 30 + p.G, p.L / 2 + 5], dir: [0, 0, 1] }];
T.bajera = {
  cat: 'Dormitorio', name: 'Sábana bajera ajustable', desc: 'Con esquinas y goma',
  params: [...pCama, P('vuelta', 'Tela por debajo', 12, 3, 25, { g: 'Sábana' }), P('goma', 'Tensión de la goma', 75, 50, 100, { g: 'Sábana', u: '%' })],
  presets: camas,
  build: p => ({ ...ajustada(p.W, p.L, p.G + 1, p.vuelta, p.goma / 100, 28 + p.G + .8, cama(p), camaH3(p), { n: 'Bajera', b: 'vuelta' }), notions: [`Goma de 8 mm: ${cm(2 * (p.W + p.L) * p.goma / 100 + 2)} cm para todo el contorno`], steps: ['Cortar el rectángulo y quitar un cuadrado en cada esquina.', 'Coser las esquinas con costura francesa o remallada.', 'Hacer una jareta de 1,5 cm en todo el borde.', 'Pasar la goma, repartirla y cerrar.'] }),
};
T.colcha = {
  cat: 'Dormitorio', name: 'Colcha, encimera o plaid', desc: 'Pieza plana sobre la cama',
  params: [...pCama, P('caida', 'Caída lateral', 35, 0, 60, { g: 'Colcha' }), P('pies', 'Caída a los pies', 35, 0, 60, { g: 'Colcha' }), P('radio', 'Esquinas redondeadas', 0, 0, 50, { g: 'Colcha' }), P('cenefa', 'Cenefa de otra tela', 0, 0, 30, { g: 'Colcha' })],
  presets: camas,
  build(p) {
    const X = p.W + 2 * p.caida, Y = p.L + p.pies, y = 28 + p.G + 2, r = Math.min(p.radio, X / 2 - 1, Y / 2 - 1), n = rect(X, Y, { l: [H('L'), H('caida'), H('pies'), H('caida')] });
    let q = n; if (r > 1) { const k = .5523; q = [n[0], n[1], N(X / 2, Y / 2 - r, { b: 'radio' }), N(X / 2 - r, Y / 2, H('pies')), N(-X / 2 + r, Y / 2, { b: 'radio' }), N(-X / 2, Y / 2 - r, H('caida'))]; q[2].c = toNorm(q[2], q[3], X / 2, Y / 2 - r + r * k, X / 2 - r + r * k, Y / 2); q[4].c = toNorm(q[4], q[5], -X / 2 + r - r * k, Y / 2, -X / 2, Y / 2 - r + r * k); }
    const m = { id: 'tapa', name: 'Colcha', nodes: q, inst: [(x, z) => [x, y, z + p.pies / 2]] };
    return { pieces: [m, ...(r > 1 ? (m.cen = p.cenefa, []) : cenefa(m, p.cenefa))], obj: cama(p), h3: camaH3(p), steps: ['Si la tela no da el ancho, unir paños dejando uno entero en el centro.', 'Planchar las costuras abiertas o cargadas.', 'Hacer el dobladillo con esquinas en inglete, más ancho en el embozo.'] };
  },
};
T.almohada = {
  cat: 'Dormitorio', name: 'Funda de almohada', desc: 'De una sola pieza, con solapa interior', uds: 2,
  params: [P('L', 'Largo de la almohada', 70, 30, 160, {}), P('W', 'Ancho', 40, 25, 70, {}), P('solapa', 'Solapa interior', 20, 8, 35, {}), P('relleno', 'Relleno', 9, 2, 60, { u: '%' })],
  presets: [['Cama de 90', { L: 90, W: 40 }], ['Cama de 135', { L: 135, W: 40 }], ['50 × 70', { L: 70, W: 50 }]],
  build(p) {
    const s = Math.min(p.solapa, p.L - 5), T0 = 2 * p.L + s, x0 = -T0 / 2, h = p.W / 2, L = p.L, y = 8, m = p.W, e = (X, z) => .3 + Math.max(0, 1 - (Math.abs(X) / (L / 2)) ** 2) * Math.max(0, 1 - (z / h) ** 2) * m * .07;
    const top = [[x0, 'f1'], [x0 + s, 'f2'], [x0 + L, 'g2'], [x0 + 2 * L - s, 'g1'], [x0 + 2 * L, 'k']];
    const n = [...top.map(([x, l]) => N(x, -h, S(l + 't', 'W'))), N(-x0, -h, H('solapa', { hw: 2 })), ...[...top].reverse().map(([x, l], i, a) => N(i ? a[i - 1][0] : -x0, h, S(l + 'b', 'W'))), N(x0, h, H('L', { hw: 2 }))];
    return {
      pieces: [{ id: 'tapa', name: 'Funda', nodes: n, pmask: x => x < x0 + 2 * L, inst: [(x, z) => { const u = x - x0; if (u <= L) return [-L / 2 + u, y + e(u - L / 2, z), z]; if (u <= 2 * L) return [L / 2 - (u - L), y - e(L / 2 - (u - L), z), z]; const X = -L / 2 + (u - 2 * L); return [X, y + e(X, z) - .8, z]; }], folds: [[x0 + L, 'doblez'], [x0 + 2 * L, 'doblez']] }],
      seams: ['t', 'b'].flatMap(q => [['tapa', 0, 'f1' + q, 'tapa', 0, 'g1' + q], ['tapa', 0, 'f2' + q, 'tapa', 0, 'g2' + q], ['tapa', 0, 'f1' + q, 'tapa', 0, 'k' + q]]), obj: [], sim: { pres: p.relleno * 55, grav: .25 },
      steps: ['Hacer el dobladillo en los dos extremos cortos.', 'Doblar por la mitad, derecho con derecho, y llevar la solapa sobre la abertura.', 'Coser los dos laterales largos atrapando la solapa.', 'Sobrehilar y volver: la solapa queda dentro.'],
    };
  },
};
T.nordica = {
  cat: 'Dormitorio', name: 'Funda nórdica', desc: 'Dos caras con abertura a los pies',
  params: [P('ancho', 'Ancho', 220, 80, 280, {}), P('alto', 'Largo', 220, 100, 260, {}), P('relleno', 'Relleno', 6, 1, 40, { u: '%' })],
  presets: [['Cuna', { ancho: 100, alto: 120 }], ['Cama 90', { ancho: 150, alto: 220 }], ['Cama 135', { ancho: 220, alto: 220 }], ['Cama 150', { ancho: 240, alto: 220 }]],
  build: p => relleno(rect(p.ancho, p.alto, { l: [S('s', 'alto'), S('s', 'ancho'), { ...S('s', 'alto') }, S('s', 'ancho')] }), p, 'Cara', { notions: ['7 botones o broches para la abertura', 'Cinta de 20 cm en cada esquina interior para sujetar el relleno'], steps: ['Hacer un dobladillo de 3 cm en el borde de los pies de cada cara.', 'Coser las dos caras por los otros tres lados.', 'Cerrar 35 cm a cada lado de la abertura y poner los botones.', 'Coser cintas por dentro en las esquinas.'] }),
};
// ---------- bolsas y guardar ----------
function bolsa(p, o = {}) {
  const D = p.D >= 2 ? p.D : 0, w = p.W / 2 + D / 2, k = D / 2, HH = p.A + k + (o.doble ? k : 0), y0 = -HH / 2, m = p.A, A0 = o.doble ? k : 0;
  const top = o.boca || H('A'), side = l => S(l, 'W');
  let n;
  if (!D) n = [N(-w, y0, top), N(w, y0, side('r')), N(w, -y0, S('b', 'A')), N(-w, -y0, side('l'))];
  else {
    const T1 = o.doble ? [N(-w + k, y0, top), N(w - k, y0, S('q1')), N(w - k, y0 + k, S('q2'))] : [N(-w, y0, top)];
    n = [...T1, N(w, y0 + A0, side('r')), N(w, y0 + A0 + m, S('c1', 'D')), N(w - k, y0 + A0 + m, S('c2', 'W')), N(w - k, y0 + A0 + m + k, S('b', 'A')), N(-w + k, y0 + A0 + m + k, S('d1', 'W')), N(-w + k, y0 + A0 + m, S('d2', 'D')), N(-w, y0 + A0 + m, side('l'))];
    if (o.doble) n.push(N(-w, y0 + A0, S('j1')), N(-w + k, y0 + A0, S('j2')));
  }
  const g = s => (x, y) => { let v = y - y0 - A0, X = x, Z = D / 2 + .3, Y; const ax = Math.abs(x); if (ax > p.W / 2) { X = Math.sign(x) * (p.W / 2 + .1); Z -= ax - p.W / 2; } if (v < 0) { Y = m; Z = Math.min(Z, D / 2 + v); } else if (v > m) { Y = 0; Z = Math.min(Z, D / 2 - (v - m)); } else Y = m - v; if (!D) Z = .3 + Math.sin(Math.PI * clamp(v / m, 0, 1)) * Math.cos(x / w * Math.PI / 2) * 3; return o.flip ? [s * X, (o.y || 1) + m - Y, s * Z] : [s * X, (o.y || 1) + Y, s * Z]; };
  const sm = [['cara', 0, 'r', 'cara', 1, 'l'], ['cara', 0, 'l', 'cara', 1, 'r'], ['cara', 0, 'b', 'cara', 1, 'b']];
  if (D) for (const i of [0, 1]) sm.push(['cara', i, 'c1', 'cara', i, 'c2'], ['cara', i, 'd1', 'cara', i, 'd2'], ...(o.doble ? [['cara', i, 'q1', 'cara', i, 'q2'], ['cara', i, 'j1', 'cara', i, 'j2']] : []));
  if (o.doble) sm.push(['cara', 0, 't', 'cara', 1, 't']);
  const Y = o.y || 1;
  return { pieces: [{ id: 'cara', name: o.n || 'Cara', nodes: n, qty: 2, inst: [g(1), g(-1)] }], seams: sm, obj: [], y0, h3: [{ k: 'W', at: [p.W / 2 + 5, Y + p.A / 2, 0], dir: [1, 0, 0] }, { k: 'A', at: [0, Y + p.A + 5, 0], dir: [0, 1, 0] }, { k: 'D', at: [0, Y + p.A * .4, D / 2 + 5], dir: [0, 0, 1] }] };
}
const pBolsa = (W, A, D) => [P('W', 'Ancho', W, 8, 80, {}), P('A', 'Alto', A, 8, 90, {}), P('D', 'Fondo', D, 0, 40, {})];
T.tote = {
  cat: 'Bolsas', name: 'Bolsa de tela', desc: 'Con asas y fondo con esquinas',
  params: [...pBolsa(36, 38, 10), P('asa', 'Largo del asa', 62, 20, 120, {}), P('asaW', 'Ancho del asa', 3, 1.5, 8, { step: .5 }), P('relleno', 'Llena', 10, 0, 60, { u: '%' })],
  presets: [['Clásica', { W: 38, A: 42, D: 0 }], ['Compra', { W: 38, A: 38, D: 14 }], ['Playa', { W: 50, A: 40, D: 18 }], ['Merienda', { W: 20, A: 24, D: 10, asa: 32 }]],
  build(p) {
    const b = bolsa(p, { boca: H('A', { hw: 2.5 }) }), x = p.W * .24, y = b.y0 + 1.5, up = p.asa / 2 - 4;
    const band = (i, s) => ({ a: ['cara', i, -x, y], b: ['cara', i, x, y], w: p.asaW, n: [0, 0, s], via: [[-s * x * .96, p.A + up * .72, s * (p.D / 2 + .5)], [-s * x * .45, p.A + up, s * (p.D / 2 + .5)], [s * x * .45, p.A + up, s * (p.D / 2 + .5)], [s * x * .96, p.A + up * .72, s * (p.D / 2 + .5)]] });
    b.pieces.push({ id: 'asa', name: 'Asa', fab: 'B', sim: false, qty: 2, nodes: rect(p.asa, p.asaW * 2, { l: [{ ty: 'seam', b: 'asaW' }, { ty: 'seam', b: 'asa' }, { ty: 'seam' }, { ty: 'seam' }] }), note: `Se dobla a lo largo: queda de ${cm(p.asaW)} cm` });
    return { ...b, sim: { pres: p.relleno * 40, grav: .6, hold: .012 }, bands: [band(0, 1), band(1, -1)], steps: ['Coser las asas dobladas a lo largo y pespuntear los dos cantos.', 'Unir las dos caras por los laterales y la base.', p.D >= 2 ? 'Juntar la costura lateral con la de la base en cada esquina recortada y coser en recto: así aparece el fondo.' : 'Recortar las esquinas de abajo.', 'Doblar la boca, colocar las asas y pespuntear con un cuadro y un aspa.'] };
  },
};
T.saquito = {
  cat: 'Bolsas', name: 'Saquito con cordón', desc: 'Para pan, zapatos, regalos o juguetes',
  params: [...pBolsa(28, 36, 0), P('jareta', 'Jareta del cordón', 3, 1.5, 6, { step: .5 }), P('cierre', 'Boca cerrada', 60, 0, 85, { u: '%' }), P('relleno', 'Lleno', 25, 0, 80, { u: '%' })],
  presets: [['Pan', { W: 30, A: 45, D: 0 }], ['Zapatos', { W: 32, A: 42, D: 0 }], ['Regalo', { W: 15, A: 20, D: 0 }], ['Mochila', { W: 36, A: 42, D: 10 }]],
  build(p) { const b = bolsa(p, { boca: H('A', { hw: p.jareta, el: 1 - p.cierre / 100 }) }); return { ...b, sim: { pres: p.relleno * 50, grav: .4, hold: .0004 }, notions: [`Cordón: 2 tramos de ${cm(p.W * 2 + p.D * 2 + 20)} cm`], steps: ['Coser laterales y base dejando sin coser la altura de la jareta.', 'Rematar los márgenes de la abertura.', 'Doblar la boca y pespuntear la jareta.', 'Pasar un cordón desde cada lado y anudar los extremos.'] }; },
};
T.neceser = {
  cat: 'Bolsas', name: 'Neceser con cremallera', desc: 'Forma de cajita, con forro',
  params: [...pBolsa(22, 10, 10).map(q => q.k === 'D' ? { ...q, min: 3 } : q.k === 'A' ? { ...q, min: 4 } : q), P('relleno', 'Relleno', 14, 0, 80, { u: '%' })],
  presets: [['Aseo', { W: 24, A: 11, D: 12 }], ['Maquillaje', { W: 18, A: 8, D: 8 }], ['Estuche', { W: 20, A: 5, D: 5 }]],
  build(p) { const b = bolsa(p, { doble: 1, boca: S('t', 'A') }); return { ...b, sim: { pres: p.relleno * 55, grav: .2, hold: .05 }, notions: [`Cremallera de ${cm(p.W + 4)} cm`, 'Forro: las mismas piezas', 'Entretela termoadhesiva'], steps: ['Pegar la entretela al revés de la tela exterior.', 'Coser la cremallera entre tela y forro en los bordes de arriba.', 'Con la cremallera a medio abrir, coser laterales y bases.', 'Formar las cuatro esquinas juntando costuras y coser en recto. Volver.'] }; },
};
T.cestoRedondo = {
  cat: 'Bolsas', name: 'Cesto redondo', desc: 'Panera, macetero o cesto de ropa',
  params: [P('D', 'Diámetro', 24, 8, 60, {}), P('A', 'Alto', 18, 5, 70, {}), P('vuelta', 'Vuelta de la boca', 5, 1, 20, {})],
  presets: [['Panera', { D: 24, A: 12 }], ['Macetero', { D: 18, A: 18 }], ['Ropa sucia', { D: 40, A: 55, vuelta: 8 }]],
  build(p) {
    const L = 'abcd', R = p.D / 2, C = TAU * R, h = p.A + p.vuelta, sg = q => [0, 1, 2, 3].map(i => ({ l: C / 4, ty: q ? 'seam' : 'hem', lab: q ? 'i' + L[i] : undefined, b: q ? 'A' : 'vuelta' }));
    return {
      pieces: [{ id: 'base', name: 'Base', nodes: ellipse(R, R, i => S(L[i], 'D')), inst: [flat(1)] }, { id: 'banda', name: 'Lateral', nodes: strip(sg(0), sg(1), h, S('u'), S('v')), folds: [[-h / 2 + p.vuelta, 'doblez', 1]], inst: [(x, y) => { const t = (x / C + .5) * TAU, v = y + h / 2, r = v < p.vuelta ? R + .9 : R; return [Math.cos(t) * r, v < p.vuelta ? 1 + p.A - (p.vuelta - v) : 1 + h - v, Math.sin(t) * r]; }] }],
      seams: [...[0, 1, 2, 3].map(i => ['base', 0, L[i], 'banda', 0, 'i' + L[i]]), ['banda', 0, 'u', 'banda', 0, 'v']], obj: [], sim: { pres: 250, grav: .5, hold: .12 },
      h3: [{ k: 'D', at: [R + 5, p.A / 2, 0], dir: [1, 0, 0] }, { k: 'A', at: [0, p.A + 6, 0], dir: [0, 1, 0] }], notions: ['Entretela gruesa o fieltro para que se sostenga', 'Forro: las mismas piezas'],
      steps: ['Reforzar el lateral y la base con entretela.', 'Cerrar el lateral en aro.', 'Piquetear el margen y coser la base repartiendo por cuartos.', 'Hacer lo mismo con el forro, unir por la boca y dar la vuelta.'],
    };
  },
};
T.cestoCuadrado = {
  cat: 'Bolsas', name: 'Caja de tela', desc: 'Organizador rectangular sin tapa',
  params: [P('W', 'Ancho', 30, 8, 80, {}), P('D', 'Fondo', 22, 8, 60, {}), P('A', 'Alto', 18, 4, 60, {})],
  presets: [['Estantería', { W: 30, D: 30, A: 28 }], ['Baño', { W: 22, D: 14, A: 12 }], ['Panera', { W: 28, D: 18, A: 8 }]],
  build: p => ({ ...caja(p.W, p.D, p.A, p, { W: 'W', D: 'D', A: 'A' }, { base: 1, n: ['Base', 'Banda lateral'] }), sim: { pres: 250, grav: .5, hold: .12 }, notions: ['Entretela gruesa', 'Forro: las mismas piezas'], steps: ['Reforzar las piezas con entretela.', 'Cerrar la banda en aro y coserla a la base con un piquete en cada esquina.', 'Unir con el forro por la boca, volver y pespuntear.'] }),
};
// ---------- fundas ----------
T.fundaCaja = {
  cat: 'Fundas', name: 'Funda con forma de caja', desc: 'Tostador, robot, impresora, máquina de coser',
  params: [P('W', 'Ancho', 42, 10, 120, {}), P('D', 'Fondo', 22, 8, 90, {}), P('A', 'Alto', 30, 8, 120, {})],
  presets: [['Máquina de coser', { W: 42, D: 20, A: 30 }], ['Tostador', { W: 30, D: 18, A: 20 }], ['Robot de cocina', { W: 34, D: 34, A: 36 }], ['Cojín sin base', { W: 45, D: 45, A: 12 }]],
  build: p => ({ ...caja(p.W, p.D, p.A, p, { W: 'W', D: 'D', A: 'A' }, { tapa: 1, y0: 1, n: ['Tapa', 'Banda lateral'] }), sim: { pres: 200, grav: .6, hold: .05 }, steps: ['Cerrar la banda en aro.', 'Coserla a la tapa con un piquete en cada esquina.', 'Hacer el dobladillo del bajo.'] }),
};
T.respaldo = {
  cat: 'Fundas', name: 'Funda de respaldo de silla', desc: 'Entra desde arriba', uds: 4,
  params: [P('W', 'Ancho del respaldo', 42, 25, 60, {}), P('A', 'Alto de la funda', 45, 15, 110, {}), P('D', 'Grosor', 5, 0, 15, {})],
  presets: [['Media funda', { A: 35 }], ['Entera', { A: 60 }]],
  build: p => { const b = bolsa(p, { flip: 1, y: 40 }); return { ...b, obj: [{ t: 'silla', W: p.W - 3, D: Math.max(1.5, p.D - 1.5), top: 40 + p.A - 1.5 }], h3: [{ k: 'W', at: [p.W / 2 + 5, 40 + p.A / 2, 0], dir: [1, 0, 0] }, { k: 'D', at: [0, 40 + p.A * .5, p.D / 2 + 5], dir: [0, 0, 1] }], sim: { grav: 1, hold: .004, pres: 30 }, steps: ['Medir el respaldo en la parte más ancha.', 'Coser las dos caras por los laterales y por arriba.', p.D >= 2 ? 'Formar las esquinas de arriba juntando costuras.' : 'Recortar las esquinas.', 'Hacer el dobladillo de abajo y volver.'] }; },
};
T.cubretetera = {
  cat: 'Fundas', name: 'Cubretetera', desc: 'Dos caras en arco, abierta por abajo',
  params: [P('ancho', 'Ancho', 34, 15, 60, {}), P('alto', 'Alto', 26, 12, 50, {}), P('relleno', 'Volumen', 30, 5, 80, { u: '%' })],
  presets: [['Tetera', {}], ['Huevo', { ancho: 15, alto: 12 }]],
  build(p) {
    const w = p.ancho / 2, h = p.alto / 2, n = [N(-w, h, S('l', 'ancho')), N(-w * .72, -h * .55, S('l')), N(0, -h, S('r')), N(w * .72, -h * .55, S('r')), N(w, h, H('alto'))];
    const q = (i, x1, y1, x2, y2) => n[i].c = toNorm(n[i], n[i + 1], x1, y1, x2, y2);
    q(0, -w * 1, h * .2, -w * .94, -h * .2); q(1, -w * .5, -h * .88, -w * .25, -h); q(2, w * .25, -h, w * .5, -h * .88); q(3, w * .94, -h * .2, w, h * .2);
    const g = s => (x, y) => { const e = Math.max(0, 1 - (x / w) ** 2) * Math.min(1, (y + h) / h); return [s * x, 1 + h - y, s * (.3 + e * w * .35)]; };
    return { pieces: [{ id: 'cara', name: 'Cara', nodes: n, qty: 2, inst: [g(1), g(-1)] }], seams: [['cara', 0, 'l', 'cara', 1, 'r'], ['cara', 0, 'r', 'cara', 1, 'l']], obj: [], sim: { pres: p.relleno * 50, grav: .5, hold: .01 }, notions: ['Guata: dos piezas iguales', 'Forro: dos piezas iguales'], steps: ['Acolchar cada cara con la guata.', 'Coser las dos caras por el arco. Hacer lo mismo con el forro.', 'Unir por el bajo dejando abertura y volver.'] };
  },
};
T.toldo = {
  cat: 'Exterior', name: 'Toldo vela', desc: 'Triangular o cuadrado, con lados curvos',
  params: [SEL('puntas', 'Puntas', '3', { 3: 'Tres', 4: 'Cuatro' }), P('ancho', 'Ancho', 300, 100, 600, { step: 5 }), P('fondo', 'Fondo', 280, 100, 600, { step: 5 }), P('curva', 'Curva de los lados', 7, 0, 15, { u: '%' }), P('alza', 'Desnivel', 60, 0, 150, {})],
  presets: [['Triángulo 3 m', { puntas: '3', ancho: 300, fondo: 280 }], ['Cuadrado 3 m', { puntas: '4', ancho: 300, fondo: 300 }]],
  build(p) {
    const w = p.ancho / 2, h = p.fondo / 2, q = p.puntas === '3' ? [[0, -h], [w, h], [-w, h]] : [[-w, -h], [w, -h], [w, h], [-w, h]], k = p.curva / 100 * 1.33;
    const n = q.map(([x, y]) => N(x, y, { ty: 'hem', pin: 1, hw: 3, b: 'curva' })); n.forEach(a => a.c = k ? [.33, k, .67, k] : null);
    return { pieces: [{ id: 'tapa', name: 'Vela', nodes: n, inst: [(x, y) => [x * .985, 210 + p.alza * (p.puntas === '3' ? -y / h / 2 : x * y / w / h / 2), y * .985]] }], obj: q.map(([x, y]) => ({ t: 'poste', x: x * 1.03, z: y * 1.03, h: 212 + p.alza * (p.puntas === '3' ? -y / h / 2 : x * y / w / h / 2) })), cam: [.5, .32, 1], notions: [`${q.length} anillas de acero y herrajes`, 'Cincha de refuerzo para todo el contorno'], steps: ['Unir los paños con costura cargada.', 'Doblar el canto metiendo la cincha dentro.', 'Coser los refuerzos y las anillas en cada punta.'] };
  },
};
T.banderines = {
  cat: 'Exterior', name: 'Banderines', desc: 'Guirnalda para fiestas', uds: 12,
  params: [SEL('forma', 'Forma', 'pico', { pico: 'Pico', cola: 'Cola de golondrina', recto: 'Rectos', redondo: 'Redondos' }), P('ancho', 'Ancho', 18, 6, 40, {}), P('alto', 'Alto', 22, 6, 45, {}), P('sep', 'Separación', 4, 0, 20, {})],
  presets: [['Clásicos', {}], ['Mini', { ancho: 9, alto: 11, sep: 2 }]],
  build(p) {
    const w = p.ancho / 2, h = p.alto / 2, t = H('alto', { pinE: 1, ty: 'seam' }), n = [N(-w, -h, t)];
    if (p.forma === 'pico') n.push(N(w, -h, H()), N(0, h, H(0, { nb: 'alto' }))); else if (p.forma === 'cola') n.push(N(w, -h, H('ancho')), N(w, h, H()), N(0, h * .4, H()), N(-w, h, H('ancho')));
    else if (p.forma === 'recto') n.push(N(w, -h, H('ancho')), N(w, h, H('alto')), N(-w, h, H('ancho')));
    else { const r = Math.min(w, p.alto - 1), K = .5523; n.push(N(w, -h, H('ancho')), N(w, h - r, H()), N(0, h, H()), N(-w, h - r, H('ancho'))); n[2].c = toNorm(n[2], n[3], w, h - r + r * K, w * K, h); n[3].c = toNorm(n[3], n[4], -w * K, h, -w, h - r + r * K); }
    const M = 7, st = p.ancho + p.sep, sag = x => 160 + 22 * (x / (M * st / 2)) ** 2, inst = Array.from({ length: M }, (_, i) => (x, y) => { const X = (i - 3) * st + x; return [X * .985, sag(X) - (y + h), .1 * i]; });
    return { pieces: [{ id: 'tapa', name: 'Banderín', nodes: n, inst, qty: 1, alt: 1 }], obj: [{ t: 'cuerda', n: M, st, sag }], cam: [.18, .06, 1], fin: { hem: 'zigzag' }, notions: ['Cinta al bies o de algodón: 2 m más el largo de la guirnalda'], steps: ['Cortar los banderines con tijera de zigzag o a doble cara.', 'Si van a doble cara, coser derecho con derecho y volver.', 'Encajar la parte de arriba dentro de la cinta doblada y pespuntear.'] };
  },
};

// ---------- infantil ----------
const formaSel = (v, ks) => SEL('forma', 'Forma', v, Object.fromEntries(ks.map(k => [k, SHAPES[k][0]])));
const hF = p => [{ k: 'ancho', at: [p.ancho / 2 + 4, 6, 0], dir: [1, 0, 0] }, { k: 'alto', at: [0, 6, p.alto / 2 + 4], dir: [0, 0, 1] }];
T.dudu = {
  cat: 'Infantil', name: 'Dudú o muñeco de apego', desc: 'Conejo, osito o gato, muy blandito',
  params: [formaSel('conejo', ['conejo', 'oso', 'gato', 'ballena', 'luna']), P('ancho', 'Ancho', 24, 10, 60, {}), P('alto', 'Alto', 36, 10, 70, {}), P('relleno', 'Relleno', 34, 3, 100, { u: '%' })],
  presets: [['Conejo', {}], ['Osito', { forma: 'oso', ancho: 26, alto: 24 }], ['Mantita plana', { ancho: 32, alto: 40, relleno: 5 }]],
  build: p => relleno(GORRA(p, p.forma), p, 'Cara', { h3: hF(p), notions: ['Relleno antialérgico y lavable', 'Hilo de bordar para la cara'], steps: ['Bordar los ojos y la boca antes de coser. Para bebés, mejor sin botones ni piezas pequeñas.', 'Coser el contorno derecho con derecho con puntada corta, dejando 6 cm abiertos.', 'Piquetear las curvas y los rincones entre las orejas.', 'Volver, rellenar y cerrar con puntada invisible doble.'] }),
};
const enMesa = (n, name, p, x) => ({ pieces: [{ id: 'tapa', name, nodes: n, inst: [(a, b) => [a, 76, b + 8]] }], obj: [{ t: 'mesa', L: 110, W: 75, H: 74 }], near: 8, cam: [.3, 1.1, .8], ...x });
T.babero = {
  cat: 'Infantil', name: 'Babero', desc: 'Con cuello para cerrar con broche', uds: 2,
  params: [P('ancho', 'Ancho', 24, 14, 40, {}), P('alto', 'Alto', 32, 18, 50, {})], presets: [['0 a 6 meses', { ancho: 20, alto: 26 }], ['6 a 24 meses', {}], ['Grande', { ancho: 28, alto: 38 }]],
  build: p => { const n = SHAPES.babero[1](p.ancho, p.alto, {}); n[10].b = 'alto'; return enMesa(n, 'Babero', p, { fin: { hem: 'bies' }, notions: ['Rizo o felpa para el revés', '1 broche de presión o velcro suave'], steps: ['Cortar una cara de algodón y otra de rizo.', 'Hilvanar las dos capas, revés con revés.', 'Rematar todo el contorno con bies.', 'Poner el broche en las puntas del cuello.'] }); },
};
T.bandana = {
  cat: 'Infantil', name: 'Babero bandana', desc: 'También sirve de pañuelo para mascotas', uds: 3,
  params: [P('ancho', 'Ancho', 40, 24, 80, {}), P('alto', 'Alto', 20, 12, 45, {})], presets: [['Bebé', {}], ['Perro mediano', { ancho: 55, alto: 28 }], ['Perro grande', { ancho: 72, alto: 36 }]],
  build: p => enMesa(SHAPES.bandana[1](p.ancho, p.alto, { ty: 'seam' }), 'Bandana', p, { notions: ['Revés: la misma pieza en rizo o polar', '2 broches de presión'], steps: ['Coser las dos capas derecho con derecho dejando 6 cm abiertos.', 'Recortar las puntas, volver y planchar.', 'Pespuntear alrededor y poner los broches.'] }),
};
T.lactancia = {
  cat: 'Infantil', name: 'Cojín de lactancia', desc: 'En forma de U', params: [P('ancho', 'Ancho', 60, 40, 90, {}), P('alto', 'Alto', 48, 30, 75, {}), P('relleno', 'Relleno', 45, 5, 100, { u: '%' })], presets: [['Normal', {}], ['Grande', { ancho: 72, alto: 56 }]],
  build: p => relleno(GORRA(p, 'u'), p, 'Cara', { h3: hF(p), notions: ['Cremallera invisible de 35 cm si se quiere desenfundar'], steps: ['Coser las dos caras dejando 15 cm abiertos en la curva exterior.', 'Piquetear la curva interior.', 'Volver, rellenar bien y cerrar.'] }),
};
T.corona = {
  cat: 'Infantil', name: 'Corona de cumpleaños', desc: 'De fieltro o tela, con goma detrás',
  params: [P('L', 'Contorno de cabeza', 50, 38, 62, {}), P('A', 'Alto', 11, 6, 20, {}), P('puntas', 'Número de puntas', 7, 3, 12, { u: 'ud' }), P('pico', 'Profundidad de la punta', 5, 2, 14, {})], presets: [['Bebé', { L: 44, A: 8, puntas: 6, pico: 4 }], ['Infantil', {}], ['Adulto', { L: 57, A: 13 }]],
  build(p) {
    const k = Math.round(p.puntas), w = p.L / k, d = Math.min(p.pico, p.A - 2), h = p.A / 2, n = []; for (let i = 0; i < k; i++) { n.push(N(-p.L / 2 + i * w, -h + d, H('pico'))); n.push(N(-p.L / 2 + (i + .5) * w, -h, H('pico'))); }
    n.push(N(p.L / 2, -h + d, S('r')), N(p.L / 2, h, H('A')), N(-p.L / 2, h, S('l'))); const R = p.L / TAU;
    return { pieces: [{ id: 'tapa', name: 'Corona', nodes: n, qty: 2, inst: [(x, y) => { const a = x / p.L * TAU - Math.PI / 2; return [Math.cos(a) * R * .9, h + 1 - y, -Math.sin(a) * R * 1.1]; }], note: 'Una es para el forro' }], seams: [['tapa', 0, 'l', 'tapa', 0, 'r']], obj: [], sim: { hold: .2, grav: .3 }, fin: { hem: 'zigzag' }, h3: [{ k: 'A', at: [0, p.A + 4, 0], dir: [0, 1, 0] }], notions: ['Entretela rígida', 'Goma de 2 cm: 8 cm para la parte de atrás'], steps: ['Pegar la entretela al revés de la tela.', 'Coser tela y forro por las puntas y volver, o pegar dos capas de fieltro.', 'Poner la goma entre los dos extremos.', 'Pespuntear todo el borde.'] };
  },
};
T.cambiador = {
  cat: 'Infantil', name: 'Cambiador o manta de juegos', desc: 'Acolchado, plano o enrollable',
  params: [P('ancho', 'Ancho', 50, 30, 160, {}), P('alto', 'Largo', 75, 40, 160, {}), P('radio', 'Esquinas redondeadas', 8, 0, 30, {})], presets: [['Cambiador de viaje', {}], ['Manta de juegos', { ancho: 110, alto: 110 }]],
  build: p => ({ pieces: [{ id: 'tapa', name: 'Cambiador', nodes: rect(p.ancho, p.alto, { l: [H('alto'), H('ancho'), H('alto'), H('ancho')], r: p.radio, corner: { b: 'radio' } }), qty: 2, inst: [flat(2)], note: 'Una es para el revés, mejor impermeable' }], obj: [], cam: [.35, 1, .9], fin: { hem: 'bies' }, notions: ['Guata fina: una pieza igual'], steps: ['Hacer un sándwich con tela, guata y revés, e hilvanar.', 'Acolchar con líneas rectas cada 8 cm.', 'Rematar el contorno con bies y añadir una cinta para atarlo.'] }),
};
// ---------- moda ----------
const cint = (r, a, ro) => { const k = r / Math.max(ro, r), e = Math.min(1, k); return [Math.cos(a) * ro * (1 + .17 * e), Math.sin(a) * ro * (1 - .17 * e)]; };
function vuelo(r, L, y, nm, x) {          // dos medias coronas cosidas por los lados
  const R = r + L, n = [], arc = (rad, a, b, o) => { const m = 3, k = 4 / 3 * Math.tan((b - a) / m / 4); for (let i = 0; i < m; i++) { const u = a + (b - a) * i / m, v = a + (b - a) * (i + 1) / m, A = N(Math.cos(u) * rad, Math.sin(u) * rad, { ...o }), B = { x: Math.cos(v) * rad, y: Math.sin(v) * rad }; A.c = toNorm(A, B, A.x - Math.sin(u) * rad * k, A.y + Math.cos(u) * rad * k, B.x + Math.sin(v) * rad * k, B.y - Math.cos(v) * rad * k); n.push(A); } };
  arc(R, 0, Math.PI, H('largo')); n.push(N(-R, 0, S('l'))); arc(r, Math.PI, 0, { ty: 'seam', pinE: 1, b: x.k }); n.push(N(r, 0, S('r')));
  const oy = -R / 2; n.forEach(q => q.y += oy); const g = s => (a, b) => { b -= oy; const ro = Math.hypot(a, b), t = Math.atan2(b, a), q = cint(r, t, ro); return [s * q[0], y - (ro - r) * .12, s * q[1]]; };
  return { pieces: [{ id: 'media', name: nm, nodes: n, qty: 2, inst: [g(1), g(-1)] }], seams: [['media', 0, 'r', 'media', 1, 'l'], ['media', 0, 'l', 'media', 1, 'r']], obj: [{ t: 'busto' }], cam: [.4, .15, 1], ...x };
}
T.faldaVuelo = {
  cat: 'Moda', name: 'Falda de vuelo', desc: 'Falda de capa entera, en dos mitades',
  params: [P('cintura', 'Contorno de cintura', 72, 45, 120, {}), P('largo', 'Largo', 48, 20, 75, {})], presets: [['Niña', { cintura: 56, largo: 30 }], ['Corta', { largo: 40 }], ['Por la rodilla', { largo: 58 }]],
  build: p => { const v = vuelo(p.cintura / TAU, p.largo, 108, 'Media falda', { k: 'cintura' }); v.pieces.push({ id: 'cinturilla', name: 'Cinturilla', fab: 'A', sim: false, qty: 1, nodes: rect(p.cintura + 3, 8, { l: [0, 1, 2, 3].map(() => ({ ty: 'seam' })) }), note: 'Se dobla a lo largo: queda de 4 cm, con 3 cm para el cruce' }); return { ...v, notions: ['Cremallera invisible de 20 cm', '1 botón o corchete', 'Entretela para la cinturilla'], steps: ['Coser un lateral entero y el otro desde el final de la cremallera.', 'Poner la cremallera.', 'Entretelar y coser la cinturilla.', 'Colgar la falda un día entero, igualar el bajo y hacer un dobladillo estrecho.'] }; },
};
T.capa = {
  cat: 'Moda', name: 'Capa', desc: 'Capa entera para disfraz o abrigo',
  params: [P('cuello', 'Contorno de cuello', 42, 30, 60, {}), P('largo', 'Largo', 45, 20, 90, {})], presets: [['Disfraz infantil', { cuello: 34, largo: 55 }], ['Corta', { largo: 32 }]],
  build: p => ({ ...vuelo(p.cuello / TAU, p.largo, 145, 'Media capa', { k: 'cuello' }), notions: ['Cinta de 80 cm o un broche para el cuello'], steps: ['Coser una de las costuras; la otra queda abierta y es el delantero.', 'Hacer el dobladillo del delantero y del bajo.', 'Rematar el cuello con bies, dejando los extremos largos para atar.'] }),
};
T.faldaGoma = {
  cat: 'Moda', name: 'Falda con goma', desc: 'Un rectángulo fruncido en la cintura',
  params: [P('cintura', 'Contorno de cintura', 72, 45, 120, {}), P('largo', 'Largo', 50, 20, 95, {}), P('vuelo', 'Cantidad de tela', 1.8, 1.3, 3, { step: .1, u: '×' })], presets: [['Niña', { cintura: 54, largo: 30 }], ['Midi', { largo: 70 }], ['Mucho vuelo', { vuelo: 2.6 }]],
  build(p) {
    const W = p.cintura * p.vuelo, r = p.cintura / TAU, h = p.largo;
    return { pieces: [{ id: 'falda', name: 'Falda', nodes: [N(-W / 2, -h / 2, H('largo', { hw: 3, pinE: 1 })), N(W / 2, -h / 2, S('d', 'vuelo')), N(W / 2, h / 2, H('largo')), N(-W / 2, h / 2, S('i', 'vuelo'))], inst: [(x, y) => { const a = x / W * TAU + Math.PI / 2, v = (y + h / 2) / h, k = r + 1 + v * h * .22 + v * (p.vuelo - 1) * 2.4 * Math.sin(a * 14), q = cint(r, a, k); return [q[0], 108 - v * h * .97, -q[1]]; }], note: 'Arriba lleva una jareta para la goma' }], seams: [['falda', 0, 'i', 'falda', 0, 'd']], obj: [{ t: 'busto' }], cam: [.4, .15, 1], h3: [{ k: 'vuelo', at: [r + 8 + p.vuelo * 4, 90, 0], dir: [1, 0, 0] }], notions: [`Goma de 2,5 cm: ${cm(p.cintura * .92 + 2)} cm`], steps: ['Cerrar la falda por el lateral.', 'Doblar arriba 3 cm dos veces y coser la jareta dejando una abertura.', 'Pasar la goma, coser los extremos y cerrar.', 'Hacer el dobladillo del bajo.'] };
  },
};
T.snood = {
  cat: 'Moda', name: 'Cuello o bufanda tubular', desc: 'Un rectángulo cerrado en aro',
  params: [P('L', 'Contorno', 66, 48, 150, {}), P('A', 'Alto', 30, 12, 60, {})], presets: [['Infantil', { L: 52, A: 22 }], ['Adulto', {}]],
  build(p) { const R = p.L / TAU, h = p.A / 2; return { pieces: [{ id: 'tubo', name: 'Cuello', nodes: [N(-p.L / 2, -h, H('A')), N(p.L / 2, -h, S('d', 'L')), N(p.L / 2, h, H('A')), N(-p.L / 2, h, S('i', 'L'))], qty: 1, inst: [(x, y) => { const a = x / p.L * TAU + Math.PI / 2, k = R * (1 + .05 * Math.sin(a * 5)); return [Math.cos(a) * k, 143 + h - y, -Math.sin(a) * k]; }] }], seams: [['tubo', 0, 'i', 'tubo', 0, 'd']], obj: [{ t: 'busto' }], cam: [.3, .25, 1], near: 14, sim: { hold: .03, grav: .5 }, h3: [{ k: 'L', at: [R + 5, 143, 0], dir: [1, 0, 0] }, { k: 'A', at: [0, 143 + p.A + 4, 0], dir: [0, 1, 0] }], steps: ['Coser los lados cortos derecho con derecho.', 'Si va forrado, coser el forro por los dos bordes dejando 8 cm abiertos y volver.', 'Si es de punto, basta con un dobladillo elástico.'] }; },
};
T.coletero = {
  cat: 'Moda', name: 'Coletero', desc: 'Para aprovechar retales', uds: 4,
  params: [P('L', 'Largo de la tira', 52, 30, 90, {}), P('A', 'Ancho de la tira', 10, 5, 20, {}), P('goma', 'Largo de la goma', 20, 14, 30, {})], presets: [['Clásico', {}], ['Mini', { L: 40, A: 7, goma: 18 }], ['XL', { L: 75, A: 16 }]],
  build(p) {
    const R = p.goma / TAU + p.A / TAU + .6, m = p.A / TAU, g = Math.max(6, Math.round(p.L / 4.5));
    return { pieces: [{ id: 'tira', name: 'Tira', nodes: rect(p.L, p.A, { l: [S('a', 'A'), S('b', 'L'), S('c', 'A'), S('d', 'L')] }), inst: [(x, y) => { const a = x / p.L * TAU, f = y / p.A * TAU, k = m * (.72 + .28 * Math.sin(a * g)); return [Math.cos(a) * (R - Math.cos(f) * k), m + 1 + Math.sin(f) * k, Math.sin(a) * (R - Math.cos(f) * k)]; }] }], seams: [['tira', 0, 'a', 'tira', 0, 'c'], ['tira', 0, 'b', 'tira', 0, 'd']], obj: [], cam: [.3, 1, .8], sim: { pres: 900, grav: .2, hold: .02 }, notions: [`Goma de 6 mm: ${cm(p.goma + 1.5)} cm por unidad`], steps: ['Doblar la tira a lo largo, derecho con derecho, y coser dejando 4 cm abiertos en el centro.', 'Volver el tubo y coser entre sí los extremos.', 'Pasar la goma por la abertura y anudarla.', 'Cerrar a mano.'] };
  },
};
// ---------- navidad ----------
T.calcetin = {
  cat: 'Navidad', name: 'Calcetín de Navidad', desc: 'Para colgar en la chimenea', uds: 2,
  params: [P('ancho', 'Ancho', 28, 12, 45, {}), P('alto', 'Alto', 42, 18, 70, {}), P('relleno', 'Volumen', 14, 0, 60, { u: '%' })], presets: [['Clásico', {}], ['Mini', { ancho: 13, alto: 19 }], ['Gigante', { ancho: 40, alto: 62 }]],
  build: p => { const n = GORRA(p, 'calcetin'); n[0] = { ...n[0], c: null, ty: 'hem', lab: undefined, b: 'alto' }; return relleno(n, p, 'Calcetín', { h3: hF(p), notions: ['Forro: dos piezas iguales', 'Cinta de 15 cm para colgarlo'], steps: ['Coser las dos caras por el contorno, sin cerrar la boca.', 'Piquetear las curvas del empeine y el talón.', 'Hacer lo mismo con el forro y meterlo dentro, revés con revés.', 'Rematar la boca atrapando la cinta.'] }); },
};
T.pieArbol = {
  cat: 'Navidad', name: 'Pie de árbol', desc: 'Círculo con abertura para el tronco',
  params: [P('D', 'Diámetro', 110, 50, 180, {}), P('hueco', 'Hueco del tronco', 14, 6, 40, {})], presets: [['Árbol pequeño', { D: 70, hueco: 10 }], ['Árbol de 1,5 m', {}], ['Árbol grande', { D: 150, hueco: 18 }]],
  build(p) {
    const R = p.D / 2, r = p.hueco / 2, e = .5 / r, E = .5 / R, n = [], arc = (rad, a, b, o) => { const m = 4, k = 4 / 3 * Math.tan((b - a) / m / 4); for (let i = 0; i < m; i++) { const u = a + (b - a) * i / m, v = a + (b - a) * (i + 1) / m, A = N(Math.cos(u) * rad, Math.sin(u) * rad, { ...o }), B = { x: Math.cos(v) * rad, y: Math.sin(v) * rad }; A.c = toNorm(A, B, A.x - Math.sin(u) * rad * k, A.y + Math.cos(u) * rad * k, B.x + Math.sin(v) * rad * k, B.y - Math.cos(v) * rad * k); n.push(A); } }, q = Math.PI / 2;
    arc(R, q + E, q + TAU - E, H('D')); n.push(N(Math.cos(q - E) * R, Math.sin(q - E) * R, H())); arc(r, q + TAU - e, q + e, H('hueco')); n.push(N(Math.cos(q + e) * r, Math.sin(q + e) * r, H()));
    return { pieces: [{ id: 'tapa', name: 'Pie de árbol', nodes: n, inst: [flat(1.6)] }], obj: [{ t: 'arbol' }], cam: [.4, .6, 1], fin: { hem: 'bies' }, h3: [{ k: 'D', at: [R + 5, 3, 0], dir: [1, 0, 0] }], notions: ['3 lazos o tiras de velcro para la abertura', 'Forro y guata opcionales: la misma pieza'], steps: ['Doblar la tela en cuatro y marcar los dos radios desde el centro.', 'Cortar el círculo, el hueco y la abertura.', 'Rematar todo el contorno con bies.', 'Coser los lazos en la abertura.'] };
  },
};
T.adorno = {
  cat: 'Navidad', name: 'Adorno para el árbol', desc: 'Relleno, con cinta para colgar', uds: 6,
  params: [formaSel('arbol', ['arbol', 'estrella', 'corazon', 'calcetin', 'casa', 'luna', 'oso', 'seta']), P('ancho', 'Ancho', 11, 5, 25, {}), P('alto', 'Alto', 13, 5, 25, {}), P('relleno', 'Relleno', 40, 5, 100, { u: '%' })], presets: [['Árbol', {}], ['Estrella', { forma: 'estrella', ancho: 12, alto: 11.5 }], ['Corazón', { forma: 'corazon', ancho: 10, alto: 9 }], ['Casita', { forma: 'casa', ancho: 9, alto: 11 }]],
  build: p => relleno(GORRA(p, p.forma), p, 'Cara', { h3: hF(p), fin: { seam: .6 }, notions: ['Cinta estrecha: 16 cm por unidad'], steps: ['Colocar la cinta doblada entre las dos caras, hacia dentro.', 'Coser el contorno dejando 4 cm abiertos.', 'Recortar los picos y piquetear los rincones.', 'Volver con ayuda de un palillo, rellenar y cerrar.'] }),
};
T.sacoNoel = { ...T.saquito, cat: 'Navidad', name: 'Saco de los regalos', desc: 'Saco grande con cordón', params: T.saquito.params.map(q => ({ ...q, v: { W: 50, A: 70, D: 14, jareta: 4, cierre: 55, relleno: 25 }[q.k] ?? q.v })), presets: [['Grande', {}], ['Mediano', { W: 35, A: 48, D: 8 }], ['Detalle', { W: 14, A: 20, D: 0 }]] };
// ---------- más bolsas, salón y cocina ----------
T.bolsaPlegable = {
  cat: 'Bolsas', name: 'Bolsa plegable de la compra', desc: 'Asas y cuerpo en la misma pieza',
  params: [P('W', 'Ancho', 42, 26, 60, {}), P('A', 'Alto total', 62, 36, 85, {}), P('asa', 'Ancho del asa', 8, 4, 14, {}), P('esc', 'Hondo del escote', 26, 12, 45, {}), P('relleno', 'Llena', 12, 0, 60, { u: '%' })], presets: [['Compra', {}], ['Pequeña', { W: 32, A: 46, asa: 6, esc: 19 }]],
  build(p) {
    const w = p.W / 2, h = p.A / 2, a = Math.min(p.asa, w - 4), e = Math.min(p.esc, p.A - 12), i = w - a, n = [N(-w, -h, S('k1', 'A')), N(-i, -h, H('esc')), N(0, -h + e, H('esc')), N(i, -h, S('k2', 'A')), N(w, -h, S('r', 'W')), N(w, h, S('b', 'A')), N(-w, h, S('l', 'W'))];
    n[1].c = toNorm(n[1], n[2], -i, -h + e * .6, -i * .7, -h + e); n[2].c = toNorm(n[2], n[3], i * .7, -h + e, i, -h + e * .6);
    const g = s => (x, y) => { const v = (y + h) / p.A; return [s * x, 1 + h - y, s * (.3 + 4.5 * Math.sin(Math.PI * clamp(v, 0, 1)) * Math.cos(x / w * 1.5))]; };
    return { pieces: [{ id: 'cara', name: 'Cara', nodes: n, qty: 2, inst: [g(1), g(-1)] }], seams: [['cara', 0, 'r', 'cara', 1, 'l'], ['cara', 0, 'l', 'cara', 1, 'r'], ['cara', 0, 'b', 'cara', 1, 'b'], ['cara', 0, 'k1', 'cara', 1, 'k2'], ['cara', 0, 'k2', 'cara', 1, 'k1']], obj: [], sim: { pres: p.relleno * 40, grav: .4, hold: .006 }, h3: [{ k: 'W', at: [w + 5, h * .7, 0], dir: [1, 0, 0] }, { k: 'A', at: [0, p.A + 5, 0], dir: [0, 1, 0] }], steps: ['Rematar el escote con un dobladillo estrecho o bies.', 'Unir la parte de arriba de las asas.', 'Coser laterales y base con costura francesa, para que no deshilache.', 'Reforzar las esquinas.'] };
  },
};
T.monedero = {
  cat: 'Bolsas', name: 'Monedero media luna', desc: 'Con cremallera arriba',
  params: [P('ancho', 'Ancho', 22, 10, 40, {}), P('alto', 'Alto', 14, 6, 30, {}), P('relleno', 'Volumen', 22, 0, 80, { u: '%' })], presets: [['Monedero', { ancho: 13, alto: 9 }], ['Bolsito', {}], ['Riñonera', { ancho: 34, alto: 17 }]],
  build: p => { const n = GORRA(p, 'medialuna'); n[0].c = null; return relleno(n, p, 'Cara', { h3: hF(p), notions: [`Cremallera de ${cm(p.ancho)} cm`, 'Forro y entretela: las mismas piezas'], steps: ['Entretelar las piezas exteriores.', 'Coser la cremallera entre tela y forro en el lado recto.', 'Con la cremallera a medio abrir, coser la curva exterior y la del forro, dejando 6 cm abiertos en el forro.', 'Piquetear, volver y cerrar.'] }); },
};
T.fundaPortatil = {
  cat: 'Fundas', name: 'Funda para portátil, tableta o gafas', desc: 'Acolchada, abierta por arriba',
  params: [P('W', 'Ancho', 36, 8, 50, {}), P('A', 'Alto', 26, 8, 45, {}), P('relleno', 'Volumen', 8, 0, 40, { u: '%' })], presets: [['Portátil 13"', { W: 33, A: 25 }], ['Portátil 15"', { W: 39, A: 28 }], ['Tableta', { W: 28, A: 21 }], ['Lector', { W: 15, A: 20 }], ['Gafas', { W: 10, A: 19 }]],
  build: p => ({ ...(b => ({ ...b, h3: b.h3.filter(h => h.k !== 'D') }))(bolsa({ ...p, D: 0 })), sim: { pres: p.relleno * 50, grav: .3, hold: .03 }, notions: ['Guata o foamizado: dos piezas iguales', 'Forro: dos piezas iguales', 'Un broche magnético o goma'], steps: ['Medir el aparato y sumar 2 cm de holgura al ancho y al alto.', 'Acolchar las caras exteriores.', 'Coser laterales y base. Repetir con el forro dejando una abertura.', 'Unir por la boca, volver y pespuntear.'] }),
};
T.reposacuello = {
  cat: 'Salón', name: 'Reposacuello de viaje', desc: 'En forma de U', params: [P('ancho', 'Ancho', 32, 22, 45, {}), P('alto', 'Alto', 32, 22, 45, {}), P('relleno', 'Relleno', 50, 5, 100, { u: '%' })], presets: [['Infantil', { ancho: 25, alto: 25 }], ['Adulto', {}]],
  build: p => relleno(GORRA(p, 'u'), p, 'Cara', { h3: hF(p), steps: ['Coser las dos caras dejando 8 cm abiertos.', 'Piquetear la curva interior cada 1 cm.', 'Volver, rellenar y cerrar con puntada invisible.'] }),
};
T.estor = {
  cat: 'Salón', name: 'Estor paqueto', desc: 'Panel liso con varillas',
  params: [P('ancho', 'Ancho', 90, 30, 200, {}), P('alto', 'Alto', 130, 40, 260, {}), P('var', 'Varillas', 4, 2, 9, { u: 'ud' })], presets: [['Ventana', {}], ['Cocina', { ancho: 70, alto: 90, var: 3 }], ['Balcón', { ancho: 90, alto: 220, var: 7 }]],
  build(p) {
    const Y = p.alto + 40, v = Math.round(p.var), st = p.alto / (v + .5);
    return { pieces: [{ id: 'tapa', name: 'Estor', nodes: rect(p.ancho, p.alto, { l: [H('alto', { pinE: 1, hw: 2 }), H('ancho', { hw: 2.5 }), H('alto', { hw: 4 }), H('ancho', { hw: 2.5 })] }), inst: [(x, y) => [x, Y - 2 - (y + p.alto / 2), .4 * Math.sin(y / st * Math.PI)]], folds: Array.from({ length: v }, (_, i) => [-p.alto / 2 + st * (i + 1), 'varilla', 1]) }, { id: 'jar', name: 'Jareta de varilla', sim: false, qty: v, nodes: rect(p.ancho - 2, 5, { l: [0, 1, 2, 3].map(() => ({ ty: 'seam' })) }), note: 'Se dobla a lo largo' }], obj: [{ t: 'barra', L: p.ancho + 14, y: Y, R: 1.4 }], cam: [.4, .12, 1], notions: [`${v} varillas de ${cm(p.ancho - 3)} cm`, 'Velcro del ancho del estor', 'Anillas y cordón, o un mecanismo con cadena'], steps: ['Hacer los dobladillos laterales y el del bajo.', 'Coser las jaretas en las líneas marcadas, por el revés.', 'Coser el velcro arriba.', 'Meter las varillas y coser las anillas. Con niños en casa, usar un mecanismo sin cordón suelto.'] };
  },
};
T.pano = {
  cat: 'Cocina', name: 'Paño de cocina', desc: 'Con trabilla para colgarlo', uds: 3,
  params: [P('ancho', 'Ancho', 48, 30, 70, {}), P('alto', 'Largo', 68, 40, 100, {}), P('cenefa', 'Cenefa de otra tela', 0, 0, 12, {})], presets: [['48 × 68', {}], ['Toalla de manos', { ancho: 35, alto: 60 }]],
  build(p) { const m = { id: 'tapa', name: 'Paño', nodes: rect(p.ancho, p.alto, { l: [H('alto'), H('ancho'), H('alto'), H('ancho')] }), inst: [(x, y) => [x, 118 + 6 - Math.abs(y) * .9, Math.sign(y) * (2.6 + Math.min(4, Math.abs(y) * .1))]] }; return { pieces: [m, ...cenefa(m, p.cenefa)], obj: [{ t: 'barra', L: p.ancho + 30, y: 120, R: 1.6 }], cam: [.6, .2, 1], notions: ['Cinta de 8 cm para la trabilla'], steps: ['Lavar la tela antes de cortar.', 'Planchar los dobleces y montar las esquinas en inglete.', 'Colocar la trabilla en una esquina y pespuntear todo el contorno.'] }; },
};
T.tapete = {
  cat: 'Mesa', name: 'Tapete en diagonal', desc: 'Cuadrado girado, para poner sobre otro mantel',
  params: [...pMesa.map(q => q.k === 'L' ? { ...q, v: 100 } : q.k === 'W' ? { ...q, v: 100 } : q), P('lado', 'Lado del tapete', 100, 30, 200, { g: 'Tapete' }), P('cenefa', 'Cenefa de otra tela', 0, 0, 15, { g: 'Tapete' })], presets: [['Mesa cuadrada', {}], ['Mesita', { L: 60, W: 60, H: 50, lado: 60 }]],
  build(p) { const m = { id: 'tapa', name: 'Tapete', nodes: rect(p.lado, p.lado, { l: [0, 1, 2, 3].map(() => H('lado')) }), inst: [(x, y) => [(x - y) * .7071, p.H + 2, (x + y) * .7071]] }; return { pieces: [m, ...cenefa(m, p.cenefa)], obj: [{ t: 'mesa', L: p.L, W: p.W, H: p.H }], h3: mesaH3(p), steps: ['Cortar el cuadrado al hilo.', 'Planchar los dobleces y montar las esquinas en inglete.', 'Pespuntear. Queda bonito con una puntilla en el borde.'] }; },
};
Object.assign(T, PRENDAS);
Object.assign(T, VOLUMENES);

// ---------- libre ----------
T.plana = {
  cat: 'Libre', name: 'Dibuja tu pieza', desc: 'Pon puntos, arrástralos y mira cómo cae la tela', libre: 1,
  params: [SEL('forma', 'Punto de partida', 'rectangulo', Object.fromEntries(Object.entries(SHAPES).filter(([k]) => k !== 'manopla').map(([k, v]) => [k, v[0]]))), P('ancho', 'Ancho', 110, 10, 400, {}), P('alto', 'Alto', 80, 10, 400, {}), pObj('mesaR')],
  presets: [['Tapete hexagonal', { forma: 'hexagono', ancho: 80, alto: 70, obj: 'mesaR' }], ['Babero', { forma: 'babero', ancho: 26, alto: 32, obj: 'mesa' }], ['Hoja', { forma: 'hoja', ancho: 45, alto: 90, obj: 'mesa' }], ['Mantelillo de ondas', { forma: 'ondas', ancho: 110, alto: 110, obj: 'mesaR' }]],
  build(p) { const g = lugar(p), n = SHAPES[p.forma][1](p.ancho, p.alto, {}); if (p.forma === 'rectangulo') n.forEach((q, i) => q.b = i % 2 ? 'ancho' : 'alto'); return { pieces: [{ id: 'tapa', name: 'Pieza', nodes: n, inst: [colocar(g)] }], obj: g.obj, sim: { colg: g.colg }, steps: ['Cortar la pieza siguiendo la línea exterior.', 'Rematar el contorno: en curvas cerradas queda mejor el bies que el dobladillo.'] }; },
};
// Taller: piezas y costuras las pone la persona (diseño.free)
export const tr = (q) => {                                    // transformación pieza -> 3D
  const a = q.rx * Math.PI / 180, b = q.ry * Math.PI / 180, c = (q.rz || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  return (x, y) => { const X0 = x * cc + y * sc, Y0 = -y * cc + x * sc, Y = Y0 * ca, Z = Y0 * sa; return [q.x + X0 * cb + Z * sb, q.y + Y, q.z - X0 * sb + Z * cb]; };
};
export const POSES = { delante: ['Delante', 0, 0, 1], detras: ['Detrás', 0, 180, -1], derecha: ['Derecha', 0, 90, 1], izquierda: ['Izquierda', 0, -90, -1], encima: ['Encima', -90, 0, 1], debajo: ['Debajo', 90, 0, -1] };
export function freePiece(id, name, nodes, x, y, z, rx = 0, ry = 0, rz = 0) { return { id, name, nodes, fab: 'A', qty: 1, T: { x, y, z, rx, ry, rz } }; }
export const FREE = {
  bolsa: ['Dos paneles', () => { const n = () => rect(34, 40, { l: [H(), S('b'), S('c'), S('d')] }); return { pieces: [freePiece('p1', 'Panel 1', n(), 0, 24, 8), freePiece('p2', 'Panel 2', n(), 0, 24, -8, 0, 180)], seams: [['p1', 'b', 'p2', 'd'], ['p1', 'd', 'p2', 'b'], ['p1', 'c', 'p2', 'c']] }; }],
  cubo: ['Seis caras', () => { const s = 32, h = s / 2, n = () => rect(s, s, { l: 'abcd'.split('').map(q => S(q)) }), g = 5, y = h + g + 1; return { pieces: [freePiece('p1', 'Delante', n(), 0, y, h + g), freePiece('p2', 'Derecha', n(), h + g, y, 0, 0, 90), freePiece('p3', 'Detrás', n(), 0, y, -h - g, 0, 180), freePiece('p4', 'Izquierda', n(), -h - g, y, 0, 0, -90), freePiece('p5', 'Encima', n(), 0, y + h + g, 0, -90), freePiece('p6', 'Debajo', n(), 0, 1, 0, 90)], seams: [['p1', 'b', 'p2', 'd'], ['p2', 'b', 'p3', 'd'], ['p3', 'b', 'p4', 'd'], ['p4', 'b', 'p1', 'd'], ['p5', 'c', 'p1', 'a'], ['p5', 'b', 'p2', 'a'], ['p5', 'a', 'p3', 'a'], ['p5', 'd', 'p4', 'a'], ['p6', 'a', 'p1', 'c'], ['p6', 'b', 'p2', 'c'], ['p6', 'c', 'p3', 'c'], ['p6', 'd', 'p4', 'c']] }; }],
  piramide: ['Pirámide', () => { const s = 42, h = 40, n = () => [N(0, -h / 2, S('b')), N(s / 2, h / 2, S('c')), N(-s / 2, h / 2, S('a'))], b = rect(s, s, { l: 'abcd'.split('').map(q => S(q)) }); return { pieces: [freePiece('p1', 'Cara 1', n(), 0, 22, 18, -25), freePiece('p2', 'Cara 2', n(), 18, 22, 0, -25, 90), freePiece('p3', 'Cara 3', n(), 0, 22, -18, -25, 180), freePiece('p4', 'Cara 4', n(), -18, 22, 0, -25, -90), freePiece('p5', 'Base', b, 0, 1, 0, 90)], seams: [['p1', 'b', 'p2', 'a'], ['p2', 'b', 'p3', 'a'], ['p3', 'b', 'p4', 'a'], ['p4', 'b', 'p1', 'a'], ['p5', 'a', 'p1', 'c'], ['p5', 'b', 'p2', 'c'], ['p5', 'c', 'p3', 'c'], ['p5', 'd', 'p4', 'c']] }; }],
  vacio: ['Una pieza', () => ({ pieces: [freePiece('p1', 'Pieza 1', rect(50, 50, { l: [H(), H(), H(), H()] }), 0, 40, 0)], seams: [] })],
};
T.taller = {
  cat: 'Libre', name: 'Varias piezas cosidas', desc: 'Añade piezas, elige qué lados se cosen y móntalo', libre: 1, taller: 1,
  params: [P('relleno', 'Relleno', 15, 0, 100, { u: '%' }), P('grav', 'Peso', 30, 0, 100, { u: '%' }), P('forma', 'Mantener la forma', 15, 0, 100, { u: '%' }), SEL('obj', 'Colocar en', 'nada', { nada: 'Nada', maniqui: 'Maniquí', mesa: 'Mesa rectangular', mesaR: 'Mesa redonda', esfera: 'Bola' })],
  presets: [],
  build(p, d) {
    const f = d.free || FREE.cubo[1]();
    return { pieces: f.pieces.map(q => ({ ...q, nodes: q.nodes.map(n => ({ ...n })), inst: [p.obj === 'maniqui' ? envolver(q.T, tr(q.T)) : tr(q.T)] })), seams: f.seams.map(s => [s[0], 0, s[1], s[2], 0, s[3], s[4]]), obj: p.obj === 'nada' ? [] : p.obj === 'maniqui' ? [{ t: 'maniqui' }] : lugar(p).obj, sim: { pres: p.relleno * 55, grav: p.grav / 100, hold: (p.forma || 0) / 100 * .14, coser: p.obj !== 'maniqui' }, steps: ['Unir las piezas en el orden de las letras de las costuras.', 'Dejar una abertura para volver la labor.', 'Rematar los bordes libres.'] };
  },
};
export const PLANTILLAS = T;
export const CATS = ['Libre', 'Mesa', 'Cocina', 'Salón', 'Dormitorio', 'Infantil', 'Bolsas', 'Fundas', 'Moda', 'Navidad', 'Exterior', 'Volumen'];
export const paramsOf = (t, p) => { const q = T[t].params; return typeof q === 'function' ? q(p) : q; };
export function defaults(t) { let p = {}; for (let i = 0; i < 2; i++) for (const q of paramsOf(t, p)) if (!(q.k in p)) p[q.k] = q.v; return p; }
