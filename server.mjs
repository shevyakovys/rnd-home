import http from 'node:http';
import path from 'node:path';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import lead from './api/lead.js';

const root = path.resolve(fileURLToPath(new URL('./dist/', import.meta.url)));
const types = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.xml':'application/xml; charset=utf-8', '.txt':'text/plain; charset=utf-8' };

http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/lead') {
      if (req.method === 'POST') {
        let size = 0;
        const chunks = [];
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 8192) { res.writeHead(413); res.end(); return; }
          chunks.push(chunk);
        }
        try { req.body = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
        catch { req.body = null; }
      }
      const adapter = {
        setHeader: (key, value) => res.setHeader(key, value),
        status(code) { res.statusCode = code; return this; },
        json(data) { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(data)); }
      };
      // Only trust forwarded headers when a trusted reverse proxy overwrites them.
      if (process.env.TRUST_PROXY !== 'true') {
        delete req.headers['x-forwarded-host'];
        req.headers['x-forwarded-for'] = req.socket.remoteAddress || 'unknown';
      }
      await lead(req, adapter);
      return;
    }
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
    const pathname = decodeURIComponent(url.pathname);
    let file = path.resolve(root, '.' + pathname);
    if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
    if (pathname.endsWith('/')) file = path.join(file, 'index.html');
    const info = await stat(file);
    if (!info.isFile()) { res.writeHead(404); res.end(); return; }
    const content = await readFile(file);
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    res.setHeader('Content-Length', content.length);
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch {
    if (!res.headersSent) res.writeHead(404);
    res.end('Not found');
  }
}).listen(Number(process.env.PORT || 8080), process.env.HOST || '127.0.0.1', () => {
  console.log('ДонДом: сервер запущен на порту ' + (process.env.PORT || 8080));
});
