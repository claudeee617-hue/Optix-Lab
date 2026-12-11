import { cp, mkdir, rm, stat, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist');

async function exists(target) {
  try { await access(target); return true; } catch { return false; }
}

for (const required of ['index.html', 'src/main.js', 'src/app.js']) {
  if (!(await exists(path.join(root, required)))) {
    throw new Error(`Required application file is missing: ${required}`);
  }
}

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(path.join(root, 'index.html'), path.join(out, 'index.html'));
for (const file of ['sw.js', 'manifest.webmanifest', '.nojekyll']) {
  if (await exists(path.join(root, file))) await cp(path.join(root, file), path.join(out, file));
}
await cp(path.join(root, 'src'), path.join(out, 'src'), { recursive: true });
for (const optional of ['public', 'docs/media', 'vendor/three', 'vendor/fonts']) {
  const source = path.join(root, optional);
  if (await exists(source)) {
    const target = optional === 'docs/media' ? path.join(out, 'media') : path.join(out, optional);
    await mkdir(path.dirname(target), { recursive: true });
    await cp(source, target, { recursive: true });
  }
}

const html = await stat(path.join(out, 'index.html'));
if (html.size < 500) throw new Error('Built index.html is unexpectedly small.');
console.log(`Built OPTIX LAB into ${path.relative(root, out)} (static ES modules; no build-time dependencies).`);
console.log((await exists(path.join(root, 'vendor/three/build/three.module.min.js'))) ? 'Vendored Three.js 0.160.0 copied into dist/vendor/three/.' : 'Vendored Three.js is expected from the release branch; this local handoff snapshot does not contain the vendor binary.');
