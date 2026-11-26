// Baut src/ nach build/: gebündelt, minifiziert, Three.js als eigener Chunk für schnellen ersten Aufruf.
// Trägt die nötigen Chunks als modulepreload in index.html ein, damit der Browser sie sofort parallel lädt.
import { build, context } from 'esbuild';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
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
  writeFileSync('index.html', html);
}
