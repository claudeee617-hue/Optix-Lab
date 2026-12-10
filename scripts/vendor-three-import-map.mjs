import fs from 'node:fs';
import path from 'node:path';

const indexPath = path.resolve(process.cwd(), 'index.html');
const html = fs.readFileSync(indexPath, 'utf8');
const expectedVersion = '0.160.0';

const entries = [
  {
    pattern: /(["']three["']\\s*:\\s*["'])([^"']+)(["'])/,
    target: './vendor/three/build/three.module.min.js',
    label: 'three'
  },
  {
    pattern: /(["']three\\/addons\\/["']\\s*:\\s*["'])([^"']+)(["'])/,
    target: './vendor/three/examples/jsm/',
    label: 'three/addons/'
  }
];

let next = html;
for (const entry of entries) {
  const match = next.match(entry.pattern);
  if (!match) throw new Error(`Import-map entry not found: ${entry.label}`);
  const current = match[2];
  if (current.includes('cdn.jsdelivr.net') && !current.includes(`three@${expectedVersion}`)) {
    throw new Error(`Unexpected Three.js CDN version for ${entry.label}: ${current}`);
  }
  if (current.startsWith('http:') || current.startsWith('https:')) {
    next = next.replace(entry.pattern, `$1${entry.target}$3`);
  } else if (!current.startsWith('./vendor/three/')) {
    throw new Error(`Unexpected non-vendored import path for ${entry.label}: ${current}`);
  }
}
if (next.includes('cdn.jsdelivr.net/npm/three@')) {
  throw new Error('Three.js CDN reference remains in index.html');
}
fs.writeFileSync(indexPath, next);
console.log('Three.js 0.160.0 import map now points to the local vendor tree.');
