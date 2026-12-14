import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { GET as health } from '../app/api/check-vite-errors/route';
import { GET as conversation } from '../app/api/conversation-state/route';

const originalEnvironment = { ...process.env };
afterEach(() => {
  for (const key of Object.keys(process.env)) if (!(key in originalEnvironment)) delete process.env[key];
  Object.assign(process.env, originalEnvironment);
  global.activeSandbox = null;
  global.activeSandboxProvider = null;
});
function localRequest(path: string, body?: unknown) {
  Object.assign(process.env, { NODE_ENV: 'development' });
  return new NextRequest(`http://localhost:3000/api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { host: 'localhost:3000', origin: 'http://localhost:3000', 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

test('health must not claim success when there is no sandbox', async () => {
  const response = await health(localRequest('check-vite-errors'));
  const data = await response.json();
  assert.equal(data.success, false);
  assert.equal(data.hasErrors, null);
});

test('production APIs fail closed until operator credentials are configured', async () => {
  Object.assign(process.env, { NODE_ENV: 'production' });
  delete process.env.OPEN_LOVABLE_PASSWORD;
  delete process.env.OPEN_LOVABLE_APP_ORIGIN;
  const response = await conversation(new NextRequest('https://builder.example/api/conversation-state'));
  assert.equal(response.status, 503);
});
test('ZIP export works with the active provider without requiring the legacy SDK global', async () => {
  const { POST: exportZip } = await import('../app/api/create-zip/route');
  const req = localRequest('create-zip', {});
  global.activeSandboxProvider = {
    getSandboxInfo: () => ({sandboxId:'unit-test',provider:'e2b'}),
    runCommand: async () => ({success:true,exitCode:0,stderr:'',stdout:JSON.stringify({files:[{path:'README.md',base64:Buffer.from('hello').toString('base64')}],excluded:[]})}),
  };
  const response = await exportZip(req);
  assert.equal(response.status,200);
  assert.match((await response.json()).dataUrl,/^data:application\/zip;base64,/);
});
