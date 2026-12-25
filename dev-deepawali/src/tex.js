import * as THREE from 'three';
import { rng, GHATS } from './layout.js';
const S = 512;
function noise(seed, per) { const r = rng(seed), g = new Float32Array(per * per).map(() => r()); return (x, y) => { x = ((x % 1) + 1) % 1 * per; y = ((y % 1) + 1) % 1 * per; const i = x | 0, j = y | 0; let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = i % per, b = (i + 1) % per, c = (j % per) * per, d = ((j + 1) % per) * per; return (g[a + c] * (1 - u) + g[b + c] * u) * (1 - v) + (g[a + d] * (1 - u) + g[b + d] * u) * v; }; }
function fbm(seed, base, oct = 5) { const n = []; for (let i = 0; i < oct; i++) n.push(noise(seed + i * 17, base << i)); return (x, y) => { let s = 0, a = .5, t = 0; for (const f of n) { s += a * f(x, y); t += a; a *= .5; } return s / t; }; }
const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const hash = (i, j, k = 0) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
// each layer: (u,v in 0..1 = 4 m) -> [height, r,g,b, rough, ao]
function layers() {
  const f1 = fbm(1, 4), f2 = fbm(2, 8), f3 = fbm(3, 32, 4), st = noise(9, 64), big = fbm(5, 2, 4), gr = noise(12, 128);
  const block = (u, v, rows, cols, j) => { const r = Math.floor(v * rows), o = (r % 2) * .5 + hash(r, 3) * .25, c = u * cols + o, ci = Math.floor(c) % cols, fx = c - Math.floor(c), fy = v * rows - r; const dx = Math.min(fx, 1 - fx) / cols * 4, dy = Math.min(fy, 1 - fy) / rows * 4; const d = Math.min(dx, dy); return [sm(0, j, d), hash(ci, r, rows)]; };
  return [
    (u, v) => { const n = f3(u, v), b = f1(u, v), [e, t] = block(u, v, 10, 5, .035), w = f2(u, v); const h = e * .6 + n * .28 + (w > .6 ? -(w - .6) * 1.2 : 0); const k = (.62 + t * .16 + n * .22 + (b - .5) * .4) * (.55 + .45 * e); return [h, k * 1.03, k * (.97 + (t - .5) * .06), k * (.92 + (t - .5) * .1), .95, .6 + .4 * e]; },
    (u, v) => { const n = f3(u, v), b = big(u, v), w = f2(u, v), dr = st(u * 1, v * .06); const peel = sm(.655, .69, w * .7 + b * .35); const k = .80 + (n - .5) * .10 - sm(.5, .85, dr) * .16 * b - (b - .5) * .25; const [e] = block(u, v, 32, 10, .02); if (peel > .5) { const q = (.5 + n * .3) * (.6 + .4 * e); return [.2 + e * .15, q * 1.0, q * .82, q * .68, 1, .85]; } return [.55 + n * .08 - peel * .2, k, k, k * .99, .9, 1]; },
    (u, v) => { const n = f3(u, v), w = f2(u, v), b = f1(u, v), [e, t] = block(u, v, 8, 4, .03); const h = e * .45 + n * .3 + w * .3; const k = (.56 + t * .12 + n * .22 + (b - .5) * .5) * (.6 + .4 * e); return [h, k * 1.02, k * .98, k * .93, .55 + w * .55, .6 + .4 * e]; },
    (u, v) => { const r = v * 16, i = Math.floor(r), fy = r - i, e = sm(0, .08, Math.min(fy, 1 - fy)), g = noiseWood(u, v, i); const k = (.55 + hash(i, 1) * .2 + g * .3) * (.45 + .55 * e); return [e * .6 + g * .2, k * 1.04, k * .97, k * .88, .8, .5 + .5 * e]; },
    (u, v) => { const n = f3(u * 2, v * 2), w = f2(u, v), k = .82 + n * .2; return [n * .25 + w * .1, k, k * (.98), k * .95, .75 + w * .6, 1]; },
    (u, v) => { const a = Math.sin(u * S * Math.PI / 2) * .5 + .5, b = Math.sin(v * S * Math.PI / 2) * .5 + .5, w = f1(u, v), k = .84 + (a * b) * .1 + (w - .5) * .25; return [w * .8, k, k, k, 1, 1]; },
    (u, v) => { // carved relief: rosettes in panels, petal frieze, bead lines
      const U = u * 8, V = v * 8, i = Math.floor(U), j = Math.floor(V), x = (U - i) * 2 - 1, y = (V - j) * 2 - 1, r = Math.hypot(x, y), a = Math.atan2(y, x); let h;
      if (j % 2 === 0) { const p = .55 + .25 * Math.abs(Math.cos(a * 4)); h = r < .18 ? 1 : r < p ? .55 + .35 * Math.cos((r / p) * 3) * Math.abs(Math.cos(a * 4)) : .15; const m = Math.max(Math.abs(x), Math.abs(y)); if (m > .9) h = .9; }
      else { const X = (U * 2 - Math.floor(U * 2)) * 2 - 1, q = 1 - Math.abs(X) ** 1.6; h = y < -.8 ? .9 : y > .8 ? .8 : (y * .5 + .5 < q * .85 ? .45 + .4 * (1 - Math.abs(X)) : .1); }
      const n = f3(u, v), k = (.45 + h * .5) * (.85 + n * .25); return [h * 1.6 + n * .15, k * 1.02, k * .98, k * .92, .9, .4 + .6 * h]; },
    (u, v) => { const X = u * 4, Y = v * 6, fx = X - Math.floor(X), fy = Y - Math.floor(Y), d = Math.min(Math.min(fx, 1 - fx) / 4 * 1.2, Math.min(fy, 1 - fy) / 6 * 1.6), e = sm(.018, .03, d), g = .55 + .45 * (1 - v) * (.8 + .4 * f1(u, v)); const k = e * g + .05; return [1 - e, k, k * .92, k * .78, .5, 1]; },
  ];
  function noiseWood(u, v, i) { return gr(u * .5 + hash(i, 7), v * 1) * .5 + st(u * .125 + hash(i, 5), v) * .5; }
}
export function cityTextures() {
  const Ls = layers(), n = Ls.length, A = new Uint8Array(S * S * 4 * n), N = new Uint8Array(S * S * 4 * n); const H = new Float32Array(S * S);
  Ls.forEach((f, k) => { const o = k * S * S * 4; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const p = f((i + .5) / S, (j + .5) / S), q = j * S + i; H[q] = p[0]; A[o + q * 4] = Math.min(255, p[1] * 255); A[o + q * 4 + 1] = Math.min(255, p[2] * 255); A[o + q * 4 + 2] = Math.min(255, p[3] * 255); A[o + q * 4 + 3] = 255; N[o + q * 4 + 2] = Math.min(255, p[4] * 200); N[o + q * 4 + 3] = Math.min(255, p[5] * 255); }
    const K = [3, 2.2, 3, 2.5, 1.2, 1, 5, 2][k]; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const dx = (H[j * S + (i + 1) % S] - H[j * S + (i + S - 1) % S]) * K, dy = (H[((j + 1) % S) * S + i] - H[((j + S - 1) % S) * S + i]) * K; const l = 1 / Math.hypot(dx, dy, 1), q = o + (j * S + i) * 4; N[q] = 127.5 - dx * l * 127; N[q + 1] = 127.5 - dy * l * 127; } });
  const mk = d => { const t = new THREE.DataArrayTexture(d, S, S, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  return { albedo: mk(A), normal: mk(N) };
}
// tiling water normals (rg = slope, b = height)
export function waterNormals() {
  const n = 512, d = new Uint8Array(n * n * 4), r = rng(77), W = []; for (let i = 0; i < 46; i++) { const k = 2 + Math.floor(Math.pow(r(), 1.6) * 34), a = (r() - .5) * 2.6; W.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), r() * 6.28, .55 / Math.pow(k, .95)]); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let x = 0, y = 0, h = 0; const u = i / n * 6.2831853, v = j / n * 6.2831853; for (const w of W) { const p = w[0] * u + w[1] * v + w[2], c = Math.cos(p) * w[3]; x += c * w[0]; y += c * w[1]; h += Math.sin(p) * w[3]; } const q = (j * n + i) * 4; d[q] = 127.5 + Math.max(-1, Math.min(1, x * .16)) * 127; d[q + 1] = 127.5 + Math.max(-1, Math.min(1, y * .16)) * 127; d[q + 2] = 127.5 + Math.max(-1, Math.min(1, h * .5)) * 127; d[q + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export function noiseTex() { const n = 256, a = fbm(31, 4, 6), b = fbm(41, 8, 5), c = fbm(51, 2, 6), d = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = (j * n + i) * 4; d[q] = a(i / n, j / n) * 255; d[q + 1] = b(i / n, j / n) * 255; d[q + 2] = c(i / n, j / n) * 255; d[q + 3] = hash(i, j) * 255; } const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }
// Painted ghat names. Returns texture + uv rect per ghat + aspect
export const SIGN = [[0xf6e7bd, 0x9c1410], [0xe9b23a, 0x7c1010], [0x9c1c18, 0xf8e3a0], [0x24507e, 0xf7ecc8], [0xf3efe2, 0x18407c], [0xe58a2a, 0x5e0d0d]];
const css = c => '#' + c.toString(16).padStart(6, '0');
export function signAtlas() {
  const W = 4096, c = document.createElement('canvas'); c.width = c.height = W; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; const rect = []; let bi = 0, si = 0; const r = rng(5);
  GHATS.forEach((g, i) => { const big = !!g.key, w = big ? 1024 : 512, h = big ? 320 : 250; let X, Y; if (big) { X = (bi % 4) * 1024; Y = Math.floor(bi / 4) * 320; bi++; } else { X = (si % 8) * 512; Y = 960 + Math.floor(si / 8) * 250; si++; }
    const sc = big ? SIGN[{ assi: 1, chet: 0, harish: 4, kedar: 2, darb: 0, dash: 1, man: 0, mani: 4, scin: 2, panch: 0, namo: 5 }[g.key]] : r.pick(SIGN); const P = 6; x.fillStyle = css(sc[0]); x.fillRect(X + P, Y + P, w - 2 * P, h - 2 * P); x.strokeStyle = css(sc[1]); x.lineWidth = big ? 8 : 5; x.strokeRect(X + P + 12, Y + P + 12, w - 2 * P - 24, h - 2 * P - 24);
    const words = g.hi.split(' '); let lines = [g.hi]; if (!big && g.hi.length > 9 && words.length > 2) lines = [words.slice(0, -1).join(' '), words.at(-1)]; let fs = big ? 210 : lines.length > 1 ? 84 : 150; const fit = () => { x.font = `${fs}px Yatra`; return Math.max(...lines.map(l => x.measureText(l).width)); }; while (fit() > w * .84) fs -= 4;
    const lh = fs * 1.16, mid = Y + h / 2 + (lines.length > 1 ? 8 : 0); lines.forEach((l, k) => { const m = x.measureText(l); const yy = mid + (k - (lines.length - 1) / 2) * lh + (lines.length === 1 ? (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 : fs * .3); x.fillStyle = 'rgba(0,0,0,.28)'; x.fillText(l, X + w / 2 + fs * .035, yy + fs * .035); x.fillStyle = css(sc[1]); x.fillText(l, X + w / 2, yy); });
    rect[i] = [(X + P) / W, 1 - (Y + h - P) / W, (X + w - P) / W, 1 - (Y + P) / W, (w - 2 * P) / (h - 2 * P)]; });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return { tex: t, rect, canvas: c };
}
