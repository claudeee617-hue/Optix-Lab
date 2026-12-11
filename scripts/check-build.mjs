#!/usr/bin/env node
// Verify local asset/module references in the generated static artifact.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const failures = [];
const exists = async p => fs.access(p).then(() => true).catch(() => false);

for (const file of ['index.html', 'src/main.js', 'src/app.js', 'manifest.webmanifest', 'sw.js', '.nojekyll']) {
  if (!(await exists(path.join(dist, file)))) failures.push(`Missing required build file: ${file}`);
}

const html = await fs.readFile(path.join(dist, 'index.html'), 'utf8').catch(() => '');
// When the pinned Three.js runtime is present in the source checkout, require the
// production artifact to include the exact same-origin vendor files and notices.
const sourceVendor = path.join(root, 'vendor/three');
if (await exists(path.join(sourceVendor, 'build/three.module.min.js'))) {
  for (const file of [
    'vendor/three/build/three.module.min.js',
    'vendor/three/examples/jsm/controls/OrbitControls.js',
    'vendor/three/examples/jsm/environments/RoomEnvironment.js',
    'vendor/three/LICENSE'
  ]) {
    if (!(await exists(path.join(dist, file)))) failures.push(`Missing vendored Three.js release file: ${file}`);
  }
  if (html.includes('cdn.jsdelivr.net/npm/three@')) failures.push('Production import map still references the Three.js CDN.');
  if (!html.includes('./vendor/three/build/three.module.min.js')) failures.push('Production import map does not point to the vendored Three.js runtime.');
  if (!html.includes('./vendor/three/examples/jsm/')) failures.push('Production import map does not point to the vendored Three.js addons.');
}
// The interface typefaces are vendored and referenced from src/styles/premium.css.
for (const file of [
  'vendor/fonts/ibm-plex-sans-latin-400-normal.woff2',
  'vendor/fonts/ibm-plex-sans-latin-500-normal.woff2',
  'vendor/fonts/ibm-plex-sans-latin-600-normal.woff2',
  'vendor/fonts/ibm-plex-mono-latin-400-normal.woff2',
  'vendor/fonts/ibm-plex-mono-latin-500-normal.woff2',
  'vendor/fonts/ibm-plex-mono-latin-600-normal.woff2',
  'vendor/fonts/LICENSE-IBM-Plex-Sans.txt',
  'vendor/fonts/LICENSE-IBM-Plex-Mono.txt'
]) {
  if (!(await exists(path.join(dist, file)))) failures.push(`Missing vendored font file: ${file}`);
}
for (const [, ref] of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
  if (/^(?:https?:|data:|mailto:|#|\/\/)/i.test(ref)) continue;
  const clean = ref.split(/[?#]/, 1)[0];
  const resolved = path.resolve(dist, path.dirname('index.html'), clean);
  if (!resolved.startsWith(dist + path.sep) && resolved !== dist) failures.push(`HTML asset escapes dist/: ${ref}`);
  else if (!(await exists(resolved))) failures.push(`HTML asset missing from dist/: ${ref}`);
}

const manifestPath = path.join(dist, 'manifest.webmanifest');
try {
  const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  for (const icon of manifest.icons || []) {
    const clean = String(icon.src || '').split(/[?#]/, 1)[0];
    const resolved = path.resolve(dist, clean);
    if (!resolved.startsWith(dist + path.sep) || !(await exists(resolved))) failures.push(`Manifest icon missing or outside dist/: ${icon.src}`);
  }
} catch (error) { failures.push(`Manifest is not valid JSON: ${error.message}`); }

async function walk(directory) {
  const results = [];
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) results.push(...await walk(target));
    else if (/\.m?js$/.test(entry.name)) results.push(target);
  }
  return results;
}

for (const file of await walk(path.join(dist, 'src')).catch(() => [])) {
  const source = await fs.readFile(file, 'utf8');
  const pattern = /(?:from\s*|import\s*(?:\(\s*)?)['"](\.{1,2}\/[^'"]+)['"]/g;
  for (const [, specifier] of source.matchAll(pattern)) {
    const resolved = path.resolve(path.dirname(file), specifier);
    if (!resolved.startsWith(path.join(dist, 'src') + path.sep) || !(await exists(resolved))) {
      failures.push(`Module import missing/outside dist/: ${path.relative(dist, file)} → ${specifier}`);
    }
  }
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else {
  console.log('Static artifact check passed: required files, manifest icons, HTML assets and local JS imports resolve inside dist/.');
}
