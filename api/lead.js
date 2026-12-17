import { mkdir, appendFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const attempts = new Map();
const WINDOW_MS = 60_000;
const LIMIT = 8;

function respond(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(status).json(body);
}

function clean(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return respond(res, 405, { ok: false, error: 'Метод не поддерживается.' });
  }
  if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
    return respond(res, 415, { ok: false, error: 'Ожидается JSON.' });
  }
  if (Number(req.headers['content-length'] || 0) > 8192) {
    return respond(res, 413, { ok: false, error: 'Слишком большой запрос.' });
  }
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (origin && host) {
    try {
      if (new URL(origin).host !== String(host).split(',')[0].trim()) {
        return respond(res, 403, { ok: false, error: 'Недопустимый источник запроса.' });
      }
    } catch {
      return respond(res, 403, { ok: false, error: 'Недопустимый источник запроса.' });
    }
  }
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return respond(res, 400, { ok: false, error: 'Проверьте данные заявки.' });
  }
  if (Buffer.byteLength(JSON.stringify(body), 'utf8') > 8192) return respond(res, 413, { ok: false, error: 'Слишком большой запрос.' });
  if (clean(body.website, 200)) return respond(res, 400, { ok: false, error: 'Не удалось отправить заявку.' });
  const name = clean(body.name, 100).replace(/[\r\n\t]/g, ' ');
  const phone = clean(body.phone, 40);
  const digits = phone.replace(/\D/g, '');
  if (name.length < 2 || !/^[+\d\s().-]+$/.test(phone) || digits.length < 10 || digits.length > 15 || body.consent !== true) {
    return respond(res, 400, { ok: false, error: 'Укажите имя, корректный телефон и согласие на обработку данных.' });
  }

  // Best-effort protection per warm instance. Configure a shared rate limiter at the edge for production.
  const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  const now = Date.now();
  if (attempts.size > 2000) {
    for (const [key, entry] of attempts) if (now - entry.start >= WINDOW_MS) attempts.delete(key);
    if (attempts.size > 2000) return respond(res, 429, { ok: false, error: 'Попробуйте позже.' });
  }
  let entry = attempts.get(ip);
  if (!entry || now - entry.start >= WINDOW_MS) {
    entry = { start: now, count: 0 };
    attempts.set(ip, entry);
  }
  if (++entry.count > LIMIT) {
    res.setHeader('Retry-After', '60');
    return respond(res, 429, { ok: false, error: 'Слишком много попыток. Попробуйте через минуту.' });
  }

  const storage = process.env.LEAD_STORAGE_DIR;
  if (storage) {
    const projectRoot = fileURLToPath(new URL('../', import.meta.url));
    const directory = path.resolve(storage);
    const relative = path.relative(projectRoot, directory);
    if (!path.isAbsolute(storage) || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))) {
      return respond(res, 503, { ok: false, error: 'Приём заявок временно недоступен.' });
    }
    try {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await appendFile(path.join(directory, 'leads.jsonl'), JSON.stringify({
        receivedAt: new Date().toISOString(), name, phone,
        project: clean(body.project, 120), message: clean(body.message, 1000), consent: true
      }) + '\n', { encoding: 'utf8', mode: 0o600 });
      return respond(res, 200, { ok: true });
    } catch {
      return respond(res, 502, { ok: false, error: 'Не удалось сохранить заявку. Попробуйте позже.' });
    }
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (process.env.ENABLE_TELEGRAM_LEADS !== 'true' || !token || !chat) return respond(res, 503, { ok: false, error: 'Приём заявок временно недоступен.' });
  const lines = [
    'Новая заявка — ДонДом',
    'Имя: ' + name,
    'Телефон: ' + phone,
    clean(body.project, 120) ? 'Проект: ' + clean(body.project, 120) : '',
    clean(body.message, 1000) ? 'Комментарий: ' + clean(body.message, 1000) : '',
    'Согласие на обработку данных получено.'
  ].filter(Boolean);
  try {
    const response = await fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: lines.join('\n') }),
      signal: AbortSignal.timeout(8000)
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error('Delivery failed');
    return respond(res, 200, { ok: true });
  } catch {
    return respond(res, 502, { ok: false, error: 'Не удалось доставить заявку. Попробуйте позже.' });
  }
}
