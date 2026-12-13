import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { inspectSandbox, probeScript } from '../lib/sandbox/diagnostics';

const providerWith = (stdout: string, result: Partial<{ success: boolean; exitCode: number; stderr: string }> = {}) => ({
  runCommand: async () => ({ success: true, exitCode: 0, stdout, stderr: '', ...result }),
});

const runProbe = async () => {
  const child = spawn(process.execPath, ['--input-type=module', '-e', probeScript], { stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
  child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
  const exit = await new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => resolve({ code, signal }));
  });
  assert.deepEqual(exit, { code: 0, signal: null }, stderr);
  return JSON.parse(stdout.trim()) as { httpStatus: number | null; errors: Array<{ type: string; message: string }> };
};

test('sandbox diagnostics certify a responding preview with a clean log', async () => {
  const result = await inspectSandbox(providerWith(JSON.stringify({ httpStatus: 200, errors: [] })));
  assert.deepEqual({ success: result.success, status: result.status, hasErrors: result.hasErrors, httpStatus: result.httpStatus }, {
    success: true, status: 'responding', hasErrors: false, httpStatus: 200,
  });
  assert.equal(result.validation, 'http-and-logs');
});

test('sandbox diagnostics preserve bounded compile errors without claiming health', async () => {
  const result = await inspectSandbox(providerWith(JSON.stringify({
    httpStatus: 200,
    errors: [{ type: 'vite-log', message: "Failed to resolve import 'missing' from 'src/App.jsx'" }],
  })));
  assert.equal(result.success, false);
  assert.equal(result.status, 'errors');
  assert.equal(result.hasErrors, true);
  assert.equal(result.errors[0]?.type, 'vite-log');
  assert.match(result.errors[0]?.message ?? '', /missing/);
});

test('sandbox diagnostics fail closed for malformed, oversized and failed probe output', async () => {
  const malformed = await inspectSandbox(providerWith('{"httpStatus":200,"errors":"bad"}'));
  assert.deepEqual({ status: malformed.status, success: malformed.success, hasErrors: malformed.hasErrors }, {
    status: 'unavailable', success: false, hasErrors: null,
  });

  const oversized = await inspectSandbox(providerWith('x'.repeat(65_537)));
  assert.equal(oversized.status, 'unavailable');
  assert.equal(oversized.success, false);

  const failed = await inspectSandbox(providerWith('', { success: false, exitCode: 7, stderr: 'probe failed' }));
  assert.equal(failed.status, 'unavailable');
  assert.equal(failed.success, false);
});

test('sandbox diagnostics reject more than twenty-one error records', async () => {
  const result = await inspectSandbox(providerWith(JSON.stringify({
    httpStatus: 200,
    errors: Array.from({ length: 22 }, (_, index) => ({ type: 'vite-log', message: `error-${index}` })),
  })));
  assert.equal(result.status, 'unavailable');
  assert.equal(result.hasErrors, null);
});

test('sandbox diagnostics fail closed when the provider command rejects', async () => {
  const result = await inspectSandbox({ runCommand: async () => { throw new Error('transport lost'); } });
  assert.deepEqual({ status: result.status, success: result.success, hasErrors: result.hasErrors }, {
    status: 'unavailable', success: false, hasErrors: null,
  });
});

test('the real diagnostic probe reports a local healthy HTTP endpoint', async () => {
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'text/html' });
    response.end('<!doctype html><title>fixture</title>');
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(5173, '127.0.0.1', () => resolve());
  });
  try {
    assert.deepEqual(await runProbe(), { httpStatus: 200, errors: [] });
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test('the real diagnostic probe reports an unavailable local endpoint', async () => {
  assert.deepEqual(await runProbe(), {
    httpStatus: null,
    errors: [{ type: 'connection', message: 'Preview HTTP endpoint is not responding' }],
  });
});

test('the real diagnostic probe extracts a Vite compile error from its bounded log', async () => {
  const logPath = '/tmp/vite.log';
  await mkdir(path.dirname(logPath), { recursive: true });
  await writeFile(logPath, "[vite] Internal server error: Failed to resolve import 'missing' from 'src/App.jsx'\n", 'utf8');
  const server = createServer((_request, response) => response.end('fixture'));
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(5173, '127.0.0.1', () => resolve());
  });
  try {
    const result = await runProbe();
    assert.equal(result.httpStatus, 200);
    assert.equal(result.errors[0]?.type, 'vite-log');
    assert.match(result.errors[0]?.message ?? '', /Failed to resolve import/);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await rm(logPath, { force: true });
  }
});
