// Tela simulada (dinámica basada en posiciones con pasos cortos). Unidades: cm y segundos.
import { clamp } from './geo.js';

export const TEJIDOS = {
  algodon: { n: 'Algodón', bend: 60, g: 140, r: .82, sheen: .25 }, lino: { n: 'Lino', bend: 26, g: 200, r: .9, sheen: .2 }, loneta: { n: 'Loneta', bend: 7, g: 280, r: .92, sheen: .15 },
  saten: { n: 'Satén', bend: 260, g: 110, r: .36, sheen: .8 }, gasa: { n: 'Visillo o gasa', bend: 420, g: 60, r: .75, sheen: .3, op: .62 }, terciopelo: { n: 'Terciopelo', bend: 38, g: 320, r: 1, sheen: 1 },
  rizo: { n: 'Rizo', bend: 30, g: 400, r: 1, sheen: .6 }, hule: { n: 'Hule', bend: 2.5, g: 300, r: .28, sheen: 0 },
};

// distancia con signo y normal a cada objeto
function sdBox(o, x, y, z, n) {
  const px = x - o.c[0], py = y - o.c[1], pz = z - o.c[2], r = o.r, ax = Math.abs(px) - o.h[0] + r, ay = Math.abs(py) - o.h[1] + r, az = Math.abs(pz) - o.h[2] + r;
  const mx = Math.max(ax, 0), my = Math.max(ay, 0), mz = Math.max(az, 0), l = Math.hypot(mx, my, mz);
  if (l > 1e-9) { n[0] = mx / l * Math.sign(px); n[1] = my / l * Math.sign(py); n[2] = mz / l * Math.sign(pz); return l - r; }
  const m = Math.max(ax, ay, az); n[0] = n[1] = n[2] = 0; if (m === ay) n[1] = Math.sign(py) || 1; else if (m === ax) n[0] = Math.sign(px) || 1; else n[2] = Math.sign(pz) || 1; return m - r;
}
function sdCyl(o, x, y, z, n) {
  const px = x - o.c[0], py = y - o.c[1], pz = z - o.c[2], q = Math.hypot(px / o.rx, pz / o.rz) || 1e-9; let gx = px / o.rx / o.rx, gz = pz / o.rz / o.rz; const gl = Math.hypot(gx, gz) || 1; gx /= gl; gz /= gl;
  const dr = o.rx === o.rz ? (q - 1) * o.rx : (q - 1) * q / gl, a = dr + o.r, b = Math.abs(py) - o.h + o.r, ma = Math.max(a, 0), mb = Math.max(b, 0), l = Math.hypot(ma, mb), s = Math.sign(py) || 1;
  if (l > 1e-9) { n[0] = gx * ma / l; n[1] = s * mb / l; n[2] = gz * ma / l; return l - o.r; }
  if (a > b) { n[0] = gx; n[1] = 0; n[2] = gz; return a - o.r; } n[0] = 0; n[1] = s; n[2] = 0; return b - o.r;
}
function sdBall(o, x, y, z, n) { const p = [x - o.c[0], y - o.c[1], z - o.c[2]], q = Math.hypot(p[0] / o.R[0], p[1] / o.R[1], p[2] / o.R[2]) || 1e-9; let gx = p[0] / o.R[0] ** 2, gy = p[1] / o.R[1] ** 2, gz = p[2] / o.R[2] ** 2; const l = Math.hypot(gx, gy, gz) || 1e-9; n[0] = gx / l; n[1] = gy / l; n[2] = gz / l; return (q - 1) * q / l; }
function sdCap(o, x, y, z, n) { const d = [o.b[0] - o.a[0], o.b[1] - o.a[1], o.b[2] - o.a[2]], t = clamp(((x - o.a[0]) * d[0] + (y - o.a[1]) * d[1] + (z - o.a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), 0, 1), a = x - o.a[0] - d[0] * t, b = y - o.a[1] - d[1] * t, c = z - o.a[2] - d[2] * t, l = Math.hypot(a, b, c) || 1e-9; n[0] = a / l; n[1] = b / l; n[2] = c / l; return l - (o.r + (o.r2 - o.r) * t); }
function sdBar(o, x, y, z, n) { const px = clamp(x, -o.L / 2, o.L / 2), a = x - px, b = y - o.y, c = z, l = Math.hypot(a, b, c) || 1e-9; n[0] = a / l; n[1] = b / l; n[2] = c / l; return l - o.R; }

export function colliders(obj, sim) {
  const o = [], box = (x, y, z, a, b, c, r) => o.push({ f: sdBox, c: [x, y, z], h: [a, b, c], r }), cyl = (y, h, rx, rz, r) => o.push({ f: sdCyl, c: [0, y, 0], h, rx, rz, r }), ball = (x, y, z, a, b, c) => o.push({ f: sdBall, c: [x, y, z], R: [a, b, c] });
  for (const q of obj) switch (q.t) {
    case 'mesa': box(0, q.H - 6, 0, q.L / 2, 6, q.W / 2, .8); break;
    case 'mesaR': cyl(q.H - 6, 6, q.D / 2, q.D / 2, .8); break;
    case 'mesaO': cyl(q.H - 6, 6, q.L / 2, q.W / 2, .8); break;
    case 'cama': box(0, q.y + q.G / 2, 0, q.W / 2, q.G / 2, q.L / 2, 3.5); box(0, q.y / 2, 0, q.W / 2 - 9, q.y / 2, q.L / 2 - 9, 1); break;
    case 'bol': o.push({ f: sdCyl, c: [0, q.y + q.H - 2, 0], h: 2, rx: q.D / 2, rz: q.D / 2, r: .5 }, { f: sdBall, c: [0, q.y + q.H * .45, 0], R: [q.D * .42, q.H * .5, q.D * .42] }); break;
    case 'esfera': ball(0, q.y, 0, q.R, q.R, q.R); break;
    case 'barra': o.push({ f: sdBar, L: q.L, y: q.y, R: q.R }); break;
    case 'busto': ball(0, 124, 0, 18, 17, 12.5); cyl(106, 14, 13.5, 10, 2); ball(0, 90, 0, 18.5, 17, 13.5); cyl(147, 6, 5.4, 4.6, 1); ball(0, 133, 0, 16.8, 10.5, 12); break;
    case 'maniqui': ball(0, 124, 0, 17, 17, 12); cyl(108, 14, 13, 9.3, 2); ball(0, 92, 0, 17.6, 15, 12.6); cyl(147, 6, 5, 4.2, 1); ball(0, 132, 0, 14.6, 9.5, 8.6); for (const s of [-1, 1]) o.push({ f: sdCap, a: [s * 18.8, 127, 0], b: [s * 26.8, 78, 3], r: 3.8, r2: 2.3 }, { f: sdCap, a: [s * 9.4, 84, 0], b: [s * 10, 8, 0], r: 7.4, r2: 3.6 }); break;
    case 'silla': box(0, (q.top + 20) / 2, 0, q.W / 2, (q.top - 20) / 2, q.D / 2, .7); break;
  }
  return o;
}

export class Sim {
  constructor(m, W, tej, old) {
    this.m = m; this.W = W; const n = W.NP, s = this.s = { pres: 0, hold: 0, grav: 1, ...m.sim };
    this.n = n; this.x = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.p = new Float32Array(n * 3); this.w = new Float32Array(n).fill(1); this.goal = new Float32Array(n * 3); this.nrm = new Float32Array(n * 3);
    const cnt = new Uint16Array(n), x = this.x, g = this.goal;
    for (const I of W.insts) I.M.P.forEach((q, i) => { const p = I.pl(q[0], q[1]), k = I.map[i]; g[k * 3] += p[0]; g[k * 3 + 1] += p[1]; g[k * 3 + 2] += p[2]; cnt[k]++; });
    for (let i = 0; i < n; i++) { g[i * 3] /= cnt[i]; g[i * 3 + 1] /= cnt[i]; g[i * 3 + 2] /= cnt[i]; } x.set(g);
    if (!old && !s.hold) for (let i = 0; i < n * 3; i++) x[i] += (Math.sin(i * 12.9898) * 43758.5453 % 1) * .06;
    if (old) this.inherit(old, cnt);
    this.cons(tej); this.cols = colliders(m.obj, s); this.mar = .34 * W.h + .12;
    for (const I of W.insts) { const N = I.q.nodes; N.forEach((q, i) => { if (q.pin) this.pin(I.map[I.M.edge[i][0]]); if (q.pinE) for (const e of I.M.edge[i]) this.pin(I.map[e]); }); }
    if (s.colg) { const I = W.insts[0]; I.M.P.forEach((q, i) => { if (Math.hypot(...q) < 1.3 * W.h) this.pin(I.map[i]); }); }
    // caras con relleno: sentido de la normal hacia fuera
    const c = [0, 0, 0]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) c[k] += g[i * 3 + k] / n;
    for (const I of W.insts) { let a = 0; const t = I.M.tri; for (let i = 0; i < t.length; i += 3) { const [A, B, C] = [I.map[t[i]] * 3, I.map[t[i + 1]] * 3, I.map[t[i + 2]] * 3], u = [g[B] - g[A], g[B + 1] - g[A + 1], g[B + 2] - g[A + 2]], v = [g[C] - g[A], g[C + 1] - g[A + 1], g[C + 2] - g[A + 2]]; a += (u[1] * v[2] - u[2] * v[1]) * (g[A] - c[0]) + (u[2] * v[0] - u[0] * v[2]) * (g[A + 1] - c[1]) + (u[0] * v[1] - u[1] * v[0]) * (g[A + 2] - c[2]); } I.out = a >= 0 ? 1 : -1; }
    if (s.pres) { const T = []; for (const I of W.insts) { const t = I.M.tri, P = I.M.P, f = I.q.pmask; for (let i = 0; i < t.length; i += 3) { if (f && !f((P[t[i]][0] + P[t[i + 1]][0] + P[t[i + 2]][0]) / 3)) continue; const a = I.map[t[i]], b = I.map[t[i + 1]], d = I.map[t[i + 2]]; I.out > 0 ? T.push(a, b, d) : T.push(a, d, b); } } this.pt = Int32Array.from(T); }
    this.t = 0; this.still = 0; this.awake = true; this.grab = null;
  }
  pin(i) { this.w[i] = 0; const x = this.x, g = this.goal; x[i * 3] = g[i * 3]; x[i * 3 + 1] = g[i * 3 + 1]; x[i * 3 + 2] = g[i * 3 + 2]; }
  inherit(o, cnt) {
    const S = new Float32Array(this.n * 3), c = new Uint16Array(this.n);
    for (const I of this.W.insts) { const J = o.W.insts.find(q => q.q.id === I.q.id && q.i === I.i); if (!J) continue; I.M.P.forEach((q, i) => { const h = J.loc(q[0], q[1]), k = I.map[i]; if (!h) return; for (let a = 0; a < 3; a++) { const j = J.map[J.M.tri[h.t + a]] * 3, w = h.w[a]; S[k * 3] += o.x[j] * w; S[k * 3 + 1] += o.x[j + 1] * w; S[k * 3 + 2] += o.x[j + 2] * w; } c[k]++; }); }
    for (let i = 0; i < this.n; i++) if (c[i]) for (let k = 0; k < 3; k++) { const v = S[i * 3 + k] / c[i]; if (isFinite(v)) this.x[i * 3 + k] = v; }
  }
  cons(tej) {
    const E = new Map(), K = 1 << 20, B = [], OP = new Map(), h = this.W.h;
    const put = (a, b, l, el) => { const k = a < b ? a * K + b : b * K + a, o = E.get(k); if (!o) E.set(k, [a, b, l, el]); else if (l < o[2]) { o[2] = l; o[3] ||= el; } };
    for (const I of this.W.insts) {
      const { P, tri, edge } = I.M, m = I.map, D = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]), loc = new Map(), bd = new Map();
      edge.forEach((e, i) => { const el = I.q.nodes[i].el; if (el) for (let j = 1; j < e.length; j++) bd.set(Math.min(e[j], e[j - 1]) * K + Math.max(e[j], e[j - 1]), el); });
      for (let i = 0; i < tri.length; i += 3) for (let j = 0; j < 3; j++) {
        const a = tri[i + j], b = tri[i + (j + 1) % 3], c = tri[i + (j + 2) % 3], k = Math.min(a, b) * K + Math.max(a, b), el = bd.get(k);
        if (m[a] !== m[b]) put(m[a], m[b], D(a, b) * (el || 1), el ? 1 : 0);
        const o = loc.get(k); if (o === undefined) loc.set(k, c); else if (m[o] !== m[c]) B.push(m[o], m[c], D(o, c));
      }
    }
    const e = [...E.values()], n = e.length; let sd = 7; for (let i = n - 1; i > 0; i--) { sd = (sd * 16807) % 2147483647; const j = sd % (i + 1); [e[i], e[j]] = [e[j], e[i]]; }
    this.ci = new Int32Array(n * 2); this.cl = new Float32Array(n); this.cs = new Float32Array(n); e.forEach((q, i) => { this.ci[i * 2] = q[0]; this.ci[i * 2 + 1] = q[1]; this.cl[i] = q[2]; this.cs[i] = q[3] ? 1.2 : 0; });
    const nb = B.length / 3; this.bi = new Int32Array(nb * 2); this.bl = new Float32Array(nb); for (let i = 0; i < nb; i++) { this.bi[i * 2] = B[i * 3]; this.bi[i * 2 + 1] = B[i * 3 + 1]; this.bl[i] = B[i * 3 + 2]; }
    this.bend = tej.bend * (h / 3) ** 1.5 + .5;
  }
  wake() { this.awake = true; this.still = 0; }
  step(sub = 11) {
    const { x, v, p, w, n, ci, cl, cs, bi, bl, cols, goal, s, nrm } = this, dt = 1 / 60 / sub, G = -981 * s.grav, N = [0, 0, 0], M = this.mar, nc = cl.length, nb = bl.length, k2 = this.bend, hold = s.hold * Math.min(1, 11 / sub) * .25, gr = this.grab;
    const damp = this.t < 70 ? .9985 : this.t < 200 ? .996 : .985, vmax = 420;
    for (let q = 0; q < sub; q++) {
      if (s.pres && q % 3 === 0) this.normals();
      const pr = s.pres * Math.min(1, this.t / 25);
      for (let i = 0, j = 0; i < n; i++, j += 3) {
        p[j] = x[j]; p[j + 1] = x[j + 1]; p[j + 2] = x[j + 2]; if (!w[i]) continue;
        v[j + 1] += G * dt; if (pr) { v[j] += nrm[j] * pr * dt; v[j + 1] += nrm[j + 1] * pr * dt; v[j + 2] += nrm[j + 2] * pr * dt; }
        const l = Math.hypot(v[j], v[j + 1], v[j + 2]); if (l > vmax) { const k = vmax / l; v[j] *= k; v[j + 1] *= k; v[j + 2] *= k; }
        x[j] += v[j] * dt; x[j + 1] += v[j + 1] * dt; x[j + 2] += v[j + 2] * dt;
      }
      for (let c = 0; c < nc; c++) {
        const a = ci[c * 2], b = ci[c * 2 + 1], wa = w[a], wb = w[b], W = wa + wb; if (!W) continue; const i = a * 3, j = b * 3, dx = x[i] - x[j], dy = x[i + 1] - x[j + 1], dz = x[i + 2] - x[j + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, k = (l - cl[c]) / l / (W + cs[c]);
        x[i] -= dx * k * wa; x[i + 1] -= dy * k * wa; x[i + 2] -= dz * k * wa; x[j] += dx * k * wb; x[j + 1] += dy * k * wb; x[j + 2] += dz * k * wb;
      }
      for (let c = 0; c < nb; c++) {
        const a = bi[c * 2], b = bi[c * 2 + 1], wa = w[a], wb = w[b]; if (!(wa + wb)) continue; const i = a * 3, j = b * 3, dx = x[i] - x[j], dy = x[i + 1] - x[j + 1], dz = x[i + 2] - x[j + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, k = (l - bl[c]) / l / (wa + wb + k2);
        x[i] -= dx * k * wa; x[i + 1] -= dy * k * wa; x[i + 2] -= dz * k * wa; x[j] += dx * k * wb; x[j + 1] += dy * k * wb; x[j + 2] += dz * k * wb;
      }
      if (hold) for (let i = 0; i < n * 3; i++) x[i] += (goal[i] - x[i]) * hold;
      if (gr) for (const [i, ox, oy, oz] of gr.pts) { const j = i * 3; if (!w[i]) continue; x[j] += (gr.x + ox - x[j]) * .25; x[j + 1] += (gr.y + oy - x[j + 1]) * .25; x[j + 2] += (gr.z + oz - x[j + 2]) * .25; }
      for (let i = 0, j = 0; i < n; i++, j += 3) {
        if (!w[i]) continue; let fr = 0;
        if (x[j + 1] < .3) { x[j + 1] = .3; fr = .6; }
        for (const o of cols) { const d = o.f(o, x[j], x[j + 1], x[j + 2], N) - M; if (d < 0) { x[j] -= N[0] * d; x[j + 1] -= N[1] * d; x[j + 2] -= N[2] * d; const tx = x[j] - p[j], ty = x[j + 1] - p[j + 1], tz = x[j + 2] - p[j + 2], dn = tx * N[0] + ty * N[1] + tz * N[2]; const k = .45; x[j] -= (tx - N[0] * dn) * k; x[j + 1] -= (ty - N[1] * dn) * k; x[j + 2] -= (tz - N[2] * dn) * k; } }
        if (fr) { x[j] -= (x[j] - p[j]) * fr; x[j + 2] -= (x[j + 2] - p[j + 2]) * fr; }
      }
      const f = damp / dt; for (let i = 0; i < n * 3; i++) v[i] = (x[i] - p[i]) * f;
    }
    if (s.coser) this.quieto();
    let e = 0; for (let i = 0; i < n * 3; i++) e += v[i] * v[i]; this.e = Math.sqrt(e / n); this.t++;
    if (!isFinite(e)) { x.set(goal); v.fill(0); this.t = 0; }
    if (this.e < 1.1 && !gr) this.still++; else this.still = 0;
    if (this.still > 25 || this.t > 900 && !gr) { this.awake = false; v.fill(0); }
  }
  quieto() {                                // quita el giro de conjunto para que la pieza cosida no ruede
    const { x, v, n } = this, c = [0, 0, 0], L = [0, 0, 0]; let xx = 0, yy = 0, zz = 0; for (let i = 0; i < n * 3; i++) c[i % 3] += x[i] / n;
    for (let j = 0; j < n * 3; j += 3) { const a = x[j] - c[0], b = x[j + 1] - c[1], d = x[j + 2] - c[2]; L[0] += b * v[j + 2] - d * v[j + 1]; L[1] += d * v[j] - a * v[j + 2]; L[2] += a * v[j + 1] - b * v[j]; xx += b * b + d * d; yy += a * a + d * d; zz += a * a + b * b; }
    const w = [L[0] / (xx || 1), L[1] / (yy || 1), L[2] / (zz || 1)]; for (let j = 0; j < n * 3; j += 3) { const a = x[j] - c[0], b = x[j + 1] - c[1], d = x[j + 2] - c[2]; v[j] -= w[1] * d - w[2] * b; v[j + 1] -= w[2] * a - w[0] * d; v[j + 2] -= w[0] * b - w[1] * a; }
  }
  normals() {
    const { x, nrm: N, pt: T } = this; N.fill(0);
    for (let i = 0; i < T.length; i += 3) { const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3, ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], vx = x[c] - x[a], vy = x[c + 1] - x[a + 1], vz = x[c + 2] - x[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const j of [a, b, c]) { N[j] += nx; N[j + 1] += ny; N[j + 2] += nz; } }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  }
}
