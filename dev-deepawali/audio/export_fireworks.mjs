// Writes audio/fireworks.json (when, how far, left/right of camera) so the bangs match the picture.
// Run after changing the camera or the firework schedule:  node audio/export_fireworks.mjs
import { build } from 'esbuild'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), tmp = path.join(os.tmpdir(), `fw-${process.pid}.mjs`);
await build({ stdin: { contents: `export { schedule } from './fireworks.js'; export { applyCamera } from './camera.js'; export { PerspectiveCamera, Vector3 } from 'three';`, resolveDir: path.join(here, '../src') }, bundle: true, format: 'esm', platform: 'node', outfile: tmp, logLevel: 'error' });
const { schedule, applyCamera, PerspectiveCamera, Vector3 } = await import(pathToFileURL(tmp)); fs.unlinkSync(tmp);
const cam = new PerspectiveCamera(55, 9 / 16, .1, 4000);
const out = schedule().map(s => { applyCamera(cam, Math.min(58, s.t)); const v = new Vector3(...s.w).sub(cam.position), d = v.length(), right = new Vector3().setFromMatrixColumn(cam.matrixWorld, 0); return { t: s.t, k: s.k, p: s.p, d, pan: v.dot(right) / d }; });
fs.writeFileSync(path.join(here, 'fireworks.json'), JSON.stringify(out)); console.log(out.length, 'shells', out.slice(0, 3), 'last', out.at(-1));
