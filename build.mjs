// Builds the app into dist/ (what Firebase Hosting serves).
//   node build.mjs            production build
//   node build.mjs --serve    rebuild on change + serve on http://localhost:5173 (use with the Firestore emulator)
//   add --fake to use the in-browser stand-in database instead of Firestore (no Java needed)
import * as esbuild from 'esbuild';
import { cp, rm, mkdir } from 'node:fs/promises';

const serve = process.argv.includes('--serve');
const fake = !!process.env.FAKE_FIRESTORE || process.argv.includes('--fake');
const port = Number(process.env.PORT || 5173);

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await cp('public', 'dist', { recursive: true, filter: (src) => !src.includes('/js') });

const options = {
  entryPoints: { app: 'public/js/main.js' },
  bundle: true,
  format: 'esm',
  outdir: 'dist',
  minify: !serve,
  sourcemap: true,
  target: ['es2020', 'safari15'],
  legalComments: 'linked',
  logLevel: 'info',
  alias: fake ? { 'firebase/firestore': './test/fake-firestore.js', 'firebase/app': './test/fake-app.js' } : {},
};

if (serve) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  const { port: p } = await ctx.serve({ servedir: 'dist', port, fallback: 'dist/index.html' });
  console.log(`\n  Chronicle Keeper (dev) → http://localhost:${p}\n`);
} else {
  await esbuild.build(options);
}
