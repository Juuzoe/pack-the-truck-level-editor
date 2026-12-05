import { spawnSync } from 'node:child_process';

let failed = false;
for (const command of ['type-check', 'lint', 'test', 'build']) {
  console.log(`\nChecking ${command}\n`);
  // On Windows npm is a script (npm.cmd), which only runs through a shell.
  const result = spawnSync('npm', ['run', command], { stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.error) console.error(result.error);
  if (result.status !== 0) failed = true;
}
process.exitCode = failed ? 1 : 0;
