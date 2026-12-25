// Renders the full sequence frame by frame to an MP4 (exact 1080x1920, 30 fps, no dropped frames).
//   npm i playwright three@0.180.0 @fontsource-variable/anek-latin   (ffmpeg must be installed)
//   node render.mjs out.mp4            whole video, stage by stage
//   FILM=1 node render.mjs film.mp4    only the finished scene, as a short film
//   node render.mjs shots/ 2 6.5 40    single frames at these seconds
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), deps = process.env.DEPS || path.join(here, 'node_modules');
const { chromium } = createRequire(import.meta.url)('playwright');
const [out = 'ghat.mp4', ...times] = process.argv.slice(2), FPS = 30, SIZE = process.env.SIZE || 1080, [part, parts] = (process.env.PART || '0/1').split('/').map(Number);
const type = { '.html': 'text/html', '.js': 'text/javascript' };
const srv = http.createServer((q, r) => { const f = path.join(here, path.normalize(new URL(q.url, 'http://x').pathname)); fs.readFile(f, (e, d) => e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }).end(d)); }).listen(0, '127.0.0.1');
await new Promise(r => srv.once('listening', r));
const b = await chromium.launch({ args: ['--use-angle=' + (process.env.ANGLE || 'swiftshader'), '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage();
p.on('console', m => /error|warn/.test(m.type()) && !/ReadPixels/.test(m.text()) && console.error('[page]', m.text().slice(0, 1500))); p.on('pageerror', e => { console.error('[page]', e.stack); process.exit(1); });
await p.route('https://cdn.jsdelivr.net/npm/three@0.180.0/**', r => r.fulfill({ path: path.join(deps, 'three', new URL(r.request().url()).pathname.split('three@0.180.0/')[1]), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }));
await p.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: `@font-face{font-family:"Anek Latin";font-weight:100 800;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(deps, '@fontsource-variable/anek-latin/files/anek-latin-latin-wght-normal.woff2')).toString('base64')})}` }));
await p.goto(`http://127.0.0.1:${srv.address().port}/index.html?export=${SIZE}${process.env.FILM ? '&film' : ''}`); await p.waitForFunction('window.ghat', null, { timeout: 180000 });
const meta = await p.evaluate(() => ({ total: ghat.TOTAL, people: ghat.people })); console.log(meta);
const shot = async t => Buffer.from((await p.evaluate(t => ghat.shot(t), t)).split(',')[1], 'base64');
if (times.length) { fs.mkdirSync(out, { recursive: true }); for (const t of times) { const s = Date.now(), d = await shot(+t); fs.writeFileSync(path.join(out, `t${(+t).toFixed(1).padStart(4, '0')}.jpg`), d); console.log(t, Date.now() - s, 'ms', JSON.stringify(await p.evaluate(() => ghat.info()))); } }
else {
  const N = Math.round(meta.total * FPS), a = Math.floor(N * part / parts), z = Math.floor(N * (part + 1) / parts);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', FPS, '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', process.env.CRF || 17, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise(r => ff.on('close', r));
  for (let i = a; i < z; i++) { if (!ff.stdin.write(await shot(i / FPS))) await new Promise(r => ff.stdin.once('drain', r)); if (i % 30 === 0) console.log(`${i - a}/${z - a}`); }
  ff.stdin.end(); console.log('ffmpeg exit', await done);
}
await b.close(); srv.close();
