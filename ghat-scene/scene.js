// Ghat at dusk: one Three.js scene, built up in 9 stages.
// Every frame is a pure function of (seq, clock), so the video can be rendered offline, frame by frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/* ------------------------------------------------------------------ timeline */
const STAGES = [
  ['Plain boxes', 'Flat shapes, flat colours, flat light', 3.6],
  ['Procedural modeling', 'Code carves pillars, arches and layers', 4.2],
  ['PBR materials', 'Rough stone, grainy wood, shiny brass', 4],
  ['Instancing', '200 people, drawn in a handful of calls', 4.2],
  ['Shadow mapping', 'Low evening sun, long soft shadows', 4],
  ['Water shader', 'Moving waves and real reflections', 4],
  ['Emissive lighting', 'Night falls and the lamps come on', 5.4],
  ['Particle systems', 'Smoke, sparks and falling petals', 4],
  ['Bloom & color grading', 'Golden glow, deep blue shadows', 4],
];
const HERO = 4.6;
const STARTS = []; let acc = 0;
for (const s of STAGES) { STARTS.push(acc); acc += s[2]; }
const HERO_AT = acc, TOTAL = acc + HERO;
const WIPES = { 1: 'up', 2: 'side', 4: 'side', 5: 'down' };   // geometry / material / light / water changes wipe in

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/* ------------------------------------------------------------------ random + noise */
let seed = 7;
const R = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rr = (a, b) => a + (b - a) * R();
const pick = a => a[Math.floor(R() * a.length)];
const h2 = (x, y, s = 0) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const mod = (a, n) => ((a % n) + n) % n;
function vnoise(x, y, p, s) {           // tileable value noise, period p
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = h2(mod(xi, p), mod(yi, p), s), b = h2(mod(xi + 1, p), mod(yi, p), s), c = h2(mod(xi, p), mod(yi + 1, p), s), d = h2(mod(xi + 1, p), mod(yi + 1, p), s);
  return mix(mix(a, b, u), mix(c, d, u), v);
}
function fbm(x, y, p, s, o = 4) { let a = .5, r = 0, n = 0; for (let i = 0; i < o; i++) { r += a * vnoise(x, y, p, s + i); n += a; a *= .5; x *= 2; y *= 2; p *= 2; } return r / n; }

/* ------------------------------------------------------------------ renderer */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NoToneMapping;           // tone mapping happens in the final pass
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.info.autoReset = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(54.2, 9 / 16, .5, 400);
camera.setViewOffset(1080, 1920, 0, 125, 1080, 1920);   // lens shift: extra water at the bottom, where Shorts and Reels draw their own text
scene.fog = new THREE.Fog('#cfe3f2', 40, 190);

/* ------------------------------------------------------------------ PBR textures, painted by code */
function makeTex(size, fn, bump) {
  const H = new Float32Array(size * size), col = new Uint8Array(size * size * 4), orm = new Uint8Array(size * size * 4), nrm = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, o = fn(x / size, y / size);   // {h, c:[r,g,b] multiplier, r:roughness}
    H[i] = o.h;
    for (let k = 0; k < 3; k++) col[i * 4 + k] = clamp(o.c[k]) * 255;
    col[i * 4 + 3] = 255; orm[i * 4] = 255; orm[i * 4 + 1] = clamp(o.r) * 255; orm[i * 4 + 2] = 255; orm[i * 4 + 3] = 255;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, X = (d) => H[y * size + mod(x + d, size)], Y = (d) => H[mod(y + d, size) * size + x];
    let nx = (X(-1) - X(1)) * bump, ny = (Y(-1) - Y(1)) * bump, l = Math.hypot(nx, ny, 1);
    nrm[i * 4] = (nx / l * .5 + .5) * 255; nrm[i * 4 + 1] = (ny / l * .5 + .5) * 255; nrm[i * 4 + 2] = (1 / l * .5 + .5) * 255; nrm[i * 4 + 3] = 255;
  }
  const T = (d, srgb) => { const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: T(col, true), normalMap: T(nrm), roughnessMap: T(orm) };
}
function masonry(rows, cols, s) {
  return (u, v) => {
    const wob = (fbm(u * 16, v * 16, 16, s + 9, 2) - .5) * .09;
    const ry = v * rows + wob, row = Math.floor(ry), off = h2(mod(row, rows), 3, s) * .8 + (row & 1) * .5;
    const rx = u * cols + off + wob, c = Math.floor(rx), id = h2(mod(c, cols), mod(row, rows), s);
    const dx = Math.min(rx - c, 1 - rx + c) * rows / cols, dy = Math.min(ry - row, 1 - ry + row), e = Math.min(dx, dy);
    const edge = ss(.01, .075, e), f = fbm(u * 8, v * 8, 8, s + 1, 5), g = fbm(u * 64, v * 64, 64, s + 2, 2);
    const pit = ss(.62, .8, g) * .35, b = (.8 + id * .2) * (.74 + f * .46) * (.56 + .44 * edge) * (1 - pit * .3);
    const warm = (h2(mod(c, cols), mod(row, rows), s + 4) - .5) * .1;
    return { h: edge * (.75 + id * .25) + f * .35 - pit * .4, c: [b + warm * b, b, b - warm * b], r: .82 + f * .2 - edge * .06 };
  };
}
const TEX = {
  stone: makeTex(1024, masonry(8, 4, 11), 7),
  red: makeTex(1024, masonry(10, 5, 31), 7),
  plaster: makeTex(512, (u, v) => { const f = fbm(u * 5, v * 5, 5, 50, 5), g = fbm(u * 24, v * 3, 24, 60, 3), p = ss(.6, .72, fbm(u * 7, v * 7, 7, 70, 4)); const b = .74 + f * .36 - g * .12 - p * .1; return { h: f * .5 - p * .5, c: [b, b * (1 - p * .03), b * (1 - p * .08)], r: .9 }; }, 5),
  wood: makeTex(512, (u, v) => { const pl = Math.floor(v * 8), e = Math.min(v * 8 - pl, 1 - v * 8 + pl), g = fbm(u * 3, v * 60 + pl * 7, 60, 80, 4), b = (.55 + g * .5 + h2(pl, 1, 5) * .16) * (.4 + .6 * ss(0, .08, e)); return { h: g * .5 + ss(0, .1, e), c: [b, b * .97, b * .93], r: .55 + g * .3 }; }, 4),
  straw: makeTex(512, (u, v) => { const a = Math.sin(u * Math.PI * 64), b = Math.sin(v * Math.PI * 64), w = ((Math.floor(u * 32) + Math.floor(v * 32)) & 1) ? Math.abs(a) : Math.abs(b), f = fbm(u * 8, v * 8, 8, 90, 3), t = .55 + w * .3 + f * .2; return { h: w, c: [t, t * .98, t * .9], r: .95 }; }, 3),
  cloth: makeTex(256, (u, v) => { const w = Math.abs(Math.sin(u * Math.PI * 64) * Math.sin(v * Math.PI * 64)), f = fbm(u * 4, v * 4, 4, 95, 3), t = .72 + f * .28 + w * .06; return { h: w * .3 + f, c: [t, t, t], r: .9 }; }, 2),
  brass: makeTex(256, (u, v) => { const f = fbm(u * 6, v * 6, 6, 99, 4); return { h: f, c: [.8 + f * .2, .8 + f * .18, .8 + f * .1], r: .34 + f * .3 }; }, 1.2),
};
const TILE = { stone: 3.1, red: 3.0, plaster: 6, wood: 1.6, straw: 1.2, cloth: 2, brass: 1 };

/* two looks for each material: "flat" (stages 0-1) and "pbr" (stage 2+) */
const uWet = { value: 0 };
const grime = (amt) => (sh) => {   // weathering that follows the world, not the texture tile
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP;
float gh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y);}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
{vec2 q=vec2(vWP.x+vWP.z*.7,vWP.y);float s=gn(vec2(q.x*2.3,q.y*.22))*.6+gn(q*.45)*.6+gn(q*1.7+vWP.z)*.25;
diffuseColor.rgb*=mix(1.,.66+.5*s,${amt.toFixed(2)});
float wet=1.-smoothstep(.1,.95,vWP.y+.25*gn(q*2.));diffuseColor.rgb*=mix(vec3(1.),vec3(.42,.45,.36),wet);}`);
};
const MAT = {};
const mkMat = (k, tex, o = {}, g = 0) => {
  const flat = new THREE.MeshLambertMaterial({ vertexColors: true, side: o.side ?? THREE.FrontSide });
  const t = TEX[tex], pbr = new THREE.MeshStandardMaterial({ vertexColors: true, map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, metalness: 0, roughness: 1, ...o });
  if (o.ns) { pbr.normalScale.set(o.ns, o.ns); } delete pbr.ns;
  if (g) { pbr.onBeforeCompile = grime(g); pbr.customProgramCacheKey = () => 'g' + g; }
  MAT[k] = { flat, pbr, tile: TILE[tex] };
};
mkMat('stone', 'stone', {}, .8); mkMat('red', 'red', {}, .55); mkMat('plaster', 'plaster', {}, .8);
mkMat('wood', 'wood'); mkMat('straw', 'straw', { side: THREE.DoubleSide }); mkMat('cloth', 'cloth', { side: THREE.DoubleSide }); mkMat('brass', 'brass', { metalness: 1 });
const lampU = { value: 0 };   // 0 = lamps off, 1 = all lit
MAT.dark = { flat: new THREE.MeshLambertMaterial({ vertexColors: true }), tile: 1 }; MAT.dark.pbr = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35 });
const paneM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3, emissive: '#ff9a3c', emissiveIntensity: 0 });
const glassM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4, emissive: '#ffb45a', emissiveIntensity: 0 });
{ const n = 64, d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n - .5, v = y / n, g = Math.exp(-(u * u * 5 + (v - .3) ** 2 * 5)), i = (y * n + x) * 4; d[i] = 255 * clamp(.24 + g * .78); d[i + 1] = 255 * clamp(.12 + g * .72); d[i + 2] = 255 * clamp(.06 + g * .5); d[i + 3] = 255; } const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; paneM.emissiveMap = t; }
MAT.pane = { flat: paneM, pbr: paneM, tile: 1 }; MAT.glass = { flat: glassM, pbr: glassM, tile: 1 };

/* ------------------------------------------------------------------ geometry batches: everything static is merged per material */
const M4 = (x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
const _c = new THREE.Color();
class Batch {
  constructor() { this.parts = {}; this.stack = [new THREE.Matrix4()]; }
  at(m, f) { this.stack.push(this.stack.at(-1).clone().multiply(m)); f(); this.stack.pop(); }
  add(mat, geo, m, color, jitter = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m); g.applyMatrix4(this.stack.at(-1));
    const p = g.attributes.position, n = g.attributes.normal, N = p.count, uv = new Float32Array(N * 2), t = MAT[mat].tile, raw = mat === 'pane' && g.attributes.uv;
    const ou = R(), ov = mat === 'stone' || mat === 'red' ? Math.floor(R() * 8) / 8 : R();
    const col = new Float32Array(N * 3), old = g.attributes.shade; _c.set(color); const j = 1 + (R() - .5) * jitter;
    for (let i = 0; i < N; i += 3) {
      const ax = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2)), ay = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2)), az = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2));
      for (let k = i; k < i + 3; k++) {
        const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
        uv[k * 2] = (ay > ax && ay > az ? x : ax > az ? z : x) / t + ou; uv[k * 2 + 1] = (ay > ax && ay > az ? z : y) / t + ov;
        if (raw) { uv[k * 2] = raw.getX(k); uv[k * 2 + 1] = raw.getY(k); }
        const s = (old ? old.getX(k) : 1) * j; col[k * 3] = _c.r * s; col[k * 3 + 1] = _c.g * s; col[k * 3 + 2] = _c.b * s;
      }
    }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', p); o.setAttribute('normal', n);
    o.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.setAttribute('color', new THREE.BufferAttribute(col, 3));
    (this.parts[mat] ??= []).push(o);
  }
  box(mat, x, y, z, w, h, d, color, j = 0, ry = 0) { this.add(mat, BOX, M4(x, y + h / 2, z, ry, [w, h, d]), color, j); }   // y = bottom
  build(group) { for (const k in this.parts) { const m = new THREE.Mesh(mergeGeometries(this.parts[k]), MAT[k].flat); m.userData.mat = k; m.castShadow = k !== 'pane' && k !== 'glass'; m.receiveShadow = true; group.add(m); swap.push(m); } }
}
const swap = [];
const BOX = new THREE.BoxGeometry(1, 1, 1);

/* loft: a plan polygon pulled up through rows of [y, scale, shade]; zig-zag rows become carved mouldings */
function loft(poly, rows, cap = true) {
  const pos = [], sh = [], n = poly.length;
  const P = (i, r) => [poly[i % n][0] * r[1], r[0], poly[i % n][1] * r[1]];
  for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < n; i++) {
    const a = P(i, rows[k]), b = P(i + 1, rows[k]), c = P(i + 1, rows[k + 1]), d = P(i, rows[k + 1]), s = rows[k][2] ?? 1, t = rows[k + 1][2] ?? 1;
    pos.push(...a, ...b, ...c, ...a, ...c, ...d); sh.push(s, s, t, s, t, t);
  }
  if (cap) { const r = rows.at(-1); for (let i = 0; i < n; i++) { pos.push(...P(i, r), ...P(i + 1, r), 0, r[0], 0); sh.push(1, 1, 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('shade', new THREE.Float32BufferAttribute(sh, 1)); g.computeVertexNormals(); return g;
}
const sideF = [[-.8, .8], [-.62, .8], [-.62, .9], [-.34, .9], [-.34, 1], [.34, 1], [.34, .9], [.62, .9], [.62, .8]];
const RATHA = []; for (let q = 0; q < 4; q++) for (const [x, z] of sideF) { const a = q * Math.PI / 2; RATHA.push([x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)]); }
const ring = (n, f = () => 1) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, r = f(a, i); return [Math.sin(a) * r, Math.cos(a) * r]; });
const lathe = (pts, n = 14) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);

/* arches */
function archPts(w, h, cusps = 0, n = 26) {      // from bottom-left, over the point, to bottom-right
  const sp = h * .52, L = [[-w / 2, 0]];
  for (let i = 0; i <= n; i++) { const t = i / n, x = -w / 2 * Math.cos(t * Math.PI / 2) ** .9, y = sp + (h - sp) * (Math.sin(t * Math.PI / 2) * .8 + .2 * t ** 4); const c = cusps ? Math.abs(Math.sin(t * Math.PI * cusps)) * .055 * w : 0; L.push([x * (1 - c / w * 2), y - c]); }
  const Rr = L.slice(0, -1).reverse().map(([x, y]) => [-x, y]); return [...L, ...Rr];
}
const archCache = {};
function archGeo(w, h, rim, depth, cusps) {
  const key = [w, h, rim, depth, cusps].map(v => (+v).toFixed(2)).join(); if (archCache[key]) return archCache[key];
  const v = a => a.map(p => new THREE.Vector2(p[0], p[1]));
  const out = new THREE.Shape(v(archPts(w + rim * 2, h + rim * 1.3))); out.holes.push(new THREE.Path(v(archPts(w, h, cusps).map(([x, y]) => [x, Math.max(y, .001)]))));
  const pane = new THREE.ShapeGeometry(new THREE.Shape(v(archPts(w, h)))), U = pane.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) / w + .5, U.getY(i) / h);
  return archCache[key] = { frame: new THREE.ExtrudeGeometry(out, { depth, bevelEnabled: false }), pane };
}
function arch(b, mat, x, y, z, w, h, color, { rim = .16, depth = .22, cusps = 0, pane = 'dark', pc = '#1c1210', bars = 0 } = {}) {
  const g = archGeo(w, h, rim, depth, cusps);
  b.add(mat, g.frame, M4(x, y, z), color); if (pane) b.add(pane, g.pane, M4(x, y, z + .03), pc);
  if (bars) { for (let i = 1; i < bars; i++) b.box('wood', x - w / 2 + w * i / bars, y, z + .07, .05, h * (.72 + .22 * (1 - Math.abs(i / bars - .5) * 2)), .05, '#4a2c1a'); for (let i = 1; i < 3; i++) b.box('wood', x, y + h * i / 3.6, z + .07, w, .05, .05, '#4a2c1a'); }
}
const pillarG = lathe([[0, 0], [1.5, 0], [1.5, .05], [1.25, .07], [1.35, .1], [1, .13], [.92, .3], [1.02, .32], [1.02, .35], [.9, .37], [.84, .72], [1, .74], [1, .77], [.82, .8], [1.05, .86], [1.4, .9], [1.4, .93], [0, .93]], 12);
function pillar(b, mat, x, y, z, h, r, color) { b.add(mat, pillarG, M4(x, y, z, 0, [r, h, r]), color, .12); b.box(mat, x, y + h * .93, z, r * 3.1, h * .07, r * 3.1, color); }
const domeG = lathe([[1, 0], [1.04, .06], [1, .1], [1.08, .3], [1.02, .58], [.8, .86], [.48, 1.08], [.2, 1.2], [.08, 1.28], [0, 1.3]], 20);
const kalashG = lathe([[0, 0], [.5, 0], [.55, .1], [.3, .2], [.75, .45], [.85, .7], [.6, .95], [.25, 1.05], [.4, 1.2], [.2, 1.35], [.12, 1.8], [0, 2.3]], 12);
const amalaka = loft(ring(40, (a, i) => i % 2 ? 1 : .88), [[0, .72, .6], [.12, .92, .8], [.3, 1, 1], [.48, .92, 1], [.6, .7, .8]]);
function chhatri(b, mat, x, y, z, r, color, dome, dmat = 'red') {
  b.box(mat, x, y, z, r * 2.5, .18, r * 2.5, color);
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) pillar(b, mat, x + i * r * .85, y + .18, z + j * r * .85, r * 1.7, r * .11, color);
  b.box(mat, x, y + .18 + r * 1.7, z, r * 2.6, .16, r * 2.6, color); b.add(dmat, domeG, M4(x, y + .34 + r * 1.7, z, 0, r), dome); b.add('brass', kalashG, M4(x, y + .3 + r * 2.95, z, 0, r * .2), '#ffc75a');
}

/* nagara tower: ratha plan, curved profile, carved courses */
function shikhara(b, mat, x, y, z, w, h, courses, color, { kids = 0, gav = true, finial = true } = {}) {
  const s = t => (1 - .66 * t ** 1.9) * w / 2, rows = [], dy = h / courses;
  for (let i = 0; i < courses; i++) { const t = i / courses, a = s(t), Y = i * dy; rows.push([Y, a * .925, .5], [Y + dy * .22, a * .925, .62], [Y + dy * .24, a, 1.05], [Y + dy * .7, a * .995, 1], [Y + dy * .96, a * .955, .85]); }
  rows.push([h, s(1) * .9, .7]);
  b.add(mat, loft(RATHA, rows), M4(x, y, z), color);
  if (gav) for (let i = 2; i < courses - 2; i += 3) { const t = i / courses, a = s(t), aw = a * .5, ah = Math.min(dy * 2.3, aw * 1.35); for (let q = 0; q < 4; q++) b.at(M4(x, y, z, q * Math.PI / 2), () => arch(b, mat, 0, i * dy, a * .985, aw, ah, color, { rim: aw * .16, depth: .12 })); }
  const top = y + h;
  if (kids) for (let q = 0; q < 4; q++) b.at(M4(x, y, z, q * Math.PI / 2), () => {
    shikhara(b, mat, w * .36, 0, w * .36, w * .36, h * .36, Math.round(courses * .5), color, { gav: false });
    if (kids > 1) { shikhara(b, mat, 0, 0, w * .47, w * .4, h * .46, Math.round(courses * .55), color, { gav: false }); shikhara(b, mat, w * .27, h * .3, w * .27, w * .28, h * .3, Math.round(courses * .4), color, { gav: false }); }
  });
  if (finial) { const r = s(1); b.add(mat, lathe([[r * .7, 0], [r * .62, r * .3], [0, r * .3]], 16), M4(x, top, z), color); b.add(mat, amalaka, M4(x, top + r * .28, z, 0, [r * 1.25, r * 1.05, r * 1.25]), color); b.add('brass', kalashG, M4(x, top + r * .88, z, 0, r * .52), '#ffc75a'); }
}

/* ------------------------------------------------------------------ layout */
const base = new THREE.Group(), detail = new THREE.Group(), common = new THREE.Group(); scene.add(base, detail, common);
const PLAT = 1.1, STEP0 = -6, RISE = .36, RUN = .8, NSTEP = 28;
const groundY = z => z > STEP0 ? PLAT : PLAT + RISE * Math.min(NSTEP, Math.floor((STEP0 - z) / RUN) + 1);
const C = { sand: '#c69a68', sand2: '#b78655', red: '#b5402c', red2: '#c65a40', cream: '#ecd3a8', ochre: '#d3a23c', pink: '#d9776f', teal: '#6fa39a', rose: '#c4604f' };
const TZ = -14.2, TY = 5.2, BZ = -36, BY = PLAT + RISE * NSTEP;
const lanterns = [], litSpots = [], poles = [];

{ /* stage 0: plain boxes */
  const b = new Batch();
  b.box('stone', 0, -2, -3, 60, 2 + PLAT, 6, '#b08a62');
  for (let i = 0; i < 7; i++) b.box('stone', 0, -1, STEP0 - (i + .5) * 3.2, 60, 1 + PLAT + RISE * 4 * (i + 1), 3.2, i % 2 ? '#b98f66' : '#a87f58');
  b.box('stone', 0, 0, -44, 70, BY, 32, '#a87f58');
  b.box('stone', 0, 1, TZ + .8, 9.4, TY - 1, 11.6, '#c2946a');
  b.box('red', 0, TY, TZ, 6.4, 5.6, 6.4, '#bf6450');
  b.box('dark', 0, TY, TZ + 3.2, 2, 3.4, .1, '#33201a');
  for (let i = 0; i < 5; i++) b.box('red', 0, TY + 5.6 + i * 2.1, TZ, 5.6 - i * 1.0, 2.1, 5.6 - i * 1.0, i % 2 ? '#c47460' : '#b5402c');
  b.box('stone', 0, BY, BZ, 15, 9, 13, '#c79664'); for (let i = 0; i < 4; i++) b.box('stone', 0, BY + 9 + i * 4, BZ, 12.6 - i * 2.5, 4, 11.6 - i * 2.2, i % 2 ? '#cb9d72' : '#c1743f');
  for (const s of [-1, 1]) { b.at(M4(s * 15.6, 0, -27, s * -.1), () => { b.box('plaster', 0, 4, 0, 11, s < 0 ? 24 : 22, 12, s < 0 ? '#c9a23f' : '#dd8580'); b.box('plaster', 0, s < 0 ? 28 : 26, 0, 11.8, .5, 12.8, '#ecd3a8'); }); b.box('stone', s * 9.8, -1, -1.2, 6, 3.9, 6, '#a67c55'); }
  b.build(base);
}

{ /* stage 1+: the same places, modelled by code */
  const b = new Batch();
  // river wall, platform and steps
  b.box('stone', 0, -2, -3, 60, 2 + PLAT - .16, 6, '#a98660'); b.box('stone', 0, PLAT - .16, -2.92, 60, .16, 6.16, '#c4a27a'); b.box('plaster', 0, PLAT - .42, .03, 60, .2, .06, '#a8322a');
  b.box('stone', 0, -2, .5, 60, 2.25, 1, '#8c7050');
  for (let i = 0; i < NSTEP; i++) { const y = PLAT + RISE * i, z = STEP0 - i * RUN, c = i % 7 === 3 ? '#b58a66' : '#b8946c'; for (const s of [-1, 1]) { b.box('stone', s * 15, y - 1, z - RUN * .7, 30, 1 + RISE - .07, RUN * 1.4, c, .16); b.box('stone', s * 15, y + RISE - .07, z - RUN * .7 + .06, 30, .07, RUN * 1.4 + .06, '#cdab82', .14); } if (i % 7 === 3) b.box('plaster', 0, y + .02, z + .015, 60, .15, .03, '#a8322a'); }
  b.box('stone', 0, 0, -44.4, 70, BY, 32, '#b08d66');

  // red temple: plinth, sanctum, porch, tower
  b.add('stone', loft(RATHA, [[1, 1, .6], [2.4, 1, .9], [2.5, 1.03, 1], [2.8, 1.03, 1], [2.9, .97, .55], [3.3, .97, .7], [3.4, 1.02, 1], [3.65, 1.02, 1], [3.75, .95, .55], [4.4, .95, .8], [4.55, 1, 1], [TY, 1, 1]].map(([y, s, k]) => [y, s * 5.1, k])), M4(0, 0, TZ), '#c79f72');
  b.box('stone', 0, 1.4, TZ + 5.2, 7.6, TY - 1.4, 2.6, '#c19a6f'); b.box('stone', 0, TY - .16, TZ + 5.2, 7.9, .17, 2.9, '#d6b186');
  for (let i = 0; i < 12; i++) { b.box('stone', 0, .8, TZ + 6.7 + i * .34, 3.1, TY - .87 - (i + 1) * .32, .36, '#c39d72', .12); b.box('stone', 0, TY - .07 - (i + 1) * .32, TZ + 6.72 + i * .34, 3.16, .07, .4, '#dcb98e', .1); }
  for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) { const h = TY - .9 - i * .96 + .35; b.box('red', s * 1.78, .8, TZ + 7.05 + i * 1.02, .42, h - .3, 1.03, C.red2); b.box('stone', s * 1.78, .5 + h, TZ + 7.05 + i * 1.02, .54, .1, 1.07, C.cream); } b.add('brass', kalashG, M4(s * 1.78, 1.9, TZ + 10.1, 0, .24), '#ffc75a'); }
  const W = [[0, 1.08, .8], [.35, 1.08, 1], [.42, 1.0, .5], [.6, 1.0, .6], [.66, 1.05, 1], [.9, 1.05, 1], [.98, .96, .55], [2.6, .96, 1], [2.66, 1, 1], [2.86, 1, 1], [2.94, .96, .55], [4.3, .96, 1], [4.4, 1.02, 1], [4.6, 1.02, 1], [4.68, .97, .5], [4.86, .97, .6], [4.95, 1.12, 1], [5.2, 1.16, 1], [5.35, 1.05, .8], [5.6, .98, .7]];
  b.add('red', loft(RATHA, W.map(([y, s, k]) => [y, s * 3.05, k])), M4(0, TY, TZ), C.red);
  for (let q = 0; q < 4; q++) b.at(M4(0, TY, TZ, q * Math.PI / 2), () => { for (const s of [-1, 1]) { pillar(b, 'stone', s * 2.42, .95, 2.62, 3.4, .16, C.cream); pillar(b, 'stone', s * 1.42, .95, 2.86, 3.4, .14, C.cream); arch(b, 'stone', s * 1.95, 1.5, 2.66, .5, 1.5, C.cream, { rim: .09, depth: .14, pc: '#4a1a14' }); } if (q) arch(b, 'stone', 0, 1.1, 2.94, 1.3, 2.8, C.cream, { cusps: 3 }); });
  shikhara(b, 'red', 0, TY + 5.6, TZ, 5.9, 10.6, 24, C.red2, { kids: 2 });
  { // porch
    const z = TZ + 4.9; for (const s of [-1, 1]) for (const k of [0, 1]) pillar(b, 'stone', s * (k ? 2.35 : 1.45), TY, z + .9, 3.7, .2, C.cream);
    for (const s of [-1, 1]) pillar(b, 'stone', s * 2.35, TY, z - .9, 3.7, .2, C.cream);
    b.box('red', 0, TY + 3.7, z, 5.6, .35, 2.6, C.red); b.box('stone', 0, TY + 4.05, z, 6.1, .16, 3.1, C.cream);
    for (let i = 0; i < 5; i++) b.box('red', 0, TY + 4.2 + i * .34, z - i * .12, 5.4 - i * .85, .24, 2.6 - i * .3, i % 2 ? C.red2 : C.red), b.box('red', 0, TY + 4.44 + i * .34, z - i * .12, 5.1 - i * .85, .11, 2.4 - i * .3, '#7c281d');
    b.add('brass', kalashG, M4(0, TY + 5.9, z - .3, 0, .36), '#ffc75a');
    arch(b, 'stone', 0, TY, z + .72, 2.3, 3.35, C.cream, { rim: .24, depth: .24, cusps: 4, pane: null });
    arch(b, 'stone', 0, TY + .1, TZ + 3.2, 1.5, 2.9, '#e9b25a', { rim: .2, depth: .3, cusps: 3, pane: 'pane', pc: '#2a1512' });
    b.add('brass', lathe([[0, .5], [.08, .48], [.14, .3], [.18, .1], [.26, 0], [0, .02]], 14), M4(0, TY + 2.35, z + 1.05, 0, 1.2), '#ffc75a'); b.box('brass', 0, TY + 2.9, z + 1.05, .03, .8, .03, '#ffc75a');
    for (const s of [-1, 1]) lanterns.push([s * 1.9, TY + 2.6, z + 1.35, 0, 1]);
  }
  poles.push([0, TY + 19.0, TZ, 3.2, 2.3, 1]);

  // sandstone temple behind
  b.add('stone', loft(RATHA, [[0, 1.08, .8], [.8, 1.08, 1], [.95, 1, .5], [1.4, 1, .6], [1.5, 1.05, 1], [2, 1.05, 1], [2.1, .97, .5], [5, .97, 1], [5.1, 1.02, 1], [5.5, 1.02, 1], [5.6, .97, .5], [8, .97, 1], [8.1, 1.08, 1], [8.7, 1.12, 1], [9, 1, .6]].map(([y, s, k]) => [y, s * 7.3, k])), M4(0, BY, BZ), C.sand);
  for (const s of [-1, 1]) for (const [x, z] of [[6.3, 6], [4.4, 6.9], [2.9, 7.3]]) pillar(b, 'stone', s * x, BY + 1.5, BZ + z, 6.6, .32, '#dcb98c');
  for (const s of [-1, 1]) { arch(b, 'stone', s * 5.3, BY + 2.4, BZ + 6.3, 1.2, 3.8, '#dcb98c', { rim: .2, depth: .3, cusps: 3, pane: 'pane', pc: '#231511' }); lanterns.push([s * 4.4, BY + 6, BZ + 7.6, 0, 1.3, 1]); }
  shikhara(b, 'stone', 0, BY + 9, BZ, 13.4, 12.4, 24, C.sand, { kids: 2 });
  poles.push([0, BY + 24.2, BZ, 3.2, 2.6, 1]);
  for (const s of [-1, 1]) shikhara(b, 'stone', s * 9.6, BY + 2, BZ + 1, 4.6, 9.5, 16, C.sand2, { kids: 1 }), b.box('stone', s * 9.6, BY, BZ + 1, 4.6, 2.1, 4.6, C.sand2);

  // haveli buildings
  const facade = (w, floors, fh, bays, trim, o) => {
    for (let f = 0; f < floors; f++) {
      const y = f * fh; b.box('plaster', 0, y + fh - .34, .1, w + .3, .18, .62, trim); b.box('plaster', 0, y + fh - .16, .06, w + .5, .12, .9, trim); b.box('plaster', 0, y + fh - .6, .04, w, .1, .2, trim);
      for (let i = 0; i < w / .5; i++) b.box('plaster', -w / 2 + .25 + i * .5, y + fh - .56, .14, .12, .24, .3, trim);
      for (let k = 0; k <= bays; k++) { const x = -w / 2 + w * k / bays; b.box('plaster', clamp(x, -w / 2 + .2, w / 2 - .2), y, .07, .32, fh - .5, .2, trim); }
      for (let k = 0; k < bays; k++) {
        const x = -w / 2 + w * (k + .5) / bays, ww = Math.min(1.35, w / bays * .5), lit = R() < .62, bal = f > 0 && (f + k + o) % 2 === 0;
        arch(b, 'plaster', x, y + (bal ? .35 : 1.0), .02, ww, fh * (bal ? .66 : .5), trim, { rim: .17, depth: .24, cusps: 3, pane: lit ? 'pane' : 'dark', pc: '#2b1c1a', bars: 4 });
        if (bal) { const bw = w / bays * .86; b.box('plaster', x, y + .1, .55, bw, .16, 1.15, trim); for (const s of [-1, 1]) b.box('wood', x + s * bw * .36, y - .35, .35, .16, .46, .6, '#6b4027'); for (let i = 0; i <= 8; i++) pillar(b, 'plaster', x - bw / 2 + .08 + i * (bw - .16) / 8, y + .26, 1.05, .68, .045, trim); b.box('plaster', x, y + .93, 1.05, bw, .09, .16, trim);
          if ((k + o) % 3 === 0) { for (const s of [-1, 1]) pillar(b, 'plaster', x + s * bw * .44, y + 1, 1.0, fh * .56, .07, trim); b.box('red', x, y + 1 + fh * .56, .6, bw * 1.08, .13, 1.3, trim); b.add('red', domeG, M4(x, y + 1.12 + fh * .56, .5, 0, [bw * .46, bw * .34, .55]), C.rose); } }
        else if (f && lit) b.box('plaster', x, y + .86, .16, ww * 1.6, .12, .4, trim);
      }
    }
  };
  const haveli = (x, z, ry, w, d, floors, fh, y0, wall, trim, o) => b.at(M4(x, y0, z, ry), () => {
    const h = floors * fh, s = Math.sign(x); b.box('plaster', 0, 0, 0, w, h, d, wall); b.box('stone', 0, -4, 0, w + .8, 4.6, d + .8, '#b08d66');
    b.at(M4(0, 0, d / 2), () => facade(w, floors, fh, 3, trim, o)); b.at(M4(-s * w / 2, 0, 0, -s * Math.PI / 2), () => facade(d, floors, fh, 4, trim, o + 1));
    for (let i = 0; i <= w / .62; i++) b.box('plaster', -w / 2 + i * .62, h, d / 2, .34, .8, .22, trim); b.box('plaster', 0, h + .75, d / 2, w + .3, .14, .4, trim);
    for (let i = 0; i <= d / .62; i++) b.box('plaster', -s * w / 2, h, -d / 2 + i * .62, .22, .8, .34, trim); b.box('plaster', -s * w / 2, h + .75, 0, .4, .14, d + .3, trim);
    chhatri(b, 'plaster', -s * (w / 2 - 1.5), h + .3, d / 2 - 1.5, 1.25, trim, o ? C.rose : '#b8432e');
    for (const [lx, ly] of [[-s * w * .335, fh * 1.62], [s * w * 0.0, fh * 2.62]]) { const v = new THREE.Vector3(lx, ly, d / 2 + .5).applyMatrix4(M4(x, y0, z, ry)); lanterns.push([v.x, v.y, v.z, ry, 1.15, ly < fh * 2 ? 1 : 0]); }
    for (const k of [.2, -.28]) { const v = new THREE.Vector3(-s * (w / 2 + .5), fh * (k > 0 ? 1.62 : 2.62), d * k).applyMatrix4(M4(x, y0, z, ry)); lanterns.push([v.x, v.y, v.z, ry - s * Math.PI / 2, 1.15, k > 0 ? 1 : 0]); }
  });
  haveli(-15.4, -25, .1, 11, 12, 5, 4.1, 7.4, C.ochre, '#efdcb4', 0); haveli(15.4, -26, -.1, 11, 12, 5, 3.8, 7.4, C.pink, '#f4dfc4', 1);
  haveli(-21, -46, 0, 13, 10, 5, 4.6, BY, C.teal, '#e6dcc0', 1); haveli(21, -47, 0, 13, 10, 5, 4.4, BY, '#c98d4a', '#f0dcb8', 0);

  // river bastions with pavilions
  const octo = ring(8, () => 1).map(([x, z]) => { const a = Math.PI / 8; return [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)]; });
  for (const s of [-1, 1]) { b.add('stone', loft(octo, [[-2, 3.5, .7], [2.0, 3.3, 1], [2.08, 3.5, 1], [2.3, 3.5, 1], [2.36, 3.3, .6], [2.7, 3.3, .9], [2.75, 3.55, 1], [3.0, 3.55, 1]]), M4(s * 9.9, 0, -1.6), '#b8926a'); chhatri(b, 'stone', s * 9.9, 3.0, -1.6, 1.45, '#d8b487', '#b5402c'); }

  // front row: five aarti tables, tiered brass lamps, two fire bowls
  for (const x of [-4.6, -2.3, 0, 2.3, 4.6]) { b.box('wood', x, PLAT, -1.75, 1.35, .3, 1.2, '#8a5230'); b.box('cloth', x, PLAT + .3, -1.75, 1.25, .05, 1.1, '#b3202c'); b.box('cloth', x, PLAT + .1, -1.13, 1.25, .22, .03, '#f0a21c'); }
  const tier = lathe([[0, 0], [.34, 0], [.36, .05], [.1, .12], [.05, .3], [.08, .36], [.05, .5], [.3, .56], [.31, .6], [.05, .64], [.05, .88], [.23, .93], [.24, .97], [.04, 1], [.04, 1.2], [.16, 1.25], [.17, 1.29], [.03, 1.32], [.03, 1.5], [0, 1.6]], 16);
  for (const x of [-3.45, -1.15, 1.15, 3.45]) { b.add('brass', tier, M4(x, PLAT, -.95), '#ffc75a'); for (const [y, r, n] of [[.6, .27, 9], [.97, .2, 7], [1.29, .13, 5]]) for (let i = 0; i < n; i++) { const a = i / n * 6.283; litSpots.push([x + Math.cos(a) * r, PLAT + y, -.95 + Math.sin(a) * r, .13, 0]); } }
  for (const s of [-1, 1]) { b.add('brass', lathe([[0, 0], [.4, 0], [.34, .08], [.12, .2], [.12, .34], [.5, .5], [.66, .74], [.6, .74], [.4, .56], [0, .5]], 18), M4(s * 5.9, PLAT, -1.1), '#d99a3c'); }

  // boats
  const boat = (x, z, ry, c1, c2) => { const g = new THREE.Group(); const bb = new Batch(), L = 7.4, n = 22, pos = [], sec = 7;
    const hull = (t, k, off) => { const u = t * 2 - 1, w = (1 - Math.abs(u) ** 2.6) * .95 + .03, a = (k / (sec - 1)) * Math.PI, sheer = .75 + .75 * Math.abs(u) ** 2.6; return [u * L / 2 * (1 + .05 * Math.sin(a) * -1), -(Math.sin(a) ** .8) * .55 * (1 - .5 * Math.abs(u) ** 3) + sheer * Math.abs(Math.cos(a)) ** 1.6 + off, -Math.cos(a) * (w - off * .6)]; };
    const skin = (off, flip) => { const p = []; for (let i = 0; i < n; i++) for (let k = 0; k < sec - 1; k++) { const a = hull(i / n, k, off), b2 = hull((i + 1) / n, k, off), c = hull((i + 1) / n, k + 1, off), d = hull(i / n, k + 1, off); flip ? p.push(...a, ...c, ...b2, ...a, ...d, ...c) : p.push(...a, ...b2, ...c, ...a, ...c, ...d); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.computeVertexNormals(); return G; };
    bb.add('wood', skin(0, true), M4(), c1); bb.add('wood', skin(.07, false), M4(), '#a8713f');
    for (const s of [0, sec - 1]) for (let i = 0; i < n; i++) { const a = new THREE.Vector3(...hull(i / n, s, .02)), c = new THREE.Vector3(...hull((i + 1) / n, s, .02)), d = c.clone().sub(a), l = d.length(); const m = new THREE.Matrix4().compose(a.clone().add(c).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize()), new THREE.Vector3(l * 1.06, .1, .14)); bb.add('wood', BOX, m, c2); }
    for (const u of [-2, -.7, .7, 2]) bb.box('wood', u, .5, 0, .42, .07, Math.abs(u) > 1 ? 1.1 : 1.3, '#b9824c'); const q = x < 0 ? 1 : -1; bb.box('wood', q * 2.5, .3, 0, .08, 2.0, .08, '#8a5a34'); bb.box('brass', q * 2.5, 2.3, 0, .5, .06, .5, '#b8822c'); bb.box('glass', q * 2.5, 1.86, 0, .26, .42, .26, '#e9d6ad'); bb.box('brass', q * 2.5, 1.8, 0, .36, .06, .36, '#b8822c');
    bb.build(g); g.traverse(m => { if (m.isMesh) m.userData.boat = 1; }); g.position.set(x, .12, z); g.rotation.y = ry; g.userData.ph = x; common.add(g); return g; };
  scene.userData.boats = [boat(-5.6, 6.6, .28, '#b02a20', '#f0c040'), boat(6.0, 8.6, -.34, '#1f5fa8', '#f4e6c8')];

  // umbrellas, flag poles, tree trunk
  scene.userData.umb = [[-6.9, -4.1, 1.9, .06], [6.8, -4.2, 1.9, -.05], [-7.4, -10.2, 1.7, -.05], [7.6, -11.4, 1.7, .07], [-6.6, -16.6, 1.6, .06], [7.0, -18.2, 1.6, -.06]];
  for (const [x, z, r, t] of scene.userData.umb) { const y = groundY(z); b.at(M4(x, y, z, 0, 1, .05, t), () => { b.box('wood', 0, 0, 0, .09, 3.0, .09, '#7a4d2b'); const n = 24, p = ring(n, (a, i) => i % 2 ? 1 : .965); b.add('straw', loft(p, [[2.42, r], [2.72, r * .72, .95], [2.93, r * .38, .9], [3.05, .06, .8]]), M4(), '#dcb866'); b.add('cloth', loft(p, [[2.28, r * 1.005, .8], [2.43, r]], false), M4(), pick(['#b3202c', '#e08a1a'])); b.add('brass', kalashG, M4(0, 3.02, 0, 0, .1), '#ffc75a'); }); b.box('wood', x, y, z + .4, 1.5, .24, 1.1, '#8a5230'); }
  for (const [x, z, h, s] of [[-5.5, -7.4, 6, 1], [5.4, -8.3, 6.4, 1], [-8.6, -13.5, 6, 1], [8.8, -15.4, 6, 1]]) poles.push([x, groundY(z), z, h, 1.7, s]);
  for (const [x, y, z, h] of poles) b.box('wood', x, y, z, .09, h, .09, '#6b4027');
  b.build(detail);
}

/* ---- stage 0 stand-ins for props so the first frame is not empty */
{ const b = new Batch(); for (const [x, z, r] of scene.userData.umb) { const y = groundY(z); b.box('wood', x, y, z, .1, 2.5, .1, '#7a4d2b'); b.box('straw', x, y + 2.4, z, r * 1.7, .25, r * 1.7, '#d8b25a'); } b.build(base); }

{ const b = new Batch(); for (const [x, z, ry, c] of [[-5.6, 6.6, .28, '#b02a20'], [6.0, 8.6, -.34, '#1f5fa8']]) b.at(M4(x, 0, z, ry), () => { b.box('wood', 0, -.4, 0, 6.6, 1.2, 1.8, '#9a6238'); b.box('wood', 0, .8, 0, 6.8, .16, 2.0, c); }); b.build(base); }

/* ---- flags */
const flags = poles.map(([x, y, z, h, w], i) => { const g = new THREE.PlaneGeometry(1, 1, 14, 6); const p = g.attributes.position, rest = []; for (let k = 0; k < p.count; k++) { const u = p.getX(k) + .5, v = p.getY(k); rest.push([u, v * (1 - u * .96)]); } g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3)); const m = new THREE.Mesh(g, MAT.cloth.flat); const c = new THREE.Color(i % 3 === 1 ? '#d42a1e' : '#f47a12'); for (let k = 0; k < p.count; k++) g.attributes.color.setXYZ(k, c.r, c.g, c.b); m.userData.mat = 'cloth'; m.position.set(x, y + h - w * .32, z); m.userData.f = { rest, w, ph: i * 1.7 }; m.castShadow = true; m.receiveShadow = true; common.add(m); swap.push(m); return m; });
function waveFlags(t) { for (const m of flags) { const { rest, w, ph } = m.userData.f, p = m.geometry.attributes.position; rest.forEach(([u, v], k) => p.setXYZ(k, u * w, v * w * .62 - u * u * .1 * w + Math.sin(u * 4 - t * 3.4 + ph) * .05 * u * w, Math.sin(u * 6.5 - t * 5 + ph) * .16 * u * w)); p.needsUpdate = true; m.geometry.computeVertexNormals(); } }

/* ------------------------------------------------------------------ instancing helpers */
const O = new THREE.Object3D();
function inst(geo, mat, list, group, set) { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((e, i) => { O.position.set(0, 0, 0); O.rotation.set(0, 0, 0); O.scale.set(1, 1, 1); const c = set(e, O, i); O.updateMatrix(); m.setMatrixAt(i, O.matrix); if (c) m.setColorAt(i, _c.set(c)); }); m.frustumCulled = false; group.add(m); return m; }

/* marigold garlands (part of the modelled detail) */
{ const beads = []; const swag = (a, b, sag, sp = .15, s = .1) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 1.1, n = Math.max(6, Math.round(L / sp)); for (let i = 0; i <= n; i++) { const t = i / n; beads.push([mix(a[0], b[0], t), mix(a[1], b[1], t) - sag * 4 * t * (1 - t), mix(a[2], b[2], t), s * rr(.88, 1.15), i]); } };
  for (let i = 0; i < 9; i++) { const x0 = -6.75 + i * 1.5; swag([x0, PLAT - .02, .1], [x0 + 1.5, PLAT - .02, .1], .36, .145, .095); }
  const z = TZ + 6.1; for (let i = 0; i < 4; i++) swag([-2.4 + i * 1.2, TY + 3.72, z], [-1.2 + i * 1.2, TY + 3.72, z], .4, .14, .09); for (const s of [-1, 1]) swag([s * 2.4, TY + 3.7, z + .02], [s * 2.42, TY + 1.7, z + .02], 0, .14, .09);
  for (const [x, uz, r] of scene.userData.umb) { const y = groundY(uz) + 2.3; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, c = (i + 1) / 10 * 6.283; swag([x + Math.sin(a) * r, y, uz + Math.cos(a) * r], [x + Math.sin(c) * r, y, uz + Math.cos(c) * r], .2, .14, .075); } }
  for (const s of [-1, 1]) { swag([s * 3, TY + 5.4, TZ + 3], [s * 9.9, 16.5, -18.6], 1.6, .24, .13); swag([s * 2.6, TY + 5.3, TZ + 3], [s * 9.9, 12.2, -19], 1.5, .24, .13); }
  const mf = new THREE.MeshLambertMaterial(), mp = new THREE.MeshStandardMaterial({ roughness: .95 }); const g = inst(new THREE.IcosahedronGeometry(1, 1), mf, beads, detail, (e, o) => { o.position.set(e[0], e[1], e[2]); o.scale.setScalar(e[3]); return e[4] % 7 < 5 ? '#f59a12' : '#ffc928'; }); g.castShadow = true; g.receiveShadow = true; g.userData.own = [mf, mp]; swap.push(g); }

/* peepal tree on the left terrace, one instanced leaf */
{ const b = new Batch(), tips = []; const branch = (p, d, l, r, n) => { const e = p.clone().addScaledVector(d, l), m = new THREE.Matrix4().compose(p.clone().add(e).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), new THREE.Vector3(1, l, 1)); b.add('wood', new THREE.CylinderGeometry(r * .7, r, 1, 7), m, '#6a4a34'); if (n < 2) tips.push(e); if (n) for (let i = 0; i < 3; i++) branch(e, d.clone().add(new THREE.Vector3(rr(-.8, .8), rr(-.1, .5), rr(-.8, .8))).normalize(), l * .74, r * .62, n - 1); };
  branch(new THREE.Vector3(-8.4, groundY(-21) - .5, -21.2), new THREE.Vector3(-.1, 1, .05).normalize(), 3.1, .36, 3); b.build(detail);
  const leaves = []; for (const t of tips) for (let i = 0; i < 34; i++) { const a = R() * 6.283, y = rr(-1, 1), q = Math.sqrt(1 - y * y), r = rr(.5, 1.25); leaves.push([t.x + Math.cos(a) * q * r, t.y + y * r * .75, t.z + Math.sin(a) * q * r]); }
  const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(.5, .1, .28, .55); s.quadraticCurveTo(.1, .75, 0, 1.1); s.quadraticCurveTo(-.1, .75, -.28, .55); s.quadraticCurveTo(-.5, .1, 0, 0);
  const mf = new THREE.MeshLambertMaterial({ side: 2 }), mp = new THREE.MeshStandardMaterial({ side: 2, roughness: .6 }), g = inst(new THREE.ShapeGeometry(s, 3), mf, leaves, detail, (e, o) => { o.position.set(...e); o.rotation.set(rr(-1.5, 1.5), rr(0, 6.28), rr(-1.5, 1.5)); o.scale.setScalar(rr(.3, .5)); return pick(['#4d7a2a', '#3c6624', '#64903a', '#2f5420']); }); g.castShadow = true; g.receiveShadow = true; g.userData.own = [mf, mp]; swap.push(g); }

/* ------------------------------------------------------------------ stage 3: 200 people */
const crowd = new THREE.Group(); scene.add(crowd); const crowdSets = []; const priests = [];
{ const body = (rows, folds, amp) => { const n = 20, p = [], idx = []; rows.forEach(([y, rx, rz, f = 0, ox = 0, oz = 0]) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283, k = 1 + Math.sin(a * folds) * amp * f; p.push(Math.sin(a) * rx * k + ox, y, Math.cos(a) * rz * k + oz); } }); for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n; idx.push(a, b, b + n, a, b + n, a + n); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); const q = g.toNonIndexed(); return q; };
  const limb = (a, b, r) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CapsuleGeometry(r, d.length(), 3, 8); g.applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); return g; };
  const ball = (x, y, z, sx, sy = sx, sz = sx) => new THREE.SphereGeometry(1, 14, 10).applyMatrix4(M4(x, y, z, 0, [sx, sy, sz]));
  const mg = l => mergeGeometries(l.map(g => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); return g; }));
  const sari = [[0, .27, .23, 1], [.12, .25, .21, 1], [.6, .21, .17, .8], [.95, .165, .125, .2], [1.12, .175, .13, 0], [1.28, .2, .125, 0], [1.38, .15, .09, 0], [1.44, .06, .06, 0]];
  const kurta = [[.42, .24, .18, .6], [.7, .205, .155, .4], [1, .185, .13, .1], [1.2, .215, .135, 0], [1.34, .215, .125, 0], [1.42, .14, .09, 0], [1.47, .065, .065, 0]];
  const legs = body([[0, .19, .13, .7], [.2, .2, .14, .6], [.6, .19, .14, .3]], 6, .12), seat = [[0, .44, .4, .4], [.12, .46, .4, .4], [.26, .3, .24, .3], [.42, .19, .15, .1], [.62, .2, .14, 0], [.78, .21, .125, 0], [.87, .13, .09, 0], [.92, .06, .06, 0]];
  const skinM = new THREE.MeshStandardMaterial({ roughness: .7 }), clothM = new THREE.MeshStandardMaterial({ roughness: .88, side: 2 }), hairM = new THREE.MeshStandardMaterial({ roughness: .5 });
  const head = y => [ball(0, y, .015, .1, .128, .112), limb([0, y - .22, 0], [0, y - .08, 0], .045)];
  const dot = (x, y, z, sx, sy, sz) => new THREE.SphereGeometry(1, 7, 5).applyMatrix4(M4(x, y, z, 0, [sx, sy, sz]));
  const face = (y, z, veil) => [-1, 1].flatMap(s => [dot(s * .036, y + .012, z, .0125, .0145, .008), dot(s * .038, y + .042, z - .002, .021, .0045, .007)]).concat(dot(0, y - .052, z - .004, .021, .005, .007), veil ? [] : [dot(0, y - .034, z, .03, .007, .008)]);
  const V = {
    sari: { cloth: mg([body(sari, 11, .09), limb([.2, 1.33, 0], [.25, 1.06, .04], .052), limb([-.2, 1.33, 0], [-.25, 1.06, .04], .052)]), trim: mg([body([[.5, .235, .19, .5, -.02], [.95, .19, .15, .2, -.02], [1.3, .215, .14, 0, -.01], [1.47, .13, .125, 0, 0, -.03], [1.66, .142, .152, 0, 0, -.035], [1.77, .1, .11, 0, 0, -.035], [1.8, .02, .02, 0, 0, -.03]].map(r => r), 9, .06)]), skin: mg([ball(0, 1.62, .06, .1, .125, .1), limb([.25, 1.04, .04], [.12, .98, .2], .036), limb([-.25, 1.04, .04], [-.12, .98, .2], .036)]), hair: mg([ball(0, 1.68, .012, .108, .085, .11), ...face(1.62, .154, true)]) },
    man: { cloth: mg([body(kurta, 7, .08), limb([.21, 1.36, 0], [.27, 1.04, .02], .055), limb([-.21, 1.36, 0], [-.27, 1.04, .02], .055), legs.clone()]), trim: mg([new THREE.TorusGeometry(.098, .05, 8, 16).applyMatrix4(M4(0, 1.735, 0, 0, 1, 1.45)), ball(0, 1.76, 0, .1, .07, .1), limb([.12, 1.43, .08], [-.17, .98, .13], .045), limb([.12, 1.43, -.06], [-.17, .98, -.12], .045)]), skin: mg([...head(1.63), limb([.27, 1.02, .02], [.24, .8, .12], .036), limb([-.27, 1.02, .02], [-.24, .8, .12], .036), ball(.08, .03, .08, .05, .035, .12), ball(-.08, .03, .08, .05, .035, .12)]), hair: mg([ball(0, 1.665, -.02, .104, .1, .108), ...face(1.63, .12)]) },
    youth: { cloth: mg([body(kurta, 7, .08), limb([.21, 1.36, 0], [.26, 1.08, .03], .055), limb([-.21, 1.36, 0], [-.26, 1.08, .03], .055)]), trim: mg([legs.clone(), limb([.1, 1.44, .05], [.12, .95, .13], .05), limb([-.1, 1.44, .05], [-.12, .95, .13], .05)]), skin: mg([...head(1.63), limb([.26, 1.06, .03], [.05, 1.12, .2], .036), limb([-.26, 1.06, .03], [-.05, 1.12, .2], .036), ball(.08, .03, .08, .05, .035, .12), ball(-.08, .03, .08, .05, .035, .12)]), hair: mg([ball(0, 1.69, -.022, .11, .1, .118), ...face(1.63, .12, true)]) },
    priest: { cloth: mg([body(kurta, 7, .08), limb([-.21, 1.36, 0], [-.26, 1.08, .03], .055)]), trim: mg([legs.clone(), limb([.1, 1.44, .05], [.12, .95, .13], .05), limb([-.1, 1.44, .05], [-.12, .95, .13], .05), dot(0, 1.695, .118, .006, .024, .006)]), skin: mg([...head(1.63), dot(0, 1.622, .128, .014, .022, .014), limb([-.26, 1.06, .03], [-.1, 1.2, .24], .036), ball(-.09, 1.21, .25, .04, .045, .04), ball(.08, .03, .08, .05, .035, .12), ball(-.08, .03, .08, .05, .035, .12)]), hair: mg([ball(0, 1.69, -.022, .11, .1, .118), ...face(1.63, .12)]) },
    seated: { cloth: mg([body(seat, 5, .1), limb([.2, .8, 0], [.28, .5, .08], .055), limb([-.2, .8, 0], [-.28, .5, .08], .055)]), trim: mg([limb([.13, .88, .07], [-.16, .45, .15], .05), limb([.13, .88, -.06], [-.16, .45, -.12], .05)]), skin: mg([...head(1.08), limb([.28, .48, .08], [.16, .32, .28], .036), limb([-.28, .48, .08], [-.16, .32, .28], .036)]), hair: mg([ball(0, 1.135, -.02, .108, .098, .114), ball(0, 1.22, -.05, .05), ...face(1.08, .12)]) },
  };
  const bright = ['#d42a4a', '#e8641c', '#f2b21c', '#1f8f6a', '#2a6fc0', '#8a35a8', '#e0408c', '#c81e2e', '#14a0a0', '#f08a1c', '#5a3fb0', '#9ec22c'], light = ['#f3ead8', '#fffaf0', '#e8dcc2', '#f7e2b0', '#cfe0ea', '#f2c9a0', '#e07a2a', '#b8d0a8'], skinC = ['#8a5638', '#9c6644', '#7a4a30', '#a87350', '#6b3f28'];
  const people = []; const ok = (x, z, d) => {
    if (Math.abs(x) < 6 && z < TZ + 9.6 && z > TZ - 6.5) return Math.abs(x) > 5.45 && people.every(p => Math.hypot(p.x - x, p.z - z) > d);
    if (z > -3.2 && Math.abs(x) < 6.8) return false; if (Math.hypot(Math.abs(x) - 9.9, z + 1.6) < 3.7) return false;
    for (const u of scene.userData.umb) if (Math.hypot(u[0] - x, u[1] + .3 - z) < 1.15) return false;
    if (Math.abs(x) < 2.5 && z < -2.9 && z > -8) return false;
    return people.every(p => Math.hypot(p.x - x, p.z - z) > d); };
  // five priests on the tables, six people resting under umbrellas, the rest scattered over the steps
  for (const x of [-4.6, -2.3, 0, 2.3, 4.6]) people.push({ kind: 'priest', x, z: -1.8, y: PLAT + .35, ry: 0, s: 1.12, c: '#f0761a', t: '#fff2d8', priest: 1 });
  for (const [x, z] of scene.userData.umb) people.push({ kind: 'seated', x, z: z + .4, y: groundY(z) + .24, ry: -Math.sign(x) * .5, s: 1.12, c: '#f2791c', t: '#a3202a' });
  let guard = 0; while (people.length < 200 && guard++ < 60000) { const z = guard % 4 === 0 ? rr(-6, -3.1) : rr(-27.5, -6.2), step = z > STEP0 ? z : STEP0 - (Math.floor((STEP0 - z) / RUN) + .5) * RUN, lim = 7 + (-z) * .19, x = rr(-lim, lim); if (!ok(x, step, .62)) continue; const kind = pick(['sari', 'sari', 'sari', 'man', 'man', 'youth', 'youth', 'seated']); const toRiver = R() < .62; people.push({ kind, x, z: step + rr(-.12, .12), y: groundY(step), ry: (toRiver ? 0 : Math.PI) + rr(-.8, .8), s: rr(.92, 1.12), c: kind === 'sari' ? pick(bright) : pick(R() < .6 ? light : bright), t: kind === 'sari' ? pick(bright) : pick(bright) }); }
  scene.userData.people = people.length;
  people.forEach((p, i) => { p.i = i; p.delay = clamp((-p.z / 27) * .62 + R() * .3); p.ph = R() * 6.28; p.sk = pick(skinC); p.hr = R() < .12 ? '#c9c4bc' : '#17100e'; if (p.priest) { p.sk = '#8a5638'; p.hr = '#17100e'; priests.push(p); } });
  for (const k in V) { const list = people.filter(p => p.kind === k), ms = Object.entries(V[k]).map(([part, geo]) => { const m = inst(geo, part === 'skin' ? skinM : part === 'hair' ? hairM : clothM, list, crowd, p => part === 'cloth' ? p.c : part === 'trim' ? p.t : part === 'skin' ? p.sk : p.hr); m.castShadow = m.receiveShadow = true; return m; }); crowdSets.push({ list, ms }); }
}
function poseCrowd(w, t) { for (const { list, ms } of crowdSets) { list.forEach((p, i) => { const g = ss(0, 1, (w * 1.35 - p.delay) / .3), pop = g * (1 + .16 * Math.sin(g * Math.PI)); O.position.set(p.x, p.y, p.z); O.rotation.set(Math.sin(t * .9 + p.ph) * .018, p.ry + Math.sin(t * .5 + p.ph) * .07, Math.sin(t * 1.1 + p.ph * 2) * .02); O.scale.set(p.s * pop, p.s * pop, p.s * pop); O.updateMatrix(); for (const m of ms) m.setMatrixAt(i, O.matrix); }); for (const m of ms) m.instanceMatrix.needsUpdate = true; } }

/* ------------------------------------------------------------------ stage 6: things that glow */
const glow = new THREE.Group(); scene.add(glow); const TIME = { value: 0 };
{ // lanterns: brass cage + emissive glass
  const b = new Batch(); for (const [x, y, z, ry, s] of lanterns) b.at(M4(x, y, z, ry, s), () => { b.box('brass', 0, .5, 0, .44, .07, .44, '#b8822c'); b.add('brass', new THREE.ConeGeometry(.3, .26, 4), M4(0, .7, 0, Math.PI / 4), '#b8822c'); b.box('brass', 0, -.06, 0, .42, .07, .42, '#b8822c'); for (const i of [-1, 1]) for (const j of [-1, 1]) b.box('brass', i * .17, 0, j * .17, .035, .5, .035, '#b8822c'); b.box('glass', 0, .02, 0, .29, .47, .29, '#e9d6ad'); b.box('brass', 0, .86, -.22, .04, .04, .5, '#b8822c'); }); b.build(detail); }
// clay diyas on the steps and on the river
const diyas = []; { let g = 0; while (diyas.length < 230 && g++ < 9000) { const front = R() < .3, z = front ? -.35 : STEP0 - (Math.floor(rr(0, 25)) + .16) * RUN, lim = front ? 7 : 6.6 + -z * .19, x = front ? rr(-6.6, 6.6) : rr(-lim, lim); if (!front && Math.abs(x) < 5.3 && z < TZ + 9.4 && z > TZ - 7) continue; if (Math.abs(x) < 2.3 && !front && z > -8) continue; if (diyas.some(d => Math.hypot(d[0] - x, d[2] - z) < .42)) continue; diyas.push([x, front ? PLAT : groundY(z - .01), z]); } for (const s of [-1, 1]) for (let i = 0; i < 12; i++) diyas.push([s * 1.38, TY - .32 * (i + 1), TZ + 6.76 + i * .34]); }
const floats = []; { let g = 0; while (floats.length < 46 && g++ < 4000) { const z = rr(1.6, 17), x = rr(-1, 1) * (8.6 - z * .24); if (Math.hypot((x + 5.6) / 4, (z - 6.6) / 2) < 1 || Math.hypot((x - 6) / 4, (z - 8.6) / 2) < 1 || floats.some(d => Math.hypot(d[0] - x, d[2] - z) < .8)) continue; floats.push([x, .03, z]); } }
const cupG = lathe([[0, 0], [.09, 0], [.15, .07], [.13, .075], [.05, .03], [0, .03]], 10);
inst(cupG, new THREE.MeshStandardMaterial({ color: '#a5532c', roughness: .8 }), diyas, glow, (e, o) => { o.position.set(...e); o.scale.setScalar(1.1); });
const floatCup = inst(lathe([[0, 0], [.2, .02], [.3, .1], [.22, .08], [0, .04]], 12), new THREE.MeshStandardMaterial({ color: '#6d8a35', roughness: .8 }), floats, glow, (e, o) => o.position.set(...e));
const flameG = lathe([[0, 0], [.5, .16], [.62, .36], [.45, .66], [.2, .95], [0, 1.25]], 7); flameG.deleteAttribute('uv');
const flameM = new THREE.ShaderMaterial({ uniforms: { t: TIME, lit: lampU }, vertexShader: `attribute vec2 fx;uniform float t,lit;varying float h,g,rim;void main(){vec3 p=position;h=p.y;rim=1.-abs(normalize(normalMatrix*normal).z);g=smoothstep(fx.y*.75,fx.y*.75+.16,lit);float f=fx.x*6.28;p.y*=1.+.16*sin(t*11.+f)+.1*sin(t*23.+f*3.);p.x+=p.y*p.y*.16*sin(t*7.+f*2.);p*=g*(1.+.5*sin(g*3.1416));gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);}`, fragmentShader: `varying float h,g,rim;void main(){float k=smoothstep(.1,.95,h*.75+rim*.62);vec3 c=mix(vec3(4.2,2.3,.62),vec3(2.5,.62,.05),k);c=mix(vec3(1.7,.5,.12),c,smoothstep(0.,.22,h));gl_FragColor=vec4(c*g,1.);}` });
const glowM = new THREE.ShaderMaterial({ uniforms: { t: TIME, lit: lampU }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: 2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: `attribute vec2 fx;uniform float t,lit;varying vec2 q;varying float g;void main(){q=uv*2.-1.;g=smoothstep(fx.y*.75,fx.y*.75+.2,lit)*(.9+.1*sin(t*9.+fx.x*40.));gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`, fragmentShader: `varying vec2 q;varying float g;void main(){float d=1.-clamp(length(q),0.,1.);gl_FragColor=vec4(vec3(1.,.42,.1)*d*d*g*.62,1.);}` });
const fxAttr = (m, list, f) => m.geometry.setAttribute('fx', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(f)), 2));
const order = (x, y) => clamp((y - 0) / 26 * .8 + R() * .12);
const fires = [-1, 1].flatMap(s => Array.from({ length: 9 }, (_, i) => [s * 5.9 + Math.cos(i * 2.4) * .3 * (i / 9), PLAT + .6, -1.1 + Math.sin(i * 2.4) * .3 * (i / 9), rr(.5, .95) * (1.15 - i / 14)]));
const fl = [...diyas.map(d => [d[0], d[1] + .07, d[2], .19]), ...litSpots.map(d => [d[0], d[1], d[2], .15]), ...fires];
const flames = inst(flameG.clone(), flameM, fl, glow, (e, o) => { o.position.set(e[0], e[1], e[2]); o.scale.set(e[3] * .62, e[3], e[3] * .62); }); fxAttr(flames, fl, e => [R(), order(e[0], e[1])]);
const flF = inst(flameG.clone(), flameM, floats, glow, (e, o) => { o.position.set(...e); o.scale.set(.13, .22, .13); }); fxAttr(flF, floats, () => [R(), R() * .5]);
const aarti = Array.from({ length: 35 }, (_, i) => i), flA = inst(flameG.clone(), flameM, aarti, glow, () => { }); fxAttr(flA, aarti, () => [R(), .12]);
const trayG = lathe([[0, .1], [.05, .1], [.05, .3], [.26, .36], [.27, .4], [.04, .42], [0, .42]], 14), tray = inst(trayG, new THREE.MeshStandardMaterial({ color: '#ffc75a', metalness: 1, roughness: .3 }), priests, crowd, () => { });
const armG = mergeGeometries([[new THREE.CapsuleGeometry(.04, .5, 3, 8).translate(0, .31, 0), '#8a5638'], [new THREE.CylinderGeometry(.062, .075, .27, 10).translate(0, .12, 0), '#f0761a'], [new THREE.SphereGeometry(.052, 10, 8).translate(0, .59, 0), '#8a5638']].map(([g, c]) => { const k = new THREE.Color(c); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array(g.attributes.position.count).fill([k.r, k.g, k.b]).flat()), 3)); return g; })), arms = inst(armG, new THREE.MeshStandardMaterial({ roughness: .75, vertexColors: true }), priests, crowd, () => { });
const pools = [...diyas.map(d => [d[0], d[1] + .02, d[2] - .12, 1.15, 0]), ...litSpots.filter((_, i) => i % 21 === 0).map(d => [Math.round(d[0] * 20) / 20 - .27, PLAT + .02, -.95, 2.2, 0]), ...floats.map(d => [d[0], .05, d[2], 1.0, 0]), ...lanterns.map(l => [l[0] - Math.sin(l[3]) * .42, l[1] + .25, l[2] - Math.cos(l[3]) * .42, 3.4, 1, l[3]])];
const poolM = inst(new THREE.PlaneGeometry(1, 1), glowM, pools, glow, (e, o) => { o.position.set(e[0], e[1], e[2]); if (e[4]) o.rotation.set(0, e[5], 0); else o.rotation.x = -Math.PI / 2; o.scale.setScalar(e[3]); }); poolM.renderOrder = 3; fxAttr(poolM, pools, e => [R(), order(e[0], e[1])]);
// real lights near the lamps, so the walls light up
const lampLights = []; const pl = (x, y, z, i, d, c = '#ff9a45') => { const l = new THREE.PointLight(c, 0, d, 2); l.position.set(x, y, z); l.userData = { i, at: clamp(y / 26 * .8 + .04), ph: x * 3 + z }; l.visible = false; scene.add(l); lampLights.push(l); };
for (const [x, y, z, ry, s, real] of lanterns) if (real && Math.abs(x) < 15.5 && z > -34) pl(x + Math.sin(ry) * .9, y + .3, z + Math.cos(ry) * .9, 70, 20);
pl(-2.2, TY + 3, TZ + 7.8, 34, 15); pl(2.2, TY + 3, TZ + 7.8, 34, 15); pl(0, TY + 1.7, TZ + 4.3, 16, 8, '#ffae58');
for (const s of [-1, 1]) { pl(s * 6.5, BY + 9.5, BZ + 11, 420, 30, '#ff9a4a'); pl(s * 4.4, TY + 11.5, TZ + 6.2, 90, 15, '#ff8c42'); } pl(-3.9, TY + 5.8, TZ + 5.4, 120, 17, '#ffa050'); pl(3.9, TY + 5.8, TZ + 5.4, 120, 17, '#ffa050');
pl(-3.3, 2.5, 8.6, 26, 11, '#ffa04a'); pl(3.6, 2.5, 10.6, 26, 11, '#ffa04a'); pl(-5.6, PLAT + 1.7, .1, 55, 14, '#ff8630'); pl(5.6, PLAT + 1.7, .1, 55, 14, '#ff8630'); pl(0, PLAT + 2.3, .3, 45, 14, '#ff9440'); pl(-7.6, 9.5, -14.5, 70, 15); pl(7.6, 9.5, -14.5, 70, 15);

/* ------------------------------------------------------------------ stage 7: particles (positions computed in the shader from time) */
const parts = new THREE.Group(); scene.add(parts); const uP = { value: 0 };
const pInst = (geo, n, mat, f = R4) => { const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.attributes.position = geo.attributes.position; g.attributes.uv = geo.attributes.uv; g.setAttribute('s', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n }, f).flat()), 4)); g.setAttribute('o', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: n }, (_, i) => { const s = i % 2 ? 1 : -1; return [s * 5.9, PLAT + 1.0, -1.1]; }).flat()), 3)); g.instanceCount = n; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; parts.add(m); return m; };
const R4 = () => [R(), R(), R(), R()], quad = new THREE.PlaneGeometry(1, 1);
const noiseG = `float h1(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){return n2(p)*.5+n2(p*2.1)*.28+n2(p*4.3)*.15+n2(p*9.)*.07;}`;
pInst(quad, 84, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: TIME, w: uP }, vertexShader: `attribute vec4 s;attribute vec3 o;uniform float t,w;varying vec2 q;varying float l,k;varying vec2 sd;void main(){l=fract(t*.072*(.8+s.x*.4)+s.y);q=uv*2.-1.;sd=s.zw*9.;k=w;vec3 p=o;float y=l*(13.+s.z*5.);p.y+=y;p.x+=sin(y*.42+t*.35+o.x)*(.15+y*.075)+(s.w-.5)*(.4+y*.2)-sign(o.x)*y*.07;p.z-=y*.12;vec4 mv=modelViewMatrix*vec4(p,1.);float a=s.x*6.28+t*.12*(s.y-.5);float z=.7+l*4.6;mv.xy+=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy*z;gl_Position=projectionMatrix*mv;}`, fragmentShader: noiseG + `varying vec2 q,sd;varying float l,k;uniform float t;void main(){float d=1.-length(q);if(d<0.)discard;float n=fb(q*1.6+sd+vec2(0.,-t*.12));float a=smoothstep(0.,.75,d)*smoothstep(.25,.75,n+d*.22);a*=smoothstep(0.,.07,l)*pow(1.-l,1.1)*.62*k;vec3 c=mix(vec3(1.05,.55,.27),vec3(.46,.42,.52),smoothstep(0.,.45,l));gl_FragColor=vec4(c*.8,a);}` })).renderOrder = 6;
pInst(quad, 260, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: TIME, w: uP }, vertexShader: `attribute vec4 s;attribute vec3 o;uniform float t,w;varying vec2 q;varying float l,k;void main(){l=fract(t*.13*(.7+s.x*.7)+s.y);q=uv*2.-1.;k=w*(.55+.45*sin(t*14.*(s.z+.4)+s.w*30.));vec3 p=o;float y=l*(6.+s.z*7.);p.y+=y;p.x+=sin(y*1.1+s.w*20.+t*.8)*(.12+y*.13)+(s.w-.5)*(.5+y*.34)-sign(o.x)*y*.07;p.z+=cos(y*.9+s.x*20.)*(.1+y*.1);vec4 mv=modelViewMatrix*vec4(p,1.);mv.xy+=position.xy*(.13+.1*s.x)*(1.-l*.5);gl_Position=projectionMatrix*mv;}`, fragmentShader: `varying vec2 q;varying float l,k;void main(){float d=max(0.,1.-length(q));gl_FragColor=vec4(mix(vec3(7.,3.6,1.),vec3(4.,.8,.1),l)*d*d*k*smoothstep(1.,.7,l),1.);}` })).renderOrder = 7;
const petalG = new THREE.PlaneGeometry(1, 1.35, 2, 3); { const p = petalG.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) / 1.35; p.setXYZ(i, x * (1 - Math.abs(y + .08) ** 1.6 * 2.4), y * 1.35, x * x * .7 + y * y * .5); } }
const petalDay = { value: 1 };
pInst(petalG, 330, new THREE.ShaderMaterial({ side: 2, transparent: true, uniforms: { t: TIME, w: uP }, vertexShader: `attribute vec4 s;uniform float t,w;varying vec3 c;varying float a;mat3 rot(vec3 r){vec3 C=cos(r),S=sin(r);return mat3(C.z,S.z,0,-S.z,C.z,0,0,0,1)*mat3(1,0,0,0,C.x,S.x,0,-S.x,C.x)*mat3(C.y,0,-S.y,0,1,0,S.y,0,C.y);}void main(){float l=fract(t*.034*(.8+s.w*.5)+s.y);float z=mix(-13.,17.,fract(s.z*7.3+s.x));vec3 p=vec3((s.x-.5)*19.+sin(t*.7+s.w*30.)*.8+l*1.6,24.-l*24.,z);float gy=z<0.?1.1+max(0.,(-6.-z)*.45):.05;mat3 m=rot(vec3(t*(.8+s.x)+s.y*9.,t*(.5+s.z)+s.w*9.,t*.6+s.z*9.));vec3 n=m*vec3(0,0,1);a=smoothstep(0.,.04,l)*w*step(gy,p.y);p+=m*position*(.15+.07*s.w);float d=.55+.6*abs(n.z)+.25*n.y;vec3 k=s.w<.38?vec3(.86,.05,.12):s.w<.62?vec3(1.,.33,.03):s.w<.82?vec3(.95,.2,.42):vec3(1.,.62,.06);c=k*d*.95;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`, fragmentShader: `varying vec3 c;varying float a;void main(){if(a<.01)discard;gl_FragColor=vec4(c,a);}` })).renderOrder = 8;

/* ------------------------------------------------------------------ sky, sun, environment */
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: new THREE.Vector3() }, cloud: { value: 0 }, stars: { value: 0 }, t: TIME };
const skyM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: skyU, vertexShader: `varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: noiseG + `varying vec3 d;uniform vec3 top,hor,sunC,sunD;uniform float cloud,stars,t;void main(){vec3 n=normalize(d);float h=max(n.y,0.);vec3 c=mix(hor,top,pow(smoothstep(0.,.62,h),.7));float s=max(dot(n,sunD),0.);c+=sunC*(pow(s,6.)*.25+pow(s,60.)*.5);vec2 q=n.xz/(n.y+.22);float f=fb(q*1.5+vec2(t*.01,0.))*.7+fb(q*vec2(3.,7.))*.3;float k=smoothstep(.46,.78,f)*smoothstep(.02,.25,h)*cloud;c=mix(c,mix(hor*1.15,sunC*.55+hor*.5,.35),k*.75);vec2 g=vec2(atan(n.x,-n.z)*70.,n.y*80.);vec2 i=floor(g);float r=h1(i);vec2 o=vec2(h1(i+3.),h1(i+7.))*.7+.15;c+=vec3(.9,.95,1.2)*stars*step(.93,r)*smoothstep(.13,.02,length(fract(g)-o))*(.5+.5*sin(t*2.+r*90.))*smoothstep(.1,.4,h)*(1.-k)*1.3;if(n.y<0.)c=mix(hor,hor*.35,smoothstep(0.,-.3,n.y));gl_FragColor=vec4(c,1.);}` });
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), skyM); sky.frustumCulled = false; scene.add(sky);
const sun = new THREE.DirectionalLight('#fff', 2); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; sun.shadow.radius = 3.2; scene.add(sun, sun.target); sun.target.position.set(0, 8, -14);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -26, near: 5, far: 140 });
const hemi = new THREE.HemisphereLight('#fff', '#999', 1); scene.add(hemi);
const K = s => new THREE.Color(s);
const LOOK = {
  noon: { sun: K('#fff3df'), si: 2.5, sd: new THREE.Vector3(-.35, .8, .62), hs: K('#dcebff'), hg: K('#b89a7c'), hi: 1.7, top: K('#6fb6e8'), hor: K('#d6ecf8'), sc: K('#ffffff'), fog: K('#bfdcf0'), cloud: 0, stars: 0, env: .5, fn: 60, ff: 260 },
  dusk: { sun: K('#ffa356'), si: 5.2, sd: new THREE.Vector3(-.74, .5, .72), hs: K('#8fb2e6'), hg: K('#8a5f48'), hi: .95, top: K('#4a86cc'), hor: K('#ffcf9c'), sc: K('#ffb060'), fog: K('#e6b993'), cloud: 1, stars: 0, env: .55, fn: 38, ff: 190 },
  night: { sun: K('#7d98ff'), si: 1.0, sd: new THREE.Vector3(-.74, .5, .72), hs: K('#3a4aa8'), hg: K('#2a1626'), hi: .62, top: K('#050a2c'), hor: K('#33205c'), sc: K('#5a2a50'), fog: K('#1d1640'), cloud: .5, stars: 1, env: .5, fn: 40, ff: 170 },
};
for (const k in LOOK) LOOK[k].sd.normalize();
function setLook(a, b, t) {
  const A = LOOK[a], B = LOOK[b], L = (k) => mix(A[k], B[k], t);
  sun.color.copy(A.sun).lerp(B.sun, t); sun.intensity = L('si'); sun.position.copy(A.sd).lerp(B.sd, t).normalize(); skyU.sunD.value.copy(sun.position); sun.position.multiplyScalar(60).add(sun.target.position);
  hemi.color.copy(A.hs).lerp(B.hs, t); hemi.groundColor.copy(A.hg).lerp(B.hg, t); hemi.intensity = L('hi');
  skyU.top.value.copy(A.top).lerp(B.top, t); skyU.hor.value.copy(A.hor).lerp(B.hor, t); skyU.sunC.value.copy(A.sc).lerp(B.sc, t); skyU.cloud.value = L('cloud'); skyU.stars.value = L('stars');
  scene.fog.color.copy(A.fog).lerp(B.fog, t); scene.fog.near = L('fn'); scene.fog.far = L('ff');
  scene.environment = ENV[t < .5 ? a : b]; scene.environmentIntensity = L('env') * (a === b ? 1 : Math.abs(t * 2 - 1));
}
const ENV = {}; { const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(new THREE.Mesh(sky.geometry, skyM)); for (const k in LOOK) { const L = LOOK[k]; skyU.top.value.copy(L.top); skyU.hor.value.copy(L.hor); skyU.sunC.value.copy(L.sc).multiplyScalar(k === 'night' ? 1 : 5); skyU.sunD.value.copy(L.sd); skyU.cloud.value = L.cloud; skyU.stars.value = 0; let warm; if (k === 'night') { warm = new THREE.Mesh(new THREE.BoxGeometry(120, 26, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, .55, .16) })); warm.position.set(0, 0, -90); es.add(warm); } ENV[k] = pm.fromScene(es, .02, 1, 400).texture; if (warm) es.remove(warm); } }

/* ------------------------------------------------------------------ stage 5: water */
const WATERFX = noiseG + `uniform vec3 color;uniform sampler2D tDiffuse;uniform float t;uniform vec3 deep,skyc,sunC,sunD;uniform vec3 cam;varying vec4 vUv;varying vec3 wp;
float H(vec2 p){float h=n2(p*vec2(.55,1.15)+vec2(t*.22,t*.34))*.5;h+=n2(mat2(.8,.6,-.6,.8)*p*1.6+vec2(-t*.35,t*.3))*.26;h+=n2(mat2(.6,-.8,.8,.6)*p*3.7+vec2(t*.5,t*.42))*.12;h+=n2(p*8.5+vec2(-t*.6,t*.8))*.05;return h;}
void main(){vec2 p=wp.xz;float e=.06;float h=H(p);vec3 n=normalize(vec3((h-H(p+vec2(e,0.)))/e*.42,1.,(h-H(p+vec2(0.,e)))/e*.42));vec3 v=normalize(cam-wp);float dist=length(cam-wp);
vec4 q=vUv;q.xy+=vec2(n.x*.055,n.z*.17)*q.w*(8./(dist+4.));vec3 r=texture2DProj(tDiffuse,q).rgb;vec4 q2=q;q2.y+=.012*q.w*n.x;r=mix(r,texture2DProj(tDiffuse,q2).rgb,.4);
float f=.1+.9*pow(1.-max(dot(n,v),0.),3.2);f=clamp(f*1.35,0.,.92);vec3 c=mix(deep*(.75+.5*h),r*vec3(.9,.97,1.),f);
vec3 hv=normalize(v+sunD);c+=sunC*pow(max(dot(n,hv),0.),260.)*2.2;c+=skyc*smoothstep(.62,.86,h)*.05;gl_FragColor=vec4(c,1.);}`;
const river = new Reflector(new THREE.PlaneGeometry(90, 60), { textureWidth: 810, textureHeight: 1440, clipBias: .002, multisample: 0, shader: { name: 'Water', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, t: { value: 0 }, deep: { value: new THREE.Color() }, skyc: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: new THREE.Vector3() }, cam: { value: new THREE.Vector3() } }, vertexShader: `uniform mat4 textureMatrix;varying vec4 vUv;varying vec3 wp;void main(){vUv=textureMatrix*vec4(position,1.);wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: WATERFX } });
river.rotation.x = -Math.PI / 2; river.position.set(0, 0, 29); scene.add(river);
const flatWater = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.MeshLambertMaterial({ color: '#4b9cc6' })); flatWater.rotation.copy(river.rotation); flatWater.position.copy(river.position); flatWater.receiveShadow = true; scene.add(flatWater);

/* ------------------------------------------------------------------ post: wipe, bloom, grade, label */
const W = 1080, HGT = 1920; const rtO = { type: THREE.HalfFloatType, samples: 4 };
let rtA, rtB, rtM, bloom, size = 0;
const mixQ = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, uniforms: { a: { value: null }, b: { value: null }, p: { value: 0 }, dir: { value: 0 } }, vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`, fragmentShader: `varying vec2 v;uniform sampler2D a,b;uniform float p,dir;void main(){float x=dir<.5?v.x:dir<1.5?v.y:1.-v.y;float q=p*1.04-.02;float m=smoothstep(q+.0015,q-.0015,x);vec3 c=mix(texture2D(a,v).rgb,texture2D(b,v).rgb,m);float e=abs(x-q);c+=vec3(1.,.72,.32)*(smoothstep(.0028,.0008,e)*2.4+exp(-e*70.)*.28)*step(.001,p)*step(p,.999);gl_FragColor=vec4(c,1.);}` }));
const finQ = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, uniforms: { a: { value: null }, g: { value: 0 }, ex: { value: 1 }, l1: { value: null }, l2: { value: null }, k1: { value: 0 }, k2: { value: 0 }, t: TIME, fade: { value: 1 } }, vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`, fragmentShader: `varying vec2 v;uniform sampler2D a,l1,l2;uniform float g,ex,k1,k2,t,fade;
vec3 aces(vec3 x){x=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.);}
vec4 lab(sampler2D s,float k){vec2 q=vec2(v.x,(v.y-.1755)/.140625);q.y+=(1.-k)*.12;if(q.y<0.||q.y>1.||k<=0.)return vec4(0.);vec4 c=texture2D(s,q);return c*k;}
vec3 T(vec2 q){return pow(aces(texture2D(a,q).rgb*ex),vec3(1./2.2));}float Y(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 fxaa(vec2 q){vec2 e=1./vec2(textureSize(a,0));vec3 m=T(q);float M=Y(m),nw=Y(T(q+e*vec2(-1,1))),ne=Y(T(q+e)),sw=Y(T(q-e)),se=Y(T(q+e*vec2(1,-1)));float lo=min(M,min(min(nw,ne),min(sw,se))),hi=max(M,max(max(nw,ne),max(sw,se)));if(hi-lo<max(.06,hi*.14))return m;vec2 d=vec2(-((nw+ne)-(sw+se)),(ne+se)-(nw+sw));float k=1./(min(abs(d.x),abs(d.y))+max((nw+ne+sw+se)*.03,.008));d=clamp(d*k,-6.,6.)*e;vec3 A=.5*(T(q+d*(-1./6.))+T(q+d*(1./6.)));vec3 B=A*.5+.25*(T(q-d*.5)+T(q+d*.5));float b=Y(B);return b<lo||b>hi?A:B;}
void main(){vec3 c=fxaa(v);
vec3 d=c;float l=dot(d,vec3(.299,.587,.114));d=mix(d,d*d*(3.-2.*d),.42);d+=vec3(-.028,-.006,.062)*(1.-smoothstep(0.,.42,l));d*=mix(vec3(1.),vec3(1.09,1.01,.86),smoothstep(.32,.9,l));float l2_=dot(d,vec3(.299,.587,.114));d=mix(vec3(l2_),d,1.13);vec2 u=(v-.5)*vec2(.82,1.);d*=1.-smoothstep(.3,.78,length(u))*.55;
c=mix(c,d,g);c+=(fract(sin(dot(v*917.+t,vec2(12.9898,78.233)))*43758.5453)-.5)*.012;
vec4 x=lab(l1,k1);c=c*(1.-x.a)+x.rgb;x=lab(l2,k2);c=c*(1.-x.a)+x.rgb;gl_FragColor=vec4(c*fade,1.);}` }));
function resize(w) { if (w === size) return; size = w; const h = Math.round(w * 16 / 9); renderer.setPixelRatio(1); renderer.setSize(w, h, false); for (const r of [rtA, rtB, rtM]) r?.dispose(); bloom?.dispose(); rtA = new THREE.WebGLRenderTarget(w, h, rtO); rtB = new THREE.WebGLRenderTarget(w, h, rtO); rtM = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }); bloom = new UnrealBloomPass(new THREE.Vector2(w, h), .3, .42, 1.25); bloom.setSize(w, h); river.getRenderTarget().setSize(Math.round(w * .75), Math.round(h * .75)); }

const labels = []; // drawn into the picture itself, so they are in the recording too
function makeLabels() { STAGES.forEach(([name, sub], i) => { const c = document.createElement('canvas'); c.width = W; c.height = 270; const x = c.getContext('2d'); const F = '"Anek Latin","Anek Latin Variable",system-ui,sans-serif'; x.font = `700 74px ${F}`; const wn = x.measureText(name).width; x.font = `500 42px ${F}`; const ws = x.measureText(sub).width; const tw = Math.max(wn, ws), pw = tw + 128 + 40 + 34 + 56, x0 = 0; x.translate(56, 27); x.scale(.8, .8); x.fillStyle = 'rgba(24,12,28,.8)'; x.beginPath(); x.roundRect(x0, 45, pw, 180, 90); x.fill(); x.fillStyle = '#ffc52e'; x.beginPath(); x.arc(x0 + 90, 135, 64, 0, 7); x.fill(); x.fillStyle = '#20101c'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = `800 86px ${F}`; x.fillText(i, x0 + 90, 164); x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = `700 74px ${F}`; x.fillText(name, x0 + 188, 135); x.fillStyle = '#f0d9c8'; x.font = `500 42px ${F}`; x.fillText(sub, x0 + 190, 190); const t = new THREE.CanvasTexture(c); t.premultiplyAlpha = true; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; labels[i] = t; }); }

/* ------------------------------------------------------------------ state for a stage, and one frame */
const stageState = k => ({ detail: k >= 1, pbr: k >= 2, crowd: k >= 3 ? 1 : 0, low: k >= 4, water: k >= 5, night: k >= 6 ? 1 : 0, lamps: k >= 6 ? 1 : 0, parts: k >= 7 ? 1 : 0, post: k >= 8 ? 1 : 0 });
let shadowDone = false, showLabels = true;
const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
function animate(t) {
  TIME.value = t; waveFlags(t);
  for (const b of scene.userData.boats) { b.position.y = .12 + Math.sin(t * .9 + b.userData.ph) * .05; b.rotation.z = Math.sin(t * .7 + b.userData.ph) * .02; b.rotation.x = Math.sin(t * .8 + b.userData.ph * 2) * .035; }
  floats.forEach((e, i) => { O.position.set(e[0] + Math.sin(t * .25 + i) * .18, .03 + Math.sin(t * 1.1 + i * 2) * .015, e[2] + Math.cos(t * .2 + i * 1.7) * .15); O.rotation.set(0, i, 0); O.scale.setScalar(1); O.updateMatrix(); floatCup.setMatrixAt(i, O.matrix); O.position.y += .04; O.scale.set(.13, .22, .13); O.updateMatrix(); flF.setMatrixAt(i, O.matrix); }); floatCup.instanceMatrix.needsUpdate = flF.instanceMatrix.needsUpdate = true;
}
function poseAarti(w, t) { let n = 0; priests.forEach((p, i) => { const g = ss(0, 1, (w * 1.35 - p.delay) / .3), a = t * 1.25, hx = p.x + .3 + Math.sin(a) * .2, hy = p.y + 1.78 + Math.cos(a) * .2, hz = p.z + .38, sh = tmpV.set(p.x + .21, p.y + 1.49, p.z + .01), d = new THREE.Vector3(hx, hy, hz).sub(sh); O.position.copy(sh); O.scale.set(g, g * d.length() / .6, g); O.quaternion.setFromUnitVectors(up, d.normalize()); O.updateMatrix(); arms.setMatrixAt(i, O.matrix); O.position.set(hx, hy - .1, hz); O.rotation.set(0, 0, 0); O.scale.setScalar(g); O.updateMatrix(); tray.setMatrixAt(i, O.matrix); for (let k = 0; k < 7; k++) { const q = k / 6 * 6.283, r = k < 6 ? .2 : 0; O.position.set(hx + Math.cos(q) * r, hy + .3, hz + Math.sin(q) * r); O.scale.set(.1 * g, (k < 6 ? .2 : .32) * g, .1 * g); O.updateMatrix(); flA.setMatrixAt(n++, O.matrix); } }); for (const m of [arms, tray, flA]) m.instanceMatrix.needsUpdate = true; }
function apply(s, t) {
  base.visible = !s.detail; detail.visible = s.detail; for (const b of scene.userData.boats) b.visible = s.detail; crowd.visible = s.crowd > 0; if (crowd.visible) { poseCrowd(s.crowd, t); poseAarti(s.crowd, t); }
  for (const m of swap) m.material = m.userData.own ? m.userData.own[s.pbr ? 1 : 0] : MAT[m.userData.mat][s.pbr ? 'pbr' : 'flat'];
  const low = s.low ? 'dusk' : 'noon'; s.night > 0 ? setLook('dusk', 'night', s.night) : setLook(low, low, 0);
  if (!s.pbr) { scene.environment = null; }
  sun.shadow.intensity = s.low ? 1 : 0;
  river.visible = s.water; flatWater.visible = !s.water;
  if (s.water) { const u = river.material.uniforms; u.t.value = t; u.cam.value.copy(camera.position); u.sunD.value.copy(skyU.sunD.value); u.sunC.value.copy(sun.color).multiplyScalar(mix(1.2, .15, s.night)); u.deep.value.set('#1d5560').lerp(_c.set('#0a1838'), s.night); u.skyc.value.copy(skyU.hor.value); }
  glow.visible = s.low && s.detail && s.night > 0; lampU.value = s.lamps * 1.05;
  paneM.emissiveIntensity = ss(.1, .6, s.lamps) * 2.0; glassM.emissiveIntensity = ss(.05, .5, s.lamps) * 5.5;
  for (const l of lampLights) { l.visible = s.night > 0; l.intensity = l.userData.i * ss(l.userData.at, l.userData.at + .16, s.lamps) * (1 + .05 * Math.sin(t * 8 + l.userData.ph) + .03 * Math.sin(t * 17 + l.userData.ph * 2)); }
  parts.visible = s.parts > 0; uP.value = s.parts;
}
const DIRS = { side: 0, up: 1, down: 2 };
/* The film: only the finished scene, no stages and no labels. Each shot moves from one camera to another:
   [seconds, from [x,y,z], to [x,y,z], look from, look to, field of view from, to] */
const FILM = [
  [7.0, [-1.6, 1.25, 21], [-.5, 1.7, 15.5], [0, 5.2, -14], [0, 6.6, -14], 50, 50],      // low over the river, among the diyas
  [5.5, [-4.6, 3.0, 5.0], [2.4, 3.4, 5.0], [-2.9, 3.1, -2], [1.4, 3.3, -2], 58, 58],    // along the aarti
  [5.5, [1.3, 5.2, 3.6], [-.7, 9.4, 6.2], [0, 7.4, -9], [0, 13.6, -14], 50, 52],        // up the stairs and the tower
  [5.5, [4.4, 8.6, 1.6], [2.6, 7.6, 4.2], [-6.6, 5.6, -14], [-5.2, 6.2, -14], 50, 50],  // across the crowd on the steps
  [8.5, [.9, 5.6, 21], [0, 8.2, 31.5], [0, 8.4, -14], [0, 8.5, -14], 54.2, 54.2],       // pull back to the whole ghat
];
const FILM_LEN = FILM.reduce((a, s) => a + s[0], 0);
function filmCam(T) {
  let i = 0; while (i < FILM.length - 1 && T >= FILM[i][0]) T -= FILM[i++][0];
  const [d, a, b, la, lb, fa, fb] = FILM[i], u = clamp(T / d), e = mix(u, u * u * (3 - 2 * u), .55), L = (p, q) => p.map((v, k) => mix(v, q[k], e));
  camera.fov = mix(fa, fb, e); camera.updateProjectionMatrix(); camera.position.set(...L(a, b)); camera.lookAt(...L(la, lb)); camera.updateMatrixWorld();
}
const film = T => { frame(TOTAL - 1, T + 40, () => filmCam(T)); };

function frame(seq, t, cam) {
  seq = clamp(seq, 0, TOTAL - 1e-4); renderer.info.reset();
  const hero = seq >= HERO_AT; let k = 8, u = 99; if (!hero) { k = 0; while (k < 8 && seq >= STARTS[k + 1]) k++; u = seq - STARTS[k]; }
  const e = seq / TOTAL, q = e * e * (3 - 2 * e) * .5 + e * .5, px = Math.sin(q * 3.1) * -1.3;
  camera.position.set(px, mix(7.2, 7.9, q), mix(38, 28.5, q)); camera.lookAt(px * .25, mix(8.2, 8.3, q), -14); camera.updateMatrixWorld(); cam?.();
  animate(t);
  const s = stageState(k); let a = null, p = 1;
  if (k === 3) s.crowd = clamp(u / 2.0); if (k === 6) { s.night = ss(0, 1.9, u); s.lamps = clamp((u - 1.1) / 2.3); } if (k === 7) s.parts = ss(0, 1.3, u); if (k === 8) s.post = ss(0, 1.4, u);
  if (WIPES[k]) { p = ss(0, 1.35, u); if (p < 1) a = stageState(k - 1); }
  if (s.low && !shadowDone) { shadowDone = true; animate(0); apply(stageState(4), 0); renderer.shadowMap.needsUpdate = true; renderer.setRenderTarget(rtB); renderer.render(scene, camera); animate(t); } // baked once, always from the same pose
  apply(s, t); renderer.setRenderTarget(rtB); renderer.render(scene, camera);
  if (a) { apply(a, t); renderer.setRenderTarget(rtA); renderer.render(scene, camera); }
  const m = mixQ.material.uniforms; m.a.value = (a ? rtA : rtB).texture; m.b.value = rtB.texture; m.p.value = p; m.dir.value = DIRS[WIPES[k]] ?? 0; renderer.setRenderTarget(rtM); mixQ.render(renderer);
  if (s.post > 0) { bloom.strength = .3 * s.post; bloom.renderToScreen = false; bloom.render(renderer, null, rtM, 0, false); }
  const f = finQ.material.uniforms; f.a.value = rtM.texture; f.g.value = s.post; f.ex.value = mix(1.5, 1.2, s.night); f.fade.value = 1;
  const L = showLabels ? 1 : 0; f.l1.value = labels[k]; f.k1.value = hero ? L * (1 - ss(HERO_AT, HERO_AT + .5, seq)) : L * ss(k ? .3 : -.6, k ? .7 : .0, u); f.l2.value = labels[Math.max(0, k - 1)]; f.k2.value = !hero && k ? L * (1 - ss(0, .3, u)) : 0;
  renderer.setRenderTarget(null); finQ.render(renderer);
  return k;
}

/* ------------------------------------------------------------------ boot, playback, controls */
const $ = i => document.getElementById(i), msg = $('msg'), note = $('note');
try { await Promise.race([Promise.all(['700 74px "Anek Latin"', '500 42px "Anek Latin"', '800 86px "Anek Latin"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 4000))]); } catch { }
makeLabels();
const EXPORT = new URLSearchParams(location.search).has('export');
if (EXPORT) {
  resize(+new URLSearchParams(location.search).get('export') || W); msg.className = 'off';
  const isFilm = new URLSearchParams(location.search).has('film');
  window.ghat = { TOTAL: isFilm ? FILM_LEN : TOTAL, STARTS, HERO_AT, people: scene.userData.people, frame, labels: v => showLabels = v, info: () => ({ ...renderer.info.render }), shot: (s, q = .95) => { isFilm ? film(s) : frame(s, s + 5); return canvas.toDataURL('image/jpeg', q); } };
} else {
  let seq = 0, stop = TOTAL, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, clock = 0, last = 0, cur = -1, rec = null, slow = 0, n = 0;
  if (!playing) seq = TOTAL - 1;
  const fit = () => Math.min(W, Math.max(360, Math.round($('frame').clientWidth * Math.min(devicePixelRatio, 2)))); let want = fit(); resize(want); addEventListener('resize', () => { if (!rec) { want = fit(); resize(want); } });
  $('list').innerHTML = STAGES.map((s, i) => `<li><button data-k="${i}" aria-label="Stage ${i}: ${s[0]}"><b>${i}</b><span>${s[0]}</span></button></li>`).join('');
  const go = k => { if (rec) return; seq = STARTS[k]; stop = STARTS[k] + STAGES[k][2] - .01; playing = true; ui(); };
  const play = () => { if (rec) return; if (playing && stop === TOTAL) playing = false; else { if (seq >= TOTAL - .1 || stop !== TOTAL) seq = seq >= TOTAL - .1 ? 0 : (playing ? 0 : seq >= stop ? (stop >= HERO_AT - .1 ? 0 : seq) : seq); stop = TOTAL; playing = true; } ui(); };
  const lab = () => { showLabels = !showLabels; ui(); };
  const ui = () => { $('play').textContent = playing && stop === TOTAL ? 'Pause' : 'Play'; $('labels').textContent = showLabels ? 'Hide labels' : 'Show labels'; $('rec').textContent = rec ? 'Stop' : 'Record'; };
  const record = () => {
    if (rec) return rec.stop(); if (!canvas.captureStream || !window.MediaRecorder) { note.textContent = 'This browser cannot record. Try Chrome or Edge.'; return; }
    const type = ['video/mp4;codecs=avc1.640028', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)), chunks = []; resize(W); rec = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 16e6 });
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = async () => {
      rec = null; resize(want); ui(); const data = new Blob(chunks, { type }), filename = 'ghat-at-dusk.' + (type.includes('mp4') ? 'mp4' : 'webm');
      try { const d = await window.claude?.use?.('downloads'); if (d) { await d.save({ filename, data }); note.textContent = 'Recording saved.'; return; } } catch { note.textContent = 'The recording was not saved. Press Record to try again.'; return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); note.textContent = 'Recording finished. Check your downloads.';
    };
    seq = 0; stop = TOTAL; playing = true; rec.start(); note.textContent = 'Recording at 1080 × 1920. Keep this tab in front.'; ui();
  };
  $('list').onclick = e => { const b = e.target.closest('button'); if (b) go(+b.dataset.k); }; $('play').onclick = play; $('labels').onclick = lab; $('rec').onclick = record;
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(); if (/^[0-8]$/.test(k)) go(+k); else if (k === ' ') { e.preventDefault(); play(); } else if (k === 'h') lab(); else if (k === 'r') record(); });
  const loop = now => {
    const raw = last ? (now - last) / 1000 : .016, dt = Math.min(.1, raw); last = now; clock += dt; if (playing) { seq += dt; if (seq >= stop) { seq = stop; playing = false; if (rec && stop === TOTAL) rec.stop(); ui(); } }
    const k = frame(seq, clock); if (k !== cur) { cur = k; document.querySelectorAll('#list button').forEach((b, i) => b.setAttribute('aria-current', i === k)); }
    if (n++ === 1) msg.className = 'off'; // keep it smooth: drop the picture size if the machine is struggling
    if (!rec && n > 20 && raw < .5) { slow = slow * .95 + raw * .05; if (slow > .03 && n % 45 === 0 && size > 400) resize(Math.max(400, Math.round(size * .82))); }
    requestAnimationFrame(loop);
  }; ui(); requestAnimationFrame(loop);
}
