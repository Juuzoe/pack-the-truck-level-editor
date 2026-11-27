import { spawnSync } from 'node:child_process';

let failed = false;
for (const command of ['type-check', 'lint', 'test', 'build']) {
  console.log(`\nChecking ${command}\n`);
  const result = spawnSync('npm', ['run', command], { stdio: 'inherit' });
  if (result.error) console.error(result.error);
  if (result.status !== 0) failed = true;
}
process.exitCode = failed ? 1 : 0;
