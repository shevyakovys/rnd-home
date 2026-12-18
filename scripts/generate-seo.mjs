import { writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { sitePages, pageRoute } from './site-pages.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const url = new URL(process.env.SITE_URL || 'https://shevyakovys.github.io/rnd-home');
if (!['https:', 'http:'].includes(url.protocol) || url.search || url.hash || url.username || url.password) {
  throw new Error('SITE_URL должен содержать протокол, домен и при необходимости путь');
}
const base = url.origin + url.pathname.replace(/\/$/, '');
const escape = s => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll("'", '&apos;');
const files = await sitePages(root);
for (const file of files) {
  const target = new URL('../' + file, import.meta.url);
  let html = await readFile(target, 'utf8');
  html = html.replace(/\s*<link\b[^>]*rel=["']canonical["'][^>]*>/gi, '')
    .replace(/\s*<meta\b[^>]*property=["']og:url["'][^>]*>/gi, '');
  const canonical = escape(base + pageRoute(file));
  html = html.replace(/<\/head>/i, '<link rel="canonical" href="' + canonical + '"><meta property="og:url" content="' + canonical + '"></head>');
  await writeFile(target, html);
}
const routes = files.filter(file => file !== 'privacy.html').map(pageRoute);
await writeFile(new URL('../robots.txt', import.meta.url), 'User-agent: *\nAllow: /\n\nSitemap: ' + base + '/sitemap.xml\n');
await writeFile(new URL('../sitemap.xml', import.meta.url), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  routes.map(route => '  <url><loc>' + escape(base + route) + '</loc></url>').join('\n') + '\n</urlset>\n');
