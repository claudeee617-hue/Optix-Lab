#!/usr/bin/env node
// Lightweight accidental-secret guard. This is not a substitute for a dedicated
// secret-scanning service; it blocks common provider-key formats in source files.
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(process.cwd());
const IGNORE_DIRS = new Set(['.git', 'node_modules', 'dist', 'coverage', 'test-results', 'playwright-report']);
const ALLOWED = new Set(['.env.example']);
const PATTERNS = [
  { name: 'Groq API key', regex: /\bgsk_[A-Za-z0-9]{20,}\b/g },
  { name: 'OpenRouter API key', regex: /\bsk-or-v1-[a-fA-F0-9]{32,}\b/g },
  { name: 'OpenAI-style secret key', regex: /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b/g },
  { name: 'Google API key', regex: /\bAIza[0-9A-Za-z_-]{35}\b/g },
];

async function walk(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.') && entry.isDirectory() && !['.github'].includes(entry.name)) continue;
    if (entry.isDirectory() && IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(full));
    else if (entry.isFile() && !ALLOWED.has(path.relative(ROOT, full))) files.push(full);
  }
  return files;
}

const findings = [];
for (const file of await walk(ROOT)) {
  const source = await fs.readFile(file, 'utf8').catch(() => null);
  if (source === null) continue;
  for (const pattern of PATTERNS) {
    pattern.regex.lastIndex = 0;
    let match;
    while ((match = pattern.regex.exec(source))) {
      const line = source.slice(0, match.index).split('\n').length;
      findings.push(`${path.relative(ROOT, file)}:${line}: possible ${pattern.name}`);
    }
  }
}
if (findings.length) {
  process.stderr.write(`Potential credentials found:\n${findings.join('\n')}\n`);
  process.exitCode = 1;
} else {
  console.log('Secret scan passed: no common provider-key patterns found in scanned project files.');
}
