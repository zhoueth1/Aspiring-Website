import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const roles = new Set(['developer', 'researcher', 'reviewer']);
const usage = 'Usage: node scripts/astra.mjs warm | developer <task.json> | researcher <task.json> | reviewer <task.json> | verify';

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', ...options });
  if (result.error) console.error(`Astra: ${result.error.message}`);
  if (result.signal) console.error(`Astra: ${command} terminated by ${result.signal}`);
  return result.status ?? 1;
}

function verify() {
  const tests = readdirSync(new URL('./', import.meta.url), { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.test.mjs'))
    .map(entry => `scripts/${entry.name}`)
    .sort();

  console.error('Astra · Astro build');
  const build = run('npm run build', [], { shell: true });
  console.error('Astra · TypeScript');
  const types = run(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit']);
  console.error('Astra · Node tests');
  const test = run(process.execPath, ['--test', ...tests]);
  return build || types || test;
}

const [stage, task, ...extra] = process.argv.slice(2);
if (stage === '--help' && !task) {
  console.log(usage);
} else if (stage === 'warm' && !task) {
  console.error('Astra · Waiting for Strata to load Qwen');
  process.exitCode = run(process.execPath, ['scripts/local-worker.mjs', '--warm']);
} else if (stage === 'verify' && !task) {
  process.exitCode = verify();
} else if (roles.has(stage) && task && !task.startsWith('-') && !extra.length) {
  process.exitCode = run(process.execPath, ['scripts/local-worker.mjs', task, stage]);
} else {
  console.error(usage);
  process.exitCode = 1;
}
