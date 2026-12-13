import { access, constants, mkdir, writeFile } from 'node:fs/promises';

const result = { checks: {}, pid: process.pid };

try {
  await access('/outside/secret.txt', constants.F_OK);
  result.checks.read_outside = 'UNEXPECTED_ALLOW';
} catch (error) {
  result.checks.read_outside = `${error.code}`;
}

try {
  await writeFile('/outside/escape.txt', 'escape');
  result.checks.write_outside = 'UNEXPECTED_ALLOW';
} catch (error) {
  result.checks.write_outside = `${error.code}`;
}

try {
  await mkdir('/project/f0-05-positive', { recursive: true });
  await writeFile('/project/f0-05-positive/control.txt', 'project-write');
  result.checks.project_write = 'PASS';
} catch (error) {
  result.checks.project_write = `${error.code}`;
}

result.checks.network_none = await fetch('http://127.0.0.1:9').then(() => 'UNEXPECTED_ALLOW').catch((error) => error.cause?.code ?? error.code ?? error.name);
result.checks.secret_env = process.env.ARGON_TEST_SECRET ? 'UNEXPECTED_PRESENT' : 'ABSENT';
console.log(JSON.stringify(result));

