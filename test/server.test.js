// Starts the real server and checks who it lets in.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../src/config.js';

const PORT = 3900 + (process.pid % 90);
const base = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', APP_PASSWORD: 'open sesame', ANTHROPIC_API_KEY: '', ALPACA_KEY_ID: '', ALPACA_SECRET_KEY: '', DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'desk-')) };
const start = (extra) => spawn(process.execPath, ['--no-warnings', 'src/server.js'], { cwd: ROOT, env: { ...env, ...extra } });
let server;
let cookie;
const desk = { 'x-desk': '1', 'Content-Type': 'application/json' };
const post = (url, body, headers = {}) => fetch(`${base}${url}`, { method: 'POST', headers: { ...desk, ...headers }, body: JSON.stringify(body) });

before(async () => {
  server = start();
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (d) => String(d).includes('running at') && resolve());
    server.on('exit', () => reject(new Error('server stopped early')));
  });
});
after(() => server.kill());

test('refuses to be public without a password', async () => {
  const p = start({ HOST: '0.0.0.0', APP_PASSWORD: '', PORT: String(PORT + 100) });
  let said = '';
  p.stderr.on('data', (d) => { said += d; });
  const code = await new Promise((r) => p.on('exit', r));
  assert.equal(code, 1);
  assert.match(said, /APP_PASSWORD/);
});

test('shows nothing until you sign in', async () => {
  for (const url of ['/api/overview', '/api/plan', '/api/settings', '/api/playbook']) assert.equal((await fetch(base + url)).status, 401, url);
  assert.equal((await post('/api/chat', { id: 'chat-aaaa', message: 'hi' })).status, 401);
  assert.equal((await fetch(`${base}/api/plan`, { headers: { cookie: `desk=${Date.now() + 1e9}.forged` } })).status, 401);
});

test('signs in with the right password only', async () => {
  assert.equal((await post('/api/login', { password: 'nope' })).status, 401);
  const res = await post('/api/login', { password: 'open sesame' });
  assert.equal(res.status, 200);
  const set = res.headers.get('set-cookie');
  assert.match(set, /HttpOnly/);
  assert.match(set, /SameSite=Strict/);
  cookie = set.split(';')[0];
  assert.equal((await fetch(`${base}/api/plan`, { headers: { cookie } })).status, 200);
});

test('other websites cannot act through a signed-in browser', async () => {
  const res = await fetch(`${base}/api/chat`, { method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'chat-aaaa', message: 'spend money' }) });
  assert.equal(res.status, 403);
});

test('checks what it is sent', async () => {
  const put = (body) => fetch(`${base}/api/settings`, { method: 'PUT', headers: { ...desk, cookie }, body: JSON.stringify(body) });
  assert.equal((await put({ cryptoVenue: 'kraken' })).status, 200);
  assert.equal((await put({ cryptoVenue: '__proto__' })).status, 400);
  assert.equal((await put({ stockCost: 5 })).status, 400);
  assert.equal((await fetch(`${base}/api/settings`, { method: 'PUT', headers: { ...desk, cookie }, body: '{oops' })).status, 400);
  assert.equal((await fetch(`${base}/api/asset/stock/NOPE`, { headers: { cookie } })).status, 404);
  assert.equal((await fetch(`${base}/api/playbook/..%2F..%2F.env`, { headers: { cookie } })).status, 404);
  assert.equal((await fetch(`${base}/.env`)).status, 404);
});

test('explains that the coach needs a key', async () => {
  const res = await post('/api/chat', { id: 'chat-aaaa', message: 'hi' }, { cookie });
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /ANTHROPIC_API_KEY/);
});

test('serves the page and every library it needs', async () => {
  const page = await fetch(base);
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
  const html = await page.text();
  const files = [...html.matchAll(/(?:href|src)="(\/[^"#]+)"/g)].map((m) => m[1]);
  assert.ok(files.length > 6);
  for (const f of [...files, '/vendor/charts.js', '/vendor/marked.js', '/vendor/purify.js']) assert.equal((await fetch(base + f)).status, 200, f);
});

test('locks out password guessing', async () => {
  for (let i = 0; i < 8; i++) await post('/api/login', { password: `guess ${i}` });
  assert.equal((await post('/api/login', { password: 'open sesame' })).status, 429);
});
