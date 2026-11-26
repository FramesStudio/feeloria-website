// Baut src/ nach build/: gebündelt, minifiziert, Three.js als eigener Chunk für schnellen ersten Aufruf.
// Trägt die nötigen Chunks als modulepreload in index.html ein, damit der Browser sie sofort parallel lädt.
import { build, context } from 'esbuild';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
const opts = { entryPoints: ['src/main.js'], bundle: true, splitting: true, format: 'esm', outdir: 'build', minify: true, target: ['es2020', 'safari15'], chunkNames: '[name]-[hash]', entryNames: '[name]', legalComments: 'none', metafile: true, logLevel: 'info' };
if (process.argv.includes('--watch')) { const c = await context(opts); await c.watch(); console.log('watching…'); }
else {
  rmSync('build', { recursive: true, force: true });
  const r = await build(opts);
  const out = Object.entries(r.metafile.outputs).filter(([f]) => f.endsWith('.js'));
  for (const [f, o] of out) console.log(f, Math.round(o.bytes / 1024) + ' KB');
  // main.js, geteilte Chunks und die beiden sofort gebrauchten 3D-Module vorladen; die Mal-Station kommt später
  const pre = out.map(([f]) => f).filter((f) => !/painter/.test(f));
  const tag = pre.map((f) => `<link rel="modulepreload" href="${f}">`).join('');
  let html = readFileSync('index.html', 'utf8');
  html = html.replace(/<!--preload-->[\s\S]*?<!--\/preload-->/, `<!--preload-->${tag}<!--/preload-->`);
  // Versionsnummer am Hauptskript, damit Browser nach einem Update nicht die alte Fassung aus dem Zwischenspeicher nehmen
  const v = createHash('md5').update(readFileSync('build/main.js')).digest('hex').slice(0, 8);
  html = html.replace(/build\/main\.js(\?v=[0-9a-f]+)?/g, `build/main.js?v=${v}`);
  writeFileSync('index.html', html);
}
