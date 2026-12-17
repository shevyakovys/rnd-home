import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/lead.js';

async function invoke(body, extra = {}) {
  const result = { headers: {} };
  const res = {
    setHeader(key, value) { result.headers[key] = value; },
    status(code) { result.status = code; return this; },
    json(data) { result.data = data; return this; }
  };
  await handler({ method: 'POST', headers: { 'content-type': 'application/json', host: 'example.test' }, body, ...extra }, res);
  return result;
}

test('rejects invalid requests and cross-origin submissions', async () => {
  assert.equal((await invoke({}, { method: 'GET' })).status, 405);
  assert.equal((await invoke({ name: 'Иван', phone: '123', consent: true })).status, 400);
  assert.equal((await invoke({ name: 'Иван', phone: '+79991234567', consent: true }, {
    headers: { 'content-type': 'application/json', host: 'example.test', origin: 'https://other.test' }
  })).status, 403);
});

test('requires configuration and delivers only after Telegram confirms', async () => {
  const body = { name: 'Иван', phone: '+79991234567', consent: true };
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.TELEGRAM_CHAT_ID;
  assert.equal((await invoke(body)).status, 503);
  process.env.ENABLE_TELEGRAM_LEADS = 'true';
  process.env.TELEGRAM_BOT_TOKEN = 'test';
  process.env.TELEGRAM_CHAT_ID = '123';
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });
    assert.equal((await invoke(body)).status, 200);
    globalThis.fetch = async () => { throw new Error('offline'); };
    assert.equal((await invoke(body)).status, 502);
  } finally {
    globalThis.fetch = original;
    delete process.env.ENABLE_TELEGRAM_LEADS;
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
  }
});

test('persists leads only outside the project', async () => {
  const { mkdtemp, readFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const directory = await mkdtemp(path.join(tmpdir(), 'dondom-test-'));
  const body = { name: 'Иван', phone: '+79991234567', consent: true, project: 'Степной' };
  try {
    process.env.LEAD_STORAGE_DIR = './unsafe';
    assert.equal((await invoke(body)).status, 503);
    process.env.LEAD_STORAGE_DIR = directory;
    assert.equal((await invoke(body)).status, 200);
    const saved = JSON.parse((await readFile(path.join(directory, 'leads.jsonl'), 'utf8')).trim());
    assert.equal(saved.name, body.name);
    assert.equal(saved.consent, true);
  } finally {
    delete process.env.LEAD_STORAGE_DIR;
    await rm(directory, { recursive: true, force: true });
  }
});
