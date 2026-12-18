// Run Studio without arrangement, orientation or profile overrides.
import { spawnSync } from 'node:child_process';
import { readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, basename } from 'node:path';

const [, , dir, filter = ''] = process.argv;
const studio = process.env.BAMBU_STUDIO || '/Applications/BambuStudio.app/Contents/MacOS/BambuStudio';
for (const file of readdirSync(dir)) {
  if (!file.endsWith('.3mf') || !new RegExp(filter).test(file)) continue;
  const cwd = resolve(dir, basename(file, '.3mf'));
  mkdirSync(cwd, { recursive: true });
  const run = spawnSync(
    studio,
    ['--debug', '2', '--arrange', '0', '--orient', '0', '--slice', '0', '--outputdir', cwd, resolve(dir, file)],
    { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  );
  if (run.error) throw run.error;
  writeFileSync(resolve(cwd, 'studio.log'), run.stdout + run.stderr);
  console.log(file, run.status);
  if (run.status !== 0) process.exitCode = 1;
}
