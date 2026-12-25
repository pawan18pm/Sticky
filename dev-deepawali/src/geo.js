import * as THREE from 'three';
import { toWorld, dirWorld } from './layout.js';
// Texture layers
export const LY = { STONE: 0, PLASTER: 1, STEP: 2, WOOD: 3, METAL: 4, CLOTH: 5, CARVE: 6, LATTICE: 7 };
const hex = c => typeof c === 'number' ? [(c >> 16) & 255, (c >> 8) & 255, c & 255] : c;
export const mixc = (a, b, t) => { a = hex(a); b = hex(b); return a.map((v, i) => v + (b[i] - v) * t); };
export const shade = (a, k) => hex(a).map(v => Math.max(0, Math.min(255, v * k)));

export class Batch {
  constructor(bend = true) {
    this.bend = bend; this.n = 0; this.ni = 0; this.cap = 4096; this.icap = 8192;
    this.P = new Float32Array(this.cap * 3); this.N = new Int8Array(this.cap * 4); this.U = new Float32Array(this.cap * 2);
    this.C = new Uint8Array(this.cap * 4); this.M = new Uint8Array(this.cap * 4); this.I = new Uint32Array(this.icap);
    this.m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; this.stack = []; this.mat(0, 0xffffff); this._w = [0, 0, 0]; this._d = [0, 0, 0];
  }
  grow() {
    this.cap *= 2; const g = (A, k) => { const b = new A.constructor(this.cap * k); b.set(A); return b; };
    this.P = g(this.P, 3); this.N = g(this.N, 4); this.U = g(this.U, 2); this.C = g(this.C, 4); this.M = g(this.M, 4);
  }
  mat(layer, color, rough = 0.85, metal = 0, emis = 0) { const c = hex(color); this.cr = c[0]; this.cg = c[1]; this.cb = c[2]; this.ca = 255; this.ml = layer * 16; this.mr = rough * 255; this.mm = metal * 255; this.me = Math.min(255, emis * 64); return this; }
  tint() { this.ca = 0; return this; } // colour comes from the instance
  // --- transforms
  push() { this.stack.push(this.m.slice()); return this; } pop() { this.m = this.stack.pop(); return this; }
  mul(b) { const a = this.m, r = new Array(12); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) r[i * 4 + j] = a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + (j === 3 ? a[i * 4 + 3] : 0); this.m = r; return this; }
  tr(x, y, z) { return this.mul([1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]); }
  ry(a) { const c = Math.cos(a), s = Math.sin(a); return this.mul([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]); }
  rx(a) { const c = Math.cos(a), s = Math.sin(a); return this.mul([1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]); }
  rz(a) { const c = Math.cos(a), s = Math.sin(a); return this.mul([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]); }
  sc(k) { return this.mul([k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0]); }
  pt(x, y, z) { const m = this.m; return [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]]; }
  // --- vertices
  v(x, y, z, nx, ny, nz, u, v) {
    if (this.n >= this.cap) this.grow();
    if (u === undefined) { const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz); if (ay > 0.7) { u = x; v = z; } else if (az >= ax) { u = x; v = y; } else { u = z; v = y; } }
    const m = this.m, i = this.n++;
    let X = m[0] * x + m[1] * y + m[2] * z + m[3], Y = m[4] * x + m[5] * y + m[6] * z + m[7], Z = m[8] * x + m[9] * y + m[10] * z + m[11];
    let a = m[0] * nx + m[1] * ny + m[2] * nz, b = m[4] * nx + m[5] * ny + m[6] * nz, c = m[8] * nx + m[9] * ny + m[10] * nz;
    if (this.bend) { const s = X, w = toWorld(X, Y, Z, this._w), d = dirWorld(s, a, b, c, this._d); X = w[0]; Y = w[1]; Z = w[2]; a = d[0]; b = d[1]; c = d[2]; }
    const l = 127 / (Math.hypot(a, b, c) || 1);
    this.P[i * 3] = X; this.P[i * 3 + 1] = Y; this.P[i * 3 + 2] = Z; this.N[i * 4] = a * l; this.N[i * 4 + 1] = b * l; this.N[i * 4 + 2] = c * l;
    this.U[i * 2] = u; this.U[i * 2 + 1] = v;
    this.C[i * 4] = this.cr; this.C[i * 4 + 1] = this.cg; this.C[i * 4 + 2] = this.cb; this.C[i * 4 + 3] = this.ca;
    this.M[i * 4] = this.ml; this.M[i * 4 + 1] = this.mr; this.M[i * 4 + 2] = this.mm; this.M[i * 4 + 3] = this.me;
    return i;
  }
  tri(a, b, c) { if (this.ni + 3 > this.icap) { this.icap *= 2; const n = new Uint32Array(this.icap); n.set(this.I); this.I = n; } this.I[this.ni++] = a; this.I[this.ni++] = b; this.I[this.ni++] = c; }
  // Flat quad p0..p3 (counter-clockwise from the outside)
  quad(p0, p1, p2, p3, uv) {
    let ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2], bx = p3[0] - p0[0], by = p3[1] - p0[1], bz = p3[2] - p0[2];
    if (Math.abs(ax) + Math.abs(ay) + Math.abs(az) < 1e-6) { ax = p2[0] - p3[0]; ay = p2[1] - p3[1]; az = p2[2] - p3[2]; }
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const q = [p0, p1, p2, p3].map((p, i) => uv ? this.v(p[0], p[1], p[2], nx, ny, nz, uv[i][0], uv[i][1]) : this.v(p[0], p[1], p[2], nx, ny, nz));
    this.tri(q[0], q[1], q[2]); this.tri(q[0], q[2], q[3]);
  }
  // Axis box. skip: string of faces to omit from  f(ront +z) b(ack) l(eft -x) r(ight) t(op) d(own)
  box(x0, y0, z0, x1, y1, z1, skip = 'd') {
    const n = this.bend ? Math.max(1, Math.ceil((x1 - x0) / 12)) : 1, dx = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const a = x0 + dx * i, b = a + dx;
      if (!skip.includes('f')) this.quad([a, y0, z1], [b, y0, z1], [b, y1, z1], [a, y1, z1]);
      if (!skip.includes('b')) this.quad([b, y0, z0], [a, y0, z0], [a, y1, z0], [b, y1, z0]);
      if (!skip.includes('t')) this.quad([a, y1, z1], [b, y1, z1], [b, y1, z0], [a, y1, z0]);
      if (!skip.includes('d')) this.quad([a, y0, z0], [b, y0, z0], [b, y0, z1], [a, y0, z1]);
    }
    if (!skip.includes('l')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    if (!skip.includes('r')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    return this;
  }
  cbox(cx, y, cz, w, h, d, skip) { return this.box(cx - w / 2, y, cz - d / 2, cx + w / 2, y + h, cz + d / 2, skip); }
  // Surface of revolution, profile [[r,y],...] bottom to top. ribs: [count, amplitude]
  lathe(cx, cy, cz, prof, seg = 16, o = {}) {
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, rb = o.ribs, flat = o.flat; const L = prof.length; let len = [0];
    for (let j = 1; j < L; j++) len[j] = len[j - 1] + Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]);
    const rm = Math.max(...prof.map(p => p[0]));
    if (flat) { // faceted: every facet and band has its own normal
      for (let i = 0; i < seg; i++) { const a = a0 + (a1 - a0) * i / seg, b = a0 + (a1 - a0) * (i + 1) / seg, ca = Math.sin(a), sa = Math.cos(a), cb = Math.sin(b), sb = Math.cos(b);
        for (let j = 0; j < L - 1; j++) { const [r0, y0] = prof[j], [r1, y1] = prof[j + 1]; if (r0 < 1e-4 && r1 < 1e-4) continue;
          const u0 = rm * a, u1 = rm * b; this.quad([cx + r0 * ca, cy + y0, cz + r0 * sa], [cx + r0 * cb, cy + y0, cz + r0 * sb], [cx + r1 * cb, cy + y1, cz + r1 * sb], [cx + r1 * ca, cy + y1, cz + r1 * sa], [[u0, len[j]], [u1, len[j]], [u1, len[j + 1]], [u0, len[j + 1]]]); } }
      return this;
    }
    // split sharp profile corners by duplicating rows
    const rows = []; const nrm = (j) => { const p = prof[j], q = prof[j + 1], dr = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; };
    for (let j = 0; j < L; j++) { const A = j > 0 ? nrm(j - 1) : nrm(0), B = j < L - 1 ? nrm(j) : nrm(L - 2); const dot = A[0] * B[0] + A[1] * B[1];
      if (dot > 0.75) { rows.push([prof[j], [A[0] + B[0], A[1] + B[1]], len[j], j > 0]); } else { rows.push([prof[j], A, len[j], true]); rows.push([prof[j], B, len[j], false]); } }
    let prev = -1;
    for (const [p, n, v, join] of rows) { const st = this.n;
      for (let i = 0; i <= seg; i++) { const a = a0 + (a1 - a0) * i / seg; let k = 1; if (rb) k = 1 - rb[1] + rb[1] * Math.abs(Math.cos(a * rb[0] / 2)); const sa = Math.sin(a), ca = Math.cos(a), r = p[0] * k; this.v(cx + r * sa, cy + p[1], cz + r * ca, n[0] * sa, n[1], n[0] * ca, rm * a, v); }
      if (join && prev >= 0) for (let i = 0; i < seg; i++) { this.tri(prev + i, prev + i + 1, st + i + 1); this.tri(prev + i, st + i + 1, st + i); }
      prev = st; }
    return this;
  }
  cyl(cx, y, cz, r, h, seg = 8, r1 = r) { return this.lathe(cx, y, cz, [[r, 0], [r1, h]], seg); }
  // Loft a closed 2D section [[x,z],...] through levels [[y, scale, (dx), (dz)],...], flat shaded, optional cap
  loft(cx, cz, sec, lev, cap = true) {
    const n = sec.length;
    for (let j = 0; j < lev.length - 1; j++) { const [y0, k0, dx0 = 0, dz0 = 0] = lev[j], [y1, k1, dx1 = 0, dz1 = 0] = lev[j + 1];
      for (let i = 0; i < n; i++) { const a = sec[i], b = sec[(i + 1) % n]; this.quad([cx + dx0 + a[0] * k0, y0, cz + dz0 + a[1] * k0], [cx + dx0 + b[0] * k0, y0, cz + dz0 + b[1] * k0], [cx + dx1 + b[0] * k1, y1, cz + dz1 + b[1] * k1], [cx + dx1 + a[0] * k1, y1, cz + dz1 + a[1] * k1]); } }
    if (cap) { const [y, k, dx = 0, dz = 0] = lev[lev.length - 1]; const c = this.v(cx + dx, y, cz + dz, 0, 1, 0); const st = this.n; for (const p of sec) this.v(cx + dx + p[0] * k, y, cz + dz + p[1] * k, 0, 1, 0); for (let i = 0; i < n; i++) this.tri(c, st + i, st + (i + 1) % n); }
    return this;
  }
  // Tube through points; radii may vary; colour callback per ring
  tube(pts, r, seg = 5, col) {
    const n = pts.length; let prev = -1;
    for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...t) || 1; t = t.map(v => v / l);
      const up = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; let e = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]]; const el = Math.hypot(...e); e = e.map(v => v / el);
      const f = [e[1] * t[2] - e[2] * t[1], e[2] * t[0] - e[0] * t[2], e[0] * t[1] - e[1] * t[0]]; const rr = typeof r === 'function' ? r(i / (n - 1), i) : r; if (col) col(i); const st = this.n, p = pts[i];
      for (let k = 0; k <= seg; k++) { const w = k / seg * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), nx = e[0] * c + f[0] * s, ny = e[1] * c + f[1] * s, nz = e[2] * c + f[2] * s; this.v(p[0] + nx * rr, p[1] + ny * rr, p[2] + nz * rr, nx, ny, nz, k / seg * 0.5, i * 0.1); }
      if (prev >= 0) for (let k = 0; k < seg; k++) { this.tri(prev + k, prev + k + 1, st + k + 1); this.tri(prev + k, st + k + 1, st + k); } prev = st; }
    return this;
  }
  mesh(pos, nor, idx, f) { const st = this.n; for (let i = 0; i < pos.length / 3; i++) { if (f) f(i); this.v(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]); } for (let i = 0; i < idx.length; i += 3) this.tri(st + idx[i], st + idx[i + 1], st + idx[i + 2]); return this; }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.N.slice(0, n * 4), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(this.U.slice(0, n * 2), 2));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.C.slice(0, n * 4), 4, true));
    g.setAttribute('aMat', new THREE.BufferAttribute(this.M.slice(0, n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(this.I.slice(0, this.ni), 1)); if (n) g.computeBoundingSphere(); return g;
  }
}

// ---------- architectural parts (all take a Batch and local coordinates) ----------
export const GOLD = 0xffc65a, BRASS = 0xe0a84a;
// Arch outline from left spring to right spring: [[x,y],...] relative to centre of springing line
export function archPts(w, rise, type = 'mughal', n = 14) {
  const r = []; for (let i = 0; i <= n; i++) { const a = Math.PI * (1 - i / n), u = Math.cos(a); let y = Math.sin(a), k = 1;
    if (type === 'mughal') y = Math.sqrt(Math.max(0, 1 - u * u)) * 0.72 + (1 - Math.abs(u)) * 0.28; else if (type === 'cusp') { y = Math.sqrt(Math.max(0, 1 - u * u)) * 0.75 + (1 - Math.abs(u)) * 0.25; k = 1 - 0.13 * (1 - Math.abs(Math.sin(a * 4.5))); }
    r.push([u * w / 2 * k, y * rise * k]); } r[0] = [-w / 2, 0]; r[n] = [w / 2, 0]; return r;
}
// Wall panel (w x H) pierced by an arched opening, thickness d going back from z
export function archPanel(b, x, y, z, w, H, o = {}) {
  const aw = o.aw ?? w * 0.72, spring = o.spring ?? H * 0.5, rise = o.rise ?? Math.min(aw * 0.62, H - spring - 0.15), d = o.d ?? 0.35, n = o.n ?? (o.type === 'cusp' ? 27 : 12);
  const p = archPts(aw, rise, o.type || 'mughal', n), hw = w / 2;
  b.quad([x - hw, y, z], [x - aw / 2, y, z], [x - aw / 2, y + spring, z], [x - hw, y + spring, z]); b.quad([x + aw / 2, y, z], [x + hw, y, z], [x + hw, y + spring, z], [x + aw / 2, y + spring, z]);
  b.quad([x - hw, y + spring, z], [x - aw / 2, y + spring, z], [x - aw / 2, y + H, z], [x - hw, y + H, z]); b.quad([x + aw / 2, y + spring, z], [x + hw, y + spring, z], [x + hw, y + H, z], [x + aw / 2, y + H, z]);
  for (let i = 0; i < n; i++) { const a = p[i], c = p[i + 1]; const ax = x + a[0], cx = x + c[0], ay = y + spring + a[1], cy = y + spring + c[1];
    if (cx > ax + 1e-4) b.quad([ax, ay, z], [cx, cy, z], [cx, y + H, z], [ax, y + H, z]); b.quad([cx, cy, z], [ax, ay, z], [ax, ay, z - d], [cx, cy, z - d]); }
  b.quad([x - aw / 2, y, z], [x - aw / 2, y, z - d], [x - aw / 2, y + spring, z - d], [x - aw / 2, y + spring, z]); b.quad([x + aw / 2, y, z - d], [x + aw / 2, y, z], [x + aw / 2, y + spring, z], [x + aw / 2, y + spring, z - d]);
}
// Arched pane with a raised moulding round it. glow 0 = dark
export function window_(b, x, y, z, w, h, o = {}) {
  const rise = Math.min(w * 0.6, h * 0.35), sp = h - rise, n = o.n ?? 8, p = archPts(w, rise, o.type || 'mughal', n), fr = o.frame ?? 0xc9b48c, t = o.t ?? 0.12, pr = o.pr ?? 0.14;
  const g = o.glow ?? 0; b.mat(LY.LATTICE, g > 0 ? (o.gcol ?? 0xffab4a) : 0x1c1712, 0.5, 0, g * .62); const zz = z + 0.03, k = 4;
  b.quad([x - w / 2, y, zz], [x + w / 2, y, zz], [x + w / 2, y + sp, zz], [x - w / 2, y + sp, zz], [[0, 0], [k, 0], [k, k * .7], [0, k * .7]]);
  const c = b.v(x, y + sp, zz, 0, 0, 1, k / 2, k * .7), st = b.n; for (const q of p) b.v(x + q[0], y + sp + q[1], zz, 0, 0, 1, k * (q[0] / w + .5), k * (.7 + .3 * q[1] / rise)); for (let i = 0; i < n; i++) b.tri(c, st + i + 1, st + i);
  b.mat(o.layer ?? LY.STONE, fr, 0.8); const zf = z + pr;
  const out = [[-w / 2, -sp], ...p, [w / 2, -sp]].map(q => { const l = Math.hypot(q[0] / (w / 2), Math.max(0, q[1]) / rise) || 1; return [q, q[1] <= 0 ? [q[0] + Math.sign(q[0]) * t, q[1]] : [q[0] * (1 + t / (w / 2) / l), q[1] * (1 + t / rise / l)]]; });
  for (let i = 0; i < out.length - 1; i++) { const [a, A] = out[i], [d, D] = out[i + 1], Y = y + sp; b.quad([x + A[0], Y + A[1], zf], [x + a[0], Y + a[1], zf], [x + d[0], Y + d[1], zf], [x + D[0], Y + D[1], zf]); b.quad([x + a[0], Y + a[1], zf], [x + a[0], Y + a[1], z], [x + d[0], Y + d[1], z], [x + d[0], Y + d[1], zf]); b.quad([x + A[0], Y + A[1], z], [x + A[0], Y + A[1], zf], [x + D[0], Y + D[1], zf], [x + D[0], Y + D[1], z]); }
  b.box(x - w / 2 - t * 1.6, y - 0.12, z, x + w / 2 + t * 1.6, y, z + pr + 0.1, 'b');
}
// Sloping stone eave with brackets
export function chajja(b, x0, x1, y, z, d = 0.8, o = {}) {
  const t = 0.07, dr = d * 0.34, n = b.bend ? Math.max(1, Math.ceil((x1 - x0) / 12)) : 1;
  for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, c = x0 + (x1 - x0) * (i + 1) / n; b.quad([a, y - dr, z + d], [c, y - dr, z + d], [c, y, z], [a, y, z]); b.quad([a, y - dr - t, z + d], [c, y - dr - t, z + d], [c, y - dr, z + d], [a, y - dr, z + d]); b.quad([a, y - t * 2, z], [c, y - t * 2, z], [c, y - dr - t, z + d], [a, y - dr - t, z + d]); }
  b.quad([x0, y - t * 2, z], [x0, y - dr - t, z + d], [x0, y - dr, z + d], [x0, y, z]); b.quad([x1, y - dr - t, z + d], [x1, y - t * 2, z], [x1, y, z], [x1, y - dr, z + d]);
  if (o.br !== false) { const step = o.step ?? 1.1, m = Math.max(2, Math.round((x1 - x0) / step)); for (let i = 0; i < m; i++) bracket(b, x0 + (i + .5) * (x1 - x0) / m, y - t * 2, z, d * 0.62, d * 0.75); }
}
export function bracket(b, x, y, z, d, h, w = 0.12) { // S-curved corbel
  const p = [[0, -h], [d * .18, -h * .8], [d * .3, -h * .5], [d * .62, -h * .32], [d, -h * .22], [d, 0]];
  for (let i = 0; i < p.length - 1; i++) { const [a, c] = p[i], [e, f] = p[i + 1]; b.quad([x - w / 2, y + c, z + a], [x + w / 2, y + c, z + a], [x + w / 2, y + f, z + e], [x - w / 2, y + f, z + e]); b.quad([x - w / 2, y + c, z], [x - w / 2, y + c, z + a], [x - w / 2, y + f, z + e], [x - w / 2, y + f, z]); b.quad([x + w / 2, y + c, z + a], [x + w / 2, y + c, z], [x + w / 2, y + f, z], [x + w / 2, y + f, z + e]); }
}
export const domeProf = (r, h, bulge = 1.08) => { const p = [[r * 1.0, 0]]; for (let i = 1; i <= 9; i++) { const t = i / 9; const a = t * Math.PI / 2; p.push([Math.max(0.001, r * (Math.cos(a) * (1 + (bulge - 1) * Math.sin(t * Math.PI) * 2.2) * (1 - 0.12 * t))), h * (Math.sin(a) * 0.86 + t * t * t * 0.14)]); } return p; };
export function kalash(b, x, y, z, h, col = GOLD) { b.mat(LY.METAL, col, 0.28, 1, 0.12); const r = h * 0.17; b.lathe(x, y, z, [[r * .9, 0], [r * .5, h * .08], [r * 1.25, h * .2], [r * 1.35, h * .28], [r * .5, h * .42], [r * .75, h * .5], [r * .28, h * .6], [r * .4, h * .67], [0.001, h]], 10); }
export function dome(b, x, y, z, r, h, mat, o = {}) { b.mat(...mat); b.lathe(x, y, z, [[r * 1.12, 0], [r * 1.12, r * .1], [r, r * .12]], o.seg ?? 16); b.lathe(x, y + r * .12, z, domeProf(r, h, o.bulge), o.seg ?? 16, { ribs: o.ribs }); kalash(b, x, y + r * .12 + h * .97, z, o.k ?? h * .55); }
export function column(b, x, y, z, r, h, seg = 8) { b.cbox(x, y, z, r * 2.9, h * .06, r * 2.9); b.lathe(x, y + h * .06, z, [[r * 1.3, 0], [r * 1.35, h * .03], [r, h * .07], [r * .86, h * .7], [r * 1.15, h * .73], [r * .9, h * .76], [r * 1.5, h * .84]], seg); b.cbox(x, y + h * .9, z, r * 3.2, h * .1, r * 3.2, ''); }
// Domed kiosk
export function chhatri(b, x, y, z, r, h, o = {}) {
  const n = o.n ?? 6, st = o.stone ?? [LY.STONE, 0xd9b98a, .8]; b.mat(...st); const f = { flat: true };
  b.lathe(x, y, z, [[r * 1.12, 0], [r * 1.12, h * .07], [0.001, h * .07]], n, f);
  const ch = h * .5; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + (o.rot ?? 0); column(b, x + Math.sin(a) * r * .9, y + h * .07, z + Math.cos(a) * r * .9, r * .075, ch, 6); }
  b.lathe(x, y + h * .07 + ch, z, [[r * .7, 0], [r * 1.02, 0], [r * 1.02, h * .06], [r * 1.42, h * .015], [r * 1.42, h * .035], [r * .98, h * .12], [r * .98, h * .16]], n, f);
  dome(b, x, y + h * .07 + ch + h * .15, z, r * .88, h * .34, o.dome ?? st, { ribs: o.ribs, k: h * .2, seg: 14 });
}
// Row of pointed merlons
export function merlons(b, x0, x1, y, z, s = 0.6, h = 0.55, d = 0.22) { const n = Math.max(1, Math.round((x1 - x0) / s)), w = (x1 - x0) / n; for (let i = 0; i < n; i++) { const a = x0 + i * w + w * .08, c = a + w * .84, m = (a + c) / 2; b.quad([a, y, z], [c, y, z], [c, y + h * .55, z], [a, y + h * .55, z]); b.quad([a, y + h * .55, z], [c, y + h * .55, z], [m, y + h, z], [m, y + h, z]); b.box(a, y, z - d, c, y + h * .55, z - 0.001, 'fd'); } }
export function balustrade(b, x0, x1, y, z, h = 0.9) { const n = Math.max(1, Math.round((x1 - x0) / .34)), w = (x1 - x0) / n; b.box(x0, y, z - .12, x1, y + .1, z + .12); b.box(x0, y + h - .12, z - .14, x1, y + h, z + .14, ''); for (let i = 0; i < n; i++) b.lathe(x0 + (i + .5) * w, y + .1, z, [[.05, 0], [.1, h * .28], [.045, h * .52], [.07, h - .22]], 5); }
// Projecting carved balcony, back wall at z
export function jharokha(b, x, y, z, w, h, o = {}) {
  const st = o.stone ?? [LY.STONE, 0xd9b98a, .8], cv = [LY.CARVE, st[1], .8], d = o.d ?? w * .42, n = o.n ?? 3, g = o.glow ?? 1.4;
  b.mat(...st); for (let i = 0; i < n + 1; i++) bracket(b, x - w / 2 + .1 + i * (w - .2) / n, y, z, d * .92, h * .34, .16);
  b.box(x - w / 2 - .08, y, z, x + w / 2 + .08, y + .14, z + d + .08, 'b'); b.mat(...cv); b.box(x - w / 2, y + .14, z, x + w / 2, y + h * .3, z + d, 'bt'); b.mat(...st); b.box(x - w / 2 - .05, y + h * .3, z, x + w / 2 + .05, y + h * .34, z + d + .05, 'b');
  const y1 = y + h * .34, H = h * .36, bw = w / n; for (let i = 0; i < n; i++) archPanel(b, x - w / 2 + (i + .5) * bw, y1, z + d, bw, H, { aw: bw * .78, spring: H * .42, d: .14, type: o.type ?? 'cusp', n: 18 });
  for (const e of [-1, 1]) { b.push().tr(x + e * w / 2, 0, z + d / 2).ry(e * Math.PI / 2); archPanel(b, 0, y1, 0, d, H, { aw: d * .72, spring: H * .42, d: .14, type: o.type ?? 'cusp', n: 18 }); b.pop(); }
  b.mat(LY.PLASTER, 0xffb45a, .7, 0, g); b.quad([x - w / 2 + .05, y1, z + .05], [x + w / 2 - .05, y1, z + .05], [x + w / 2 - .05, y1 + H, z + .05], [x - w / 2 + .05, y1 + H, z + .05]);
  b.mat(...st); const y2 = y1 + H; chajja(b, x - w / 2 - .3, x + w / 2 + .3, y2 + .2, z, d + .45, { br: false }); b.box(x - w / 2, y2 + .02, z, x + w / 2, y2 + .32, z + d, 'bd');
  if (o.dome !== false) { b.push().tr(x, y2 + .32, z + d * .42); const r = Math.min(d * .5, w * .24); const m = Math.max(1, Math.round(w / (r * 2.6))); for (let i = 0; i < m; i++) dome(b, (i - (m - 1) / 2) * w / m, 0, 0, r, h * .13, st, { seg: 12, k: h * .1 }); b.pop(); }
}
// Nagara temple spire (curvilinear, ratha-projected), with clustered sub-spires
const RATHA = (() => { const q = [[1, .0], [1, .30], [.90, .30], [.90, .56], [.78, .56], [.78, .78]], s = []; const half = q.map(p => p.slice()); const mir = [...q].reverse().map(p => [p[1], p[0]]); const quarter = [...half, ...mir.slice(0, -1)]; for (let k = 0; k < 4; k++) { const c = [1, 0, -1, 0][k], n = [0, 1, 0, -1][k]; for (const [x, z] of quarter) s.push([x * c - z * n, x * n + z * c]); } return s.reverse(); })();
export function shikhara(b, x, y, z, w, h, mat, o = {}) {
  const n = o.n ?? 16, lev = [], hw = w / 2; for (let i = 0; i <= n; i++) { const t = i / n, k = hw * (1 - .74 * Math.pow(t, 1.75)); lev.push([y + h * .84 * t, k * 1.0]); if (i < n) { lev.push([y + h * .84 * (t + .62 / n), k * .985]); lev.push([y + h * .84 * (t + .66 / n), k * .93]); lev.push([y + h * .84 * (t + .96 / n), k * .92]); } }
  b.mat(...mat); b.loft(x, z, RATHA, lev, true); const r = hw * .3, yt = y + h * .84; b.lathe(x, yt, z, [[r * .75, 0], [r * .75, h * .02], [r * 1.35, h * .04], [r * 1.5, h * .06], [r * 1.3, h * .085], [r * .5, h * .095]], 20, { ribs: [20, .12] }); kalash(b, x, yt + h * .09, z, h * .14, o.k);
  if (o.sub) for (const [k, f] of (o.sub === 2 ? [[.62, .62], [.78, .4]] : [[.62, .58]])) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; shikhara(b, x + Math.sin(a) * hw * k, y, z + Math.cos(a) * hw * k, w * .5 * (f + .35), h * f, mat, { n: 9, k: o.k }); }
}
// Temple = plinth + sanctum with niches + spire
export function temple(b, x, y, z, w, h, mat, o = {}) {
  const bh = h * .3; b.mat(...mat); b.cbox(x, y, z, w * 1.25, h * .04, w * 1.25); b.cbox(x, y + h * .04, z, w * 1.15, h * .03, w * 1.15); b.cbox(x, y + h * .07, z, w, bh, w);
  for (let i = 0; i < 4; i++) { b.push().tr(x, 0, z).ry(i * Math.PI / 2); b.mat(...mat); b.cbox(0, y + h * .07, w / 2, w * .5, bh * .95, w * .14); window_(b, 0, y + h * .08, w * .57, w * .28, bh * .72, { glow: o.dark ? 0 : i === 0 || o.allGlow ? 2.2 : 0, gcol: 0xffa040, frame: mat[1], pr: .1, t: w * .03 }); b.mat(...mat); chajja(b, -w * .55, w * .55, y + h * .07 + bh * 1.02, w * .5, w * .14, { br: false }); b.pop(); }
  shikhara(b, x, y + h * .07 + bh, z, w * .98, h * .63, mat, o);
}
export function garland(b, a, c, sag, r = .055, cols = [0xff8a12, 0xffc21a]) { const len = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) + sag * 1.4, n = Math.max(4, Math.round(len / .11)), p = []; for (let i = 0; i <= n; i++) { const t = i / n; p.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t]); } b.tube(p, (t, i) => i % 2 ? r : r * .62, 5, i => b.mat(LY.CLOTH, (i >> 3) % 2 ? cols[0] : cols[1], .95)); }
