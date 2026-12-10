import { spawnSync } from 'node:child_process';
const examples = ['examples/thin-lens.mjs', 'examples/first-order-design.mjs', 'examples/surface-refraction.mjs'];
let failed = false;
for (const example of examples) {
  const result = spawnSync(process.execPath, [example], { encoding: 'utf8' });
  if (result.status !== 0) {
    failed = true;
    console.error(`Example failed: ${example}\n${result.stderr || result.stdout}`);
  } else {
    console.log(`PASS ${example}`);
    process.stdout.write(result.stdout);
  }
}
if (failed) process.exitCode = 1;
