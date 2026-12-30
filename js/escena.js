// Vista 3D: objetos, tela, cámara y edición directa sobre la tela.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { bound, hpos, hnor, num, chip, knob, dot, SEAMC } from './comun.js';
import { letter } from './modelo.js';
import { paint } from './telas.js';
import { TEJIDOS } from './sim.js';
import { inside, clamp } from './geo.js';

export const FONDOS = { lila: ['Lila', '#d3c3e6'], crema: ['Crema', '#f2ddcf'], salvia: ['Salvia', '#b9c4a6'], arcilla: ['Arcilla', '#dd937a'], menta: ['Agua', '#8fc3c4'], piedra: ['Blanco', '#e9eaec'], rosa: ['Rosa', '#eeb6bd'], noche: ['Noche', '#262b40'] };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export class Escena {
  constructor(el, ov, app) {
    this.el = el; this.ov = ov; this.app = app; this.g = ov.getContext('2d');
    const r = this.r = new THREE.WebGLRenderer({ canvas: el, antialias: true, preserveDrawingBuffer: true }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.16; r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    const s = this.s = new THREE.Scene(); s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), .04).texture; s.environmentIntensity = .42;
    const c = this.c = new THREE.PerspectiveCamera(32, 1, 4, 8000); c.position.set(240, 220, 330);
    this.sun = new THREE.DirectionalLight(0xfff1df, 2.35); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = 1.2; this.sun.shadow.radius = 5; s.add(this.sun, this.sun.target);
    const f2 = new THREE.DirectionalLight(0xcfe0ff, .5); f2.position.set(-300, 200, -200); s.add(f2, new THREE.HemisphereLight(0xffffff, 0xd9c8e8, .55));
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(6000, 64), new THREE.ShadowMaterial({ opacity: .3 })); this.floor.rotation.x = -Math.PI / 2; this.floor.receiveShadow = true; s.add(this.floor);
    this.obj = new THREE.Group(); this.cloth = new THREE.Group(); s.add(this.obj, this.cloth);
    const o = this.o = new OrbitControls(c, ov); o.enableDamping = true; o.dampingFactor = .12; o.maxPolarAngle = Math.PI * .56; o.minDistance = 25; o.maxDistance = 1800; o.addEventListener('change', () => this.dirty = true); o.addEventListener('start', () => this.mano = true);
    this.weave = tex(weave(), 1); this.wood = tex(wood('#b98352', '#8a5a34'), 1, true); this.ray = new THREE.Raycaster(); this.dirty = true; this.letras = false;
    this.tc = new TransformControls(c, ov); this.tc.setSize(.8); this.ghost = new THREE.Object3D(); s.add(this.ghost, this.tc.getHelper()); this.tc.enabled = false; this.tc.getHelper().visible = false;
    this.tc.addEventListener('dragging-changed', e => { o.enabled = !e.value; e.value ? app.begin() : app.end(); }); this.tc.addEventListener('objectChange', () => app.moveFree(this.ghost)); this.tc.addEventListener('change', () => this.dirty = true);
    ov.addEventListener('pointerdown', e => this.down(e), true); ov.addEventListener('pointermove', e => this.move(e)); addEventListener('pointerup', e => this.up(e)); addEventListener('pointercancel', e => this.up(e)); ov.addEventListener('dblclick', e => this.dbl(e));
    ov.addEventListener('pointerleave', () => { if (!this.drag) { app.hover(null); this.hot = null; this.dirty = true; } });
    new ResizeObserver(() => this.size()).observe(ov); this.size(); this.fondo('lila');
    const loop = () => { this.frame(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }
  size() { const w = this.ov.clientWidth || 10, h = this.ov.clientHeight || 10, d = Math.min(devicePixelRatio || 1, 2); this.r.setSize(w, h, false); this.ov.width = w * d; this.ov.height = h * d; this.dpr = d; this.c.aspect = w / h; this.c.updateProjectionMatrix(); this.w = w; this.h = h; this.dirty = true; if (this.box) this.fit(false); }
  fondo(k) { const c = new THREE.Color((FONDOS[k] || FONDOS.lila)[1]), n = document.createElement('canvas'); n.width = 4; n.height = 256; const g = n.getContext('2d'), G = g.createLinearGradient(0, 0, 0, 256), l = c.clone().lerp(new THREE.Color('#ffffff'), k === 'noche' ? .1 : .45); G.addColorStop(0, '#' + l.getHexString()); G.addColorStop(.55, '#' + c.getHexString()); G.addColorStop(1, '#' + c.clone().multiplyScalar(.93).getHexString()); g.fillStyle = G; g.fillRect(0, 0, 4, 256); this.s.background?.dispose?.(); this.s.background = tex(n, 1, true); this.floor.material.color.set(k === 'noche' ? '#05060d' : '#2a1638').lerp(c.clone().multiplyScalar(.2), .5); this.dirty = true; }
  // ---------- objetos ----------
  objects(m, mar) {
    const G = this.obj; G.traverse(o => o.geometry?.dispose()); G.clear(); const g = mar * .2, W = this.wood, M = (c, r = .8, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...x }), wd = M('#ffffff', .55, { map: W }), wh = M('#f4f0ea', .6), mt = M('#3b3a3d', .4, { metalness: .7 }), ce = M('#f7f5f0', .25);
    const add = (geo, mat, x, y, z) => { const q = new THREE.Mesh(geo, mat); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; G.add(q); return q; }, B = (a, b, c, r = .6) => rbox(a, b, c, r), C = (r1, r2, h, n = 64) => new THREE.CylinderGeometry(r1, r2, h, n), L = p => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0], q[1])), 64);
    for (const o of m.obj) switch (o.t) {
      case 'mesa': { add(B(o.L + 2 * g, 3.5 + g, o.W + 2 * g, 2), wd, 0, o.H - 1.75 + g / 2, 0); add(B(o.L - 8, 7, o.W - 8), wd, 0, o.H - 6.5, 0); for (const i of [-1, 1]) for (const j of [-1, 1]) add(C(3, 2, o.H - 4, 20), wd, i * (o.L / 2 - 7), (o.H - 4) / 2, j * (o.W / 2 - 7)); break; }
      case 'mesaR': { add(C(o.D / 2 + g, o.D / 2 + g - .4, 3.5 + g), wd, 0, o.H - 1.75 + g / 2, 0); add(C(3.2, 4, o.H - 4), wd, 0, (o.H - 4) / 2, 0); add(L([[0, 4], [5, 4], [o.D * .22, 1.6], [o.D * .24, 0], [0, 0]]), wd, 0, 0, 0); break; }
      case 'mesaO': { const t = add(C(1, 1, 3.5 + g), wd, 0, o.H - 1.75 + g / 2, 0); t.scale.set(o.L / 2 + g, 1, o.W / 2 + g); for (const i of [-1, 1]) for (const j of [-1, 1]) add(C(3, 2, o.H - 4, 20), wd, i * o.L * .3, (o.H - 4) / 2, j * o.W * .26); break; }
      case 'cama': { add(B(o.W + 2 * g, o.G + g, o.L + 2 * g, 4), wh, 0, o.y + o.G / 2 + g / 2, 0); add(B(o.W - 4, o.y - 8, o.L - 4), wd, 0, 8 + (o.y - 8) / 2, 0); for (const i of [-1, 1]) for (const j of [-1, 1]) add(C(3, 2, 8, 16), wd, i * (o.W / 2 - 9), 4, j * (o.L / 2 - 9)); add(B(o.W + 6, 62 + o.G * .6, 5, 2), wd, 0, (62 + o.G * .6) / 2 + 8, -o.L / 2 - 6); break; }
      case 'bol': { const r = o.D / 2 - .2, p = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI / 2; p.push([Math.max(r * .3, r * Math.sin(a) ** .8), o.H * (1 - Math.cos(a)) + (i ? .8 : 0)]); } add(L([[0, 0], ...p, [r - .3, o.H - .7], [r - 1, o.H - .7], [r * .86, o.H * .55], [0, 2]]), M('#2f6f8a', .25), 0, o.y + .1, 0).material.side = THREE.DoubleSide; break; }
      case 'esfera': add(new THREE.SphereGeometry(o.R + g, 48, 32), ce, 0, o.y, 0); add(C(1.4, 1.4, o.y), mt, 0, o.y / 2, 0); add(C(16, 17, 1.6), mt, 0, .8, 0); break;
      case 'barra': { const b = add(C(o.R, o.R, o.L, 24), mt, 0, o.y, 0); b.rotation.z = Math.PI / 2; for (const i of [-1, 1]) { add(new THREE.SphereGeometry(o.R * 1.8, 24, 16), mt, i * o.L / 2, o.y, 0); } break; }
      case 'gancho': { add(C(.35, .35, 30, 12), mt, 0, o.y + 16, 0); add(new THREE.SphereGeometry(1, 24, 16), mt, 0, o.y + .6, 0); break; }
      case 'cuerda': { const p = []; for (let i = 0; i <= 80; i++) { const x = (i / 80 - .5) * o.n * o.st * 1.12; p.push(V(x, o.sag(x) + .3, 0)); } G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 120, .5, 8), M('#f4efe6', .9))); break; }
      case 'silla': { add(B(o.W, o.top - 46, o.D, .8), wd, 0, 46 + (o.top - 46) / 2 - .4, 0); add(B(o.W + 2, 3.5, 40), wd, 0, 44, 18); for (const i of [-1, 1]) for (const z of [0, 35]) add(C(1.8, 1.4, 43, 16), wd, i * (o.W / 2 - 2), 21.5, z); break; }
      case 'busto': { const t = M('#e9dfd0', .95); const b = add(L([[0, 76], [15, 76], [18.2, 84], [18, 92], [14.5, 102], [13.6, 107], [15.5, 115], [17.8, 124], [17.2, 132], [15.5, 138], [9, 143], [5.6, 146], [5.2, 152], [0, 153]]), t, 0, 0, 0); b.scale.z = .72; add(C(1.4, 1.4, 76), mt, 0, 38, 0); add(L([[0, 5], [3, 5], [17, 2], [18, 0], [0, 0]]), wd, 0, 0, 0); break; }
      case 'brazo': { const t = M('#e9dfd0', .95), T0 = o.top, r = o.r, X = -(16.5 + r), dy = T0 - 134, pts = [[0, T0 - 50], [2.4, T0 - 49.5], [2.7, T0 - 44], [r * .72, T0 - 33], [r * .78, T0 - 27], [r * .92, T0 - 14], [r, T0 - 5], [r * .98, T0], [r * .8, T0 + 3.4], [0, T0 + 5]]; add(new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(q => new THREE.Vector2(...q))).getPoints(60), 48), t, 0, 0, 0); const h = add(new THREE.SphereGeometry(1, 32, 24), t, .3, T0 - 57, 0); h.scale.set(2.1, 9, 4.2); const k = add(new THREE.CapsuleGeometry(1.15, 5, 8, 16), t, .3, T0 - 55, 4); k.rotation.x = .42; const b = add(L([[0, 76], [15, 76], [18.2, 84], [18, 92], [14.5, 102], [13.6, 107], [15.5, 115], [17.8, 124], [17.2, 132], [15.5, 138], [9, 143], [5.6, 146], [5.2, 152], [0, 153]]), t, X, dy, 0); b.scale.z = .72; add(C(1.4, 1.4, 76 + dy), mt, X, (76 + dy) / 2, 0); add(L([[0, 5], [3, 5], [17, 2], [18, 0], [0, 0]]), wd, X, 0, 0); break; }
      case 'maniqui': { const t = M('#ece2d4', .95), sp = (q, n = 60) => new THREE.LatheGeometry(new THREE.SplineCurve(q.map(v => new THREE.Vector2(...v))).getPoints(n), 48); const b = add(sp([[0, 82], [13, 83], [17.4, 90], [17, 98], [13.2, 107], [14.6, 115], [16.6, 123], [15.8, 130], [13.2, 135.4], [7.4, 140], [4.9, 143.6], [4.7, 151], [4.6, 153], [0, 153.4]]), t, 0, 0, 0); b.scale.z = .72; const h = add(new THREE.SphereGeometry(1, 40, 28), t, 0, 164, .6); h.scale.set(7.4, 10.8, 8.8); add(C(4.4, 4.8, 8, 32), t, 0, 153, 0);
        for (const s of [-1, 1]) { const g = new THREE.Group(), A = (geo, y) => { const m = new THREE.Mesh(geo, t); m.position.y = y; m.castShadow = m.receiveShadow = true; g.add(m); return m; }; A(sp([[0, -56], [2.3, -55], [2.5, -50], [3.5, -36], [3.2, -28], [3.6, -14], [3.9, -4], [3.7, 1.5], [2.4, 4.4], [0, 5.2]]), 0); const m = A(new THREE.SphereGeometry(1, 24, 18), -62); m.scale.set(1.7, 8, 3.6); g.position.set(s * 18.4, 130, 0); g.rotation.set(-.05, 0, s * .16); G.add(g); add(sp([[0, 5], [3.2, 5.4], [3.3, 12], [4.7, 30], [4.4, 42], [5, 50], [7.4, 74], [8, 86], [6, 92], [0, 93]]), t, s * 9.4, 0, 0); const f = add(new THREE.SphereGeometry(1, 28, 18), t, s * 9.8, 3.2, 4); f.scale.set(3.9, 3.2, 11); } add(C(24, 25, 1.4), wd, 0, .1, 3); break; }
      case 'plato': { const q = add(L([[0, 0], [7, 0], [8, .5], [12.6, 1.9], [12.9, 2.3], [12.4, 2.3], [8, 1.1], [0, .9]]), ce, o.x, o.y + .15, o.z); q.material.side = THREE.DoubleSide; q.material.color.set('#e6e3dc'); const w = add(new THREE.TorusGeometry(12.65, .22, 8, 72), M('#2f6f8a', .3), o.x, o.y + 2.42, o.z), v = add(new THREE.TorusGeometry(7.4, .1, 6, 64), M('#2f6f8a', .3), o.x, o.y + .98, o.z); w.rotation.x = v.rotation.x = Math.PI / 2; break; }
      case 'cubierto': { const q = o.k === 'tenedor'; add(B(1, .25, 13, .2), M('#c9ccd2', .25, { metalness: .9 }), o.x, o.y + .3, o.z + 4); if (q) { add(B(2.2, .25, 2.4, .2), M('#c9ccd2', .25, { metalness: .9 }), o.x, o.y + .3, o.z - 3.4); for (const i of [-.8, 0, .8]) add(B(.35, .22, 4.4, .1), M('#c9ccd2', .25, { metalness: .9 }), o.x + i, o.y + .3, o.z - 6.4); } else add(B(1.7, .2, 10, .1), M('#d4d7dc', .2, { metalness: .9 }), o.x + .2, o.y + .3, o.z - 6.6); break; }
      case 'arbol': { add(C(4, 4.6, 24, 24), wd, 0, 12, 0); const gr = M('#3f6b4c', .95); for (const [y, r, h] of [[46, 40, 56], [78, 31, 50], [108, 21, 42]]) add(new THREE.ConeGeometry(r, h, 40), gr, 0, y + 6, 0); add(new THREE.SphereGeometry(3.2, 24, 16), M('#e0b04a', .3, { metalness: .5 }), 0, 137, 0); break; }
      case 'poste': add(C(3, 3.4, o.h, 24), wd, o.x, o.h / 2, o.z); break;
      case 'lampara': { add(C(.9, .9, o.top, 16), mt, 0, o.top / 2, 0); add(C(11, 12, 2), mt, 0, 1, 0); const b = add(new THREE.SphereGeometry(4, 24, 16), M('#fff6dd', .5, { emissive: '#ffd98a', emissiveIntensity: 1.6 }), 0, (o.y + o.top) / 2, 0); b.castShadow = false; break; }
    }
    this.dirty = true;
  }
  // ---------- tela ----------
  setCloth(m, W, sim, d, live) {
    this.m = m; this.W = W; this.sim = sim; const K = this.cloth, old = K.children.slice(); K.clear();
    for (const I of W.insts) {
      const n = I.M.P.length, g = new THREE.BufferGeometry(), uv = new Float32Array(n * 2), b = I.q.bb; I.M.P.forEach((p, i) => { uv[i * 2] = (p[0] - b.x) / b.w; uv[i * 2 + 1] = 1 - (p[1] - b.y) / b.h; });
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(I.M.tri), 1));
      const key = I.q.id + '/' + I.i, p = old.find(o => o.userData.key === key); let mesh;
      if (p) { mesh = p; p.geometry.dispose(); p.geometry = g; old.splice(old.indexOf(p), 1); } else { mesh = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, normalMap: this.weave.clone(), normalScale: new THREE.Vector2(.35, .35) })); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.key = key; }
      mesh.userData.I = I; K.add(mesh);
    }
    for (const o of old) { o.geometry.dispose(); o.material.map?.dispose(); o.material.normalMap?.dispose(); o.material.dispose(); }
    this.setBands(m, d); this.setBot(m, d); this.repaint(d, live); this.update();
  }
  setBands(m, d) { (this.bands || []).forEach(b => { this.s.remove(b); b.geometry.dispose(); b.material.dispose(); }); this.bands = m.bands.map(q => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(49 * 2 * 3), 3)); const ix = []; for (let i = 0; i < 48; i++) ix.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); g.setIndex(ix); const b = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: new THREE.Color(d.fab[q.col || 'B'].c1).multiplyScalar(q.col ? .82 : 1), roughness: .85, side: THREE.DoubleSide })); b.castShadow = true; b.frustumCulled = false; b.userData = q; this.s.add(b); return b; }); }
  setBot(m, d) { (this.bot || []).forEach(b => this.s.remove(b)); this.bot = (m.botones || []).map(q => { const b = new THREE.Mesh(new THREE.CylinderGeometry(q.r, q.r * .92, .4, 24), new THREE.MeshStandardMaterial({ color: '#3a2c26', roughness: .35 })); b.castShadow = true; b.userData = q; this.s.add(b); return b; }); }
  repaint(d, live) {
    const cache = {};
    for (const o of this.cloth.children) {
      const I = o.userData.I, q = I.q, own = (d.ex || []).some(e => e.pid === q.id && !e.todas), key = q.id + (own ? '/' + I.i : ''); let c = cache[key];
      if (!c) { c = cache[key] = new THREE.CanvasTexture(paint(d, q, I.i, live ? 640 : 2048)); c.colorSpace = THREE.SRGBColorSpace; c.anisotropy = 8; c.userData = 0; }
      const f = d.fab[q.fab], t = TEJIDOS[f.tej] || TEJIDOS.algodon, M = o.material; if (M.map && M.map !== c) M.map.dispose(); M.map = c; M.roughness = t.r; M.sheen = t.sheen; M.sheenRoughness = .5; M.sheenColor.set('#ffffff').multiplyScalar(.5); M.transparent = !!t.op; M.opacity = t.op || 1; M.depthWrite = true; const k = f.tej === 'loneta' || f.tej === 'lino' ? 3.2 : f.tej === 'rizo' ? 4 : 2; M.normalMap.repeat.set(q.bb.w / k, q.bb.h / k); M.normalScale.setScalar(f.tej === 'saten' || f.tej === 'hule' ? .06 : f.tej === 'rizo' ? .9 : .32); M.needsUpdate = true;
    }
    for (const b of this.bands || []) b.material.color.set(d.fab[b.userData.col || 'B'].c1).multiplyScalar(b.userData.col ? .82 : 1); this.dirty = true;
  }
  update() {
    const x = this.sim.x;
    for (const o of this.cloth.children) {
      const I = o.userData.I, P = o.geometry.attributes.position.array, N = o.geometry.attributes.normal.array, m = I.map, T = I.M.tri; N.fill(0);
      for (let i = 0; i < m.length; i++) { const a = i * 3, b = m[i] * 3; P[a] = x[b]; P[a + 1] = x[b + 1]; P[a + 2] = x[b + 2]; }
      for (let i = 0; i < T.length; i += 3) { const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz; }
      const L = (I.q.layer || 0) * .28 * I.out; for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; if (L) { P[i] += N[i] * L; P[i + 1] += N[i + 1] * L; P[i + 2] += N[i + 2] * L; } }
      o.geometry.attributes.position.needsUpdate = o.geometry.attributes.normal.needsUpdate = true; o.geometry.boundingSphere = null; o.geometry.boundingBox = null;
    }
    for (const b of this.bands || []) {
      const q = b.userData; if (q.pts) { const z = q.pts.map(v => this.at(this.inst(v[0], v[1]), v[2], v[3])); if (z.some(v => !v)) continue; const P = b.geometry.attributes.position, n = z.length - 1; for (let i = 0; i <= 48; i++) { const u = i / 48 * n, k = Math.min(n - 1, Math.floor(u)), f = u - k, pt = z[k].p.clone().lerp(z[k + 1].p, f), y = z[k].jy.clone().normalize().multiplyScalar(q.w), nn = z[k].jx.clone().cross(z[k].jy).normalize(); if (nn.dot(V(pt.x, 0, pt.z)) < 0) nn.negate(); P.setXYZ(2 * i, pt.x + nn.x * .3, pt.y + nn.y * .3, pt.z + nn.z * .3); P.setXYZ(2 * i + 1, pt.x + y.x + nn.x * .8, pt.y + y.y + nn.y * .8, pt.z + y.z + nn.z * .8); } P.needsUpdate = true; b.geometry.computeVertexNormals(); continue; } const A = this.at(this.inst(q.a[0], q.a[1]), q.a[2], q.a[3]), B = this.at(this.inst(q.b[0], q.b[1]), q.b[2], q.b[3]); if (!A || !B) continue;
      const c = new THREE.CatmullRomCurve3([A.p, ...q.via.map(v => V(...v)), B.p], false, 'centripetal'), P = b.geometry.attributes.position, z = V(0, 0, 0); for (let i = 0; i <= 48; i++) { const p = c.getPoint(i / 48), t = c.getTangent(i / 48), r = q.n ? V(...q.n) : V(p.x, 0, p.z).normalize(), s = t.cross(r).normalize().multiplyScalar(q.w / 2), o = r.multiplyScalar(.35); P.setXYZ(2 * i, p.x + s.x + o.x, p.y + s.y, p.z + s.z + o.z); P.setXYZ(2 * i + 1, p.x - s.x + o.x, p.y - s.y, p.z - s.z + o.z); }
      P.needsUpdate = true; b.geometry.computeVertexNormals();
    }
    for (const b of this.bot || []) { const [a, i, x, y] = b.userData.p, A = this.at(this.inst(a, i), x, y); if (!A) continue; const n = A.jx.clone().cross(A.jy).normalize(); if (n.dot(V(A.p.x, 0, A.p.z)) < 0) n.negate(); b.position.copy(A.p).addScaledVector(n, .3); b.quaternion.setFromUnitVectors(V(0, 1, 0), n); }
    this.dirty = true;
  }
  inst(pid, i = 0) { return this.W?.insts.find(q => q.q.id === pid && q.i === i); }
  // punto de la tela -> posición 3D y ejes de la tela en ese punto
  at(I, x, y) {
    if (!I) return null; const h = I.loc(x, y); if (!h) return null; const T = I.M.tri, X = this.sim.x, P = I.M.P, a = T[h.t], b = T[h.t + 1], c = T[h.t + 2], v = k => V(X[I.map[k] * 3], X[I.map[k] * 3 + 1], X[I.map[k] * 3 + 2]), A = v(a), B = v(b), C = v(c), p = A.clone().multiplyScalar(h.w[0]).addScaledVector(B, h.w[1]).addScaledVector(C, h.w[2]);
    const u = B.sub(A), w = C.sub(A), u1 = P[b][0] - P[a][0], v1 = P[b][1] - P[a][1], u2 = P[c][0] - P[a][0], v2 = P[c][1] - P[a][1], D = u1 * v2 - u2 * v1 || 1e-9; return { p, jx: u.clone().multiplyScalar(v2 / D).addScaledVector(w, -v1 / D), jy: w.clone().multiplyScalar(u1 / D).addScaledVector(u, -u2 / D) };
  }
  scr(p) { const q = p.clone().project(this.c); return [(q.x + 1) / 2 * this.w, (1 - q.y) / 2 * this.h, q.z]; }
  bounds() { const b = new THREE.Box3(), x = this.sim.x, P = () => { for (let i = 0; i < x.length; i += 3) b.expandByPoint(V(x[i], x[i + 1], x[i + 2])); }; P(); for (const q of this.m.bands) for (const v of q.via || []) b.expandByPoint(V(...v)); const near = this.m.near || this.m.obj.some(q => q.t === 'bol'); if (near) return b.expandByScalar(near > 1 ? near : 9); this.obj.children.forEach(o => b.expandByObject(o)); return b; }
  fit(anim = true, reset) {
    if (!this.sim) return; if (reset) this.mano = false; const b = this.box = this.bounds(), c = b.getCenter(V(0, 0, 0)), s = b.getSize(V(0, 0, 0)), dir = reset ? V(...(this.m.cam || [.62, .5, .95])).normalize() : this.c.position.clone().sub(this.o.target).normalize();
    // encuadre: proyecta las esquinas de la caja
    const right = V(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(right), tv = Math.tan(this.c.fov * Math.PI / 360), th = tv * this.c.aspect; let D = 30; for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) { const v = V(i * s.x / 2, j * s.y / 2, k * s.z / 2), z = v.dot(dir); D = Math.max(D, Math.abs(v.dot(right)) / th * 1.07 + z, Math.abs(v.dot(up)) / tv * 1.24 + z); }
    this.go = { p: c.clone().addScaledVector(dir, D), t: c, k: anim ? 0 : 1 }; const R = Math.max(s.x, s.y, s.z) * .75 + 30, sc = this.sun.shadow.camera; sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 1; sc.far = R * 6; this.sun.position.copy(c).add(V(.55, 1.15, .5).normalize().multiplyScalar(R * 3)); this.sun.target.position.copy(c); sc.updateProjectionMatrix(); this.sun.shadow.normalBias = Math.max(.25, R / 220); this.dirty = true;
  }
  frame() {
    if (this.go) { const g = this.go; g.k = Math.min(1, g.k + .07); const e = g.k >= 1 ? 1 : .16; this.c.position.lerp(g.p, e); this.o.target.lerp(g.t, e); if (g.k >= 1) this.go = null; this.dirty = true; }
    this.o.update(); const s = this.sim;
    if (s?.awake && !this.frozen && !this.app.pausa) { const t0 = performance.now(); s.step(); if (performance.now() - t0 < 7 && s.awake && s.t < 60) s.step(); this.update(); if (!s.awake && !this.mano && !this.drag && this.box) { const b = this.bounds(), z = v => v.max.distanceTo(v.min), r = z(b) / z(this.box), d = b.getCenter(V(0, 0, 0)).distanceTo(this.box.getCenter(V(0, 0, 0))) / z(this.box); if (r < .7 || r > 1.25 || d > .16) this.fit(true); } }
    if (this.dirty) { this.dirty = false; this.r.render(this.s, this.c); this.over(); }
  }
  // ---------- tiradores ----------
  handles() {
    const { app, m } = this, o = []; if (!m || app.tool3 && !app.nt) return o; const mode = app.mode;
    if (mode === 'medidas') {
      const ks = new Set(m.h3.map(h => h.k)); m.h3.forEach((h, i) => o.push({ t: 'h3', k: h.k, idx: i, p: V(...h.at), dir: V(...h.dir) }));
      const near = []; for (const h of bound(m)) { if (ks.has(h.k) || m.err != null || m.sim.puesta) continue; const q = m.pieces.find(r => r.id === h.pid), I = this.inst(h.pid); if (!I) continue; const u = hpos(q, h), n = hnor(q, h), A = this.at(I, u[0] - n[0] * .4, u[1] - n[1] * .4); if (!A || near.some(z => z.distanceTo(A.p) < 5)) continue; near.push(A.p); o.push({ t: 'par', ...h, p: A.p, dir: A.jx.multiplyScalar(n[0]).add(A.jy.multiplyScalar(n[1])) }); }
    } else if (mode === 'puntos') for (const q of m.pieces) { const I = this.inst(q.id); if (!I) continue; q.nodes.forEach((n, i) => { const v = I.map[I.M.edge[i][0]] * 3, E = I.M.edge[i], w = I.map[E[E.length >> 1]] * 3, x = this.sim.x; o.push({ t: 'node', pid: q.id, i, p: V(x[v], x[v + 1], x[v + 2]) }); o.push({ t: 'edge', pid: q.id, i, p: V(x[w], x[w + 1], x[w + 2]) }); }); }
    return o;
  }
  hit(x, y) { let b = null, B = 17; for (const h of this.handles()) { const s = this.scr(h.p); if (s[2] > 1) continue; const d = Math.hypot(s[0] - x, s[1] - y) + (h.t === 'edge' ? 4 : 0); if (d < B) { B = d; b = h; } } return b; }
  pick(x, y) { this.ray.setFromCamera(new THREE.Vector2(x / this.w * 2 - 1, 1 - y / this.h * 2), this.c); const h = this.ray.intersectObjects(this.cloth.children, false)[0]; if (!h) return null; const I = h.object.userData.I, b = I.q.bb; return { I, x: b.x + h.uv.x * b.w, y: b.y + (1 - h.uv.y) * b.h, p: h.point, d: h.distance, f: h.face }; }
  xy(e) { const r = this.ov.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  down(e) {
    if (e.button || !this.m || this.drag) return; const [x, y] = this.xy(e), app = this.app; this.p0 = [x, y]; const stop = () => { e.stopImmediatePropagation(); this.ov.setPointerCapture?.(e.pointerId); };
    if (app.tool3 === 'montar') return; const h = this.hit(x, y);
    if (h) { stop(); app.begin(); const D = this.drag = { h, x, y, id: e.pointerId, moved: 0 };
      if (h.t === 'h3' || h.t === 'par') { const a = this.scr(h.p), b = this.scr(h.p.clone().addScaledVector(h.dir, 1)); D.s = [b[0] - a[0], b[1] - a[1]]; const l = Math.hypot(...D.s), min = this.scale(h.p) * .3; if (l < min) D.s = l < 1e-3 ? [0, -min] : D.s.map(v => v / l * min); D.v = +app.d.p[h.k]; D.j = h.t === 'h3' ? app.jac3(h.idx, h.k) : app.jac2(h); }
      else { const q = this.m.pieces.find(r => r.id === h.pid), n = q.nodes[h.i], u = h.t === 'node' ? [n.x, n.y] : hpos(q, h), c = q.bb, A = this.at(this.inst(h.pid), u[0] + (c.cx - u[0]) * .02, u[1] + (c.cy - u[1]) * .02), a = this.scr(A.p), sx = this.scr(A.p.clone().add(A.jx)), sy = this.scr(A.p.clone().add(A.jy)); D.J = [sx[0] - a[0], sx[1] - a[1], sy[0] - a[0], sy[1] - a[1]]; app.select({ pid: h.pid, t: h.t, i: h.i }); app.startNodes(h); }
      this.dirty = true; return; }
    if (app.tool3 === 'tirar') { const q = this.pick(x, y); if (q) { stop(); const X = this.sim.x, R = Math.max(3, this.W.h * 2.2), pts = []; for (let i = 0; i < this.sim.n; i++) { const a = X[i * 3] - q.p.x, b = X[i * 3 + 1] - q.p.y, c = X[i * 3 + 2] - q.p.z; if (a * a + b * b + c * c < R * R) pts.push([i, a, b, c]); } this.sim.grab = { x: q.p.x, y: q.p.y, z: q.p.z, pts }; this.sim.wake(); this.sim.t = Math.min(this.sim.t, 60); this.drag = { grab: 1, pl: new THREE.Plane().setFromNormalAndCoplanarPoint(this.c.getWorldDirection(V(0, 0, 0)), q.p) }; } return; }
    if (app.tool3 === 'recto') { stop(); this.drag = { recto: 1, scr: [[x, y], [x, y]] }; return; }
    if (app.tool3 === 'cortar') { const q = this.pick(x, y); stop(); this.drag = { cut: [], scr: [[x, y]], pid: q?.I.q.id, ins: q?.I.i }; if (q) this.drag.cut.push([q.x, q.y]); return; }
    if (app.tool3 === 'adornos') { const q = this.pick(x, y); if (q) { const ex = app.exAt(q.I.q.id, q.x, q.y); if (ex) { stop(); app.begin(); app.select({ t: 'ex', id: ex.id }); this.drag = { ex, dx: ex.x - q.x, dy: ex.y - q.y, pid: q.I.q.id }; } else if (app.placing) { stop(); app.placeEx(q.I.q.id, q.x, q.y); } } return; }
    if (app.tool3 === 'coser') { const q = this.pick(x, y); if (q) { const i = app.nearEdge(q.I.q, q.x, q.y); if (i >= 0) { stop(); app.sewClick(q.I.q.id, i); } } }
  }
  scale(p) { const a = this.scr(p), b = this.scr(p.clone().add(V(1, 0, 0).applyQuaternion(this.c.quaternion))); return Math.hypot(b[0] - a[0], b[1] - a[1]); }
  move(e) {
    const [x, y] = this.xy(e), D = this.drag, app = this.app; if (!this.m) return;
    if (!D) { if (e.buttons) return; const h = this.hit(x, y), k = h ? h.t + h.pid + h.i + h.k + h.idx : ''; if (k !== this.hk) { this.hk = k; this.hot = h; this.ov.style.cursor = h ? 'grab' : ['cortar', 'recto'].includes(app.tool3) ? 'crosshair' : app.tool3 ? 'pointer' : ''; app.hover(h && h.pid ? { pid: h.pid, i: h.i, t: h.node ? 'node' : h.t === 'par' ? 'edge' : h.t } : null); this.dirty = true; } if (app.tool3 === 'coser') { const q = this.pick(x, y); app.hover(q ? { pid: q.I.q.id, i: app.nearEdge(q.I.q, q.x, q.y), t: 'edge' } : null); } return; }
    const h = D.h; this.dirty = true;
    if (D.grab) { this.ray.setFromCamera(new THREE.Vector2(x / this.w * 2 - 1, 1 - y / this.h * 2), this.c); const p = this.ray.ray.intersectPlane(D.pl, V(0, 0, 0)); if (p) Object.assign(this.sim.grab, { x: p.x, y: Math.max(1, p.y), z: p.z }); this.sim.wake(); return; }
    if (D.recto) { D.scr[1] = [x, y]; return; }
    if (D.cut) { const q = this.pick(x, y); D.scr.push([x, y]); if (q && (!D.pid || q.I.q.id === D.pid && q.I.i === D.ins)) { D.pid = q.I.q.id; D.ins = q.I.i; D.cut.push([q.x, q.y]); } return; }
    if (D.ex) { const q = this.pick(x, y); if (q && q.I.q.id === D.pid) app.moveEx(D.ex.id, q.x + D.dx, q.y + D.dy); return; }
    const dx = x - D.x, dy = y - D.y; if (!D.moved && Math.hypot(dx, dy) < 3) return; D.moved = 1;
    if (h.t === 'h3' || h.t === 'par') { const c = (dx * D.s[0] + dy * D.s[1]) / (D.s[0] ** 2 + D.s[1] ** 2); app.setParam(h.k, D.v + (D.j ? c / D.j : c), true); }
    else { const [a, b, c, d] = D.J, l = .02 * (a * a + b * b + c * c + d * d), A = a * a + b * b + l, B = a * c + b * d, C = c * c + d * d + l, u = a * dx + b * dy, v = c * dx + d * dy, T = A * C - B * B; app.dragNodes((C * u - B * v) / T, (A * v - B * u) / T); }
  }
  up() {
    const D = this.drag; if (!D) return; this.drag = null; this.dirty = true; const app = this.app;
    if (D.grab) { this.sim.grab = null; this.sim.wake(); return; }
    if (D.recto) { const [a, b] = D.scr, o = []; let pid = null, ins = 0; for (let i = 0; i <= 60; i++) { const q = this.pick(a[0] + (b[0] - a[0]) * i / 60, a[1] + (b[1] - a[1]) * i / 60); if (q && (pid == null || q.I.q.id === pid && q.I.i === ins)) { pid = q.I.q.id; ins = q.I.i; o.push([q.x, q.y]); } } if (o.length > 3) app.cut(pid, [o[0], o[o.length - 1]]); else app.toast('Traza la línea por encima de la tela'); return; }
    if (D.cut) { if (D.pid && D.cut.length > 3) app.cut(D.pid, D.cut); else app.toast('Traza la línea por encima de la tela'); return; }
    if (D.ex) { app.end(); return; }
    app.end(); if (!D.moved && (D.h.t === 'h3' || D.h.t === 'par')) app.askParam(D.h.k, this.ov, this.p0);
  }
  dbl(e) { const [x, y] = this.xy(e); if (this.app.mode !== 'puntos' || this.app.tool3) return; const q = this.pick(x, y); if (q) this.app.addPoint(q.I.q.id, q.x, q.y); }
  edgePath(pid, i, inst = 0) { const I = this.inst(pid, inst); if (!I || !I.M.edge[i]) return []; const x = this.sim.x; return I.M.edge[i].map(v => { const k = I.map[v] * 3; return this.scr(V(x[k], x[k + 1], x[k + 2])); }); }
  line(p, c, w, dash = []) { const g = this.g; if (p.length < 2) return; g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash); g.lineJoin = g.lineCap = 'round'; g.beginPath(); p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](q[0], q[1])); g.stroke(); g.setLineDash([]); }
  over() {
    const g = this.g, { app, m } = this; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.w, this.h); if (!m) return;
    if (this.letras || app.tool3 === 'coser' || app.tool3 === 'montar') { const done = new Set(); for (const s of m.seams) for (const [pid, ins, lab] of [[s[0], s[1], s[2]], [s[3], s[4], s[5]]]) { const q = m.pieces.find(r => r.id === pid); if (!q) continue; const L = m.letters[pid + '|' + lab], k = pid + ins + lab; if (done.has(k)) continue; done.add(k); let mid = null; q.nodes.forEach((n, i) => { if (n.lab !== lab) return; const p = this.edgePath(pid, i, ins); this.line(p, SEAMC[L % 10], 3); mid ||= p[p.length >> 1]; }); if (mid) chip(g, mid[0], mid[1], letter(L), { bg: SEAMC[L % 10], s: 12 }); }
      if (app.tool3 === 'montar') for (const s of m.seams) { const a = m.pieces.find(r => r.id === s[0]), b = m.pieces.find(r => r.id === s[3]); if (!a || !b) continue; const i = a.nodes.findIndex(n => n.lab === s[2]), j = b.nodes.findIndex(n => n.lab === s[5]), p = this.edgePath(s[0], i, s[1]), q = this.edgePath(s[3], j, s[4]); if (p.length && q.length) this.line([p[p.length >> 1], q[q.length >> 1]], SEAMC[m.letters[s[0] + '|' + s[2]] % 10], 1.5, [4, 4]); } }
    if (m.rings && app.mode === 'medidas' && !app.tool3) m.rings.forEach(r => this.line(r.map(p => this.scr(V(...p))), 'rgba(124,87,168,.85)', 1.8));
    const S = app.sel, H = app.hov; for (const [s, c] of [[H, '#e58ab4'], [S, '#7c57a8']]) if (s && s.pid && s.i != null && s.t !== 'ex') { this.line(this.edgePath(s.pid, s.i), '#fff', 6.5); this.line(this.edgePath(s.pid, s.i), c, 4); }
    if (S?.t === 'ex') { const e = app.exBy(S.id); if (e) { const I = this.inst(e.pid), a = (e.r || 0) * Math.PI / 180, p = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([i, j]) => { const X = i * e.w / 2, Y = j * e.h / 2, A = this.at(I, e.x + X * Math.cos(a) - Y * Math.sin(a), e.y + X * Math.sin(a) + Y * Math.cos(a)); return A ? this.scr(A.p) : [0, 0]; }); this.line(p, '#7c57a8', 2, [5, 4]); } }
    const D = this.drag; if (D?.scr) { this.line(D.scr, '#fff', 5); this.line(D.scr, '#d6293e', 2.5, [8, 5]); return; } if (D?.grab) return;
    const hs = this.handles(), act = D?.h || this.hot; let lab = null;
    for (const h of hs) { const s = this.scr(h.p); if (s[2] > 1) continue; const on = act && act.t === h.t && act.pid === h.pid && act.i === h.i && act.k === h.k && act.idx === h.idx && act.node === h.node || S && S.pid === h.pid && S.t === h.t && S.i === h.i;
      if (h.t === 'node') dot(g, s[0], s[1], on, 1); else if (h.t === 'edge') dot(g, s[0], s[1], on, 0); else { const b = this.scr(h.p.clone().addScaledVector(h.dir, 2)), fr = /^[fx]\d/.test(h.k); if (h.t === 'h3' && /^x\d/.test(h.k)) dot(g, s[0], s[1], on, 0, '#d6293e'); else knob(g, s[0], s[1], Math.atan2(b[1] - s[1], b[0] - s[0]), on, h.t === 'h3' ? '#3f2e4e' : undefined); }
      if (on && h.k) lab = [s, h.k]; }
    if (lab) { const q = app.par(lab[1]); if (q) chip(g, clamp(lab[0][0], 90, this.w - 90), Math.max(18, lab[0][1] - 26), `${q.l}: ${num(app.d.p[q.k])}${q.u || ' cm'}`); }
    if (S?.t === 'node' && D) { const q = m.pieces.find(r => r.id === S.pid), n = q?.nodes[S.i]; if (n) { const s = this.scr(hs.find(h => h.t === 'node' && h.pid === S.pid && h.i === S.i)?.p || V(0, 0, 0)); chip(g, s[0], s[1] - 26, `${num(n.x)} · ${num(n.y)} cm`); } }
  }
  gizmo(q, mode) { const on = !!q; this.tc.enabled = on; this.tc.getHelper().visible = on; if (!on) { this.tc.detach(); this.dirty = true; return; } const T = q.T, r = Math.PI / 180; this.ghost.position.set(T.x, T.y, T.z); this.ghost.rotation.set(T.rx * r, T.ry * r, (T.rz || 0) * r, 'YXZ'); this.tc.attach(this.ghost); this.tc.setMode(mode || 'translate'); this.dirty = true; }
  shot(w = 1600) { const a = this.r.getPixelRatio(); this.r.setPixelRatio(1); const h = Math.round(w * this.h / this.w); this.r.setSize(w, h, false); this.r.render(this.s, this.c); const u = this.el.toDataURL('image/png'); this.r.setPixelRatio(a); this.size(); this.dirty = true; return u; }
}
function rbox(a, b, c, r) { r = Math.min(r, a / 2, b / 2, c / 2) * .98; const g = new THREE.BoxGeometry(a, b, c, 8, 8, 8), P = g.attributes.position, N = g.attributes.normal, h = [a / 2 - r, b / 2 - r, c / 2 - r]; const sn = (v, H, R) => { const t = v / (H + R); const k = Math.abs(t); return Math.sign(t) * (k > .74 ? H + (k - .75) * 4 * R : k / .75 * H); }; for (let i = 0; i < P.count; i++) { const p = [sn(P.getX(i), h[0], r), sn(P.getY(i), h[1], r), sn(P.getZ(i), h[2], r)], q = p.map((v, k) => clamp(v, -h[k], h[k])), d = p.map((v, k) => v - q[k]), l = Math.hypot(...d); if (l > 1e-6) { P.setXYZ(i, q[0] + d[0] / l * r, q[1] + d[1] / l * r, q[2] + d[2] / l * r); N.setXYZ(i, d[0] / l, d[1] / l, d[2] / l); } } return g; }
function tex(c, rep, col) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(rep); t.anisotropy = 8; if (col) t.colorSpace = THREE.SRGBColorSpace; return t; }
function weave() { const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), I = g.createImageData(n, n), k = 8, H = (x, y) => { const i = Math.floor(x / k), j = Math.floor(y / k), u = (x % k) / k - .5, v = (y % k) / k - .5; return (i + j) % 2 ? Math.cos(u * Math.PI) * (.6 + .4 * Math.cos(v * Math.PI)) : Math.cos(v * Math.PI) * (.6 + .4 * Math.cos(u * Math.PI)); }; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = H((x + 1) % n, y) - H((x + n - 1) % n, y), b = H(x, (y + 1) % n) - H(x, (y + n - 1) % n), q = (y * n + x) * 4; I.data[q] = 128 - a * 110; I.data[q + 1] = 128 + b * 110; I.data[q + 2] = 235; I.data[q + 3] = 255; } g.putImageData(I, 0, 0); return c; }
function wood(a, b) { const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.fillStyle = a; g.fillRect(0, 0, 1024, 512); for (let p = 0; p < 4; p++) { g.fillStyle = `rgba(70,35,10,${.04 + .05 * (p * 7 % 3)})`; g.fillRect(0, p * 128, 1024, 128); for (let i = 0; i < 46; i++) { const y = p * 128 + (i * 37 % 128), q = (i * 53 % 17) / 17; g.strokeStyle = b; g.globalAlpha = .1 + .22 * q; g.lineWidth = .6 + q * 1.8; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= 1024; x += 64) g.lineTo(x, y + Math.sin(x / 170 + p * 2 + i * .3) * 5 * q + Math.sin(x / 1024 * 6.283) * 2); g.stroke(); } g.globalAlpha = .5; g.fillStyle = '#4a2a14'; g.fillRect(0, p * 128, 1024, 1.6); g.globalAlpha = 1; } return c; }
