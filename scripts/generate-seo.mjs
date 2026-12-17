import { mkdir, writeFile, rm, readFile } from 'node:fs/promises';

const publicDir = new URL('../', import.meta.url);
const raw = process.env.SITE_URL || 'https://rnd-home.vercel.app';
let origin;
if (raw) {
  const url = new URL(raw);
  if (!['https:', 'http:'].includes(url.protocol) || url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
    throw new Error('SITE_URL должен содержать только протокол и домен, например https://example.ru');
  }
  origin = url.origin;
}
const routes = ['/', '/projects/stepnoy.html', '/projects/yuzhny.html', '/projects/azov.html', '/guide.html'];
await mkdir(publicDir, { recursive: true });
await writeFile(new URL('robots.txt', publicDir), 'User-agent: *\nAllow: /\n' + (origin ? `\nSitemap: ${origin}/sitemap.xml\n` : ''));
if (origin) {
  const escapeXml = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
  const entries = routes.map(path => `  <url><loc>${escapeXml(origin + path)}</loc></url>`).join('\n');
  // Keep canonical URLs in the generated HTML aligned with the deployment domain.
  for (const route of routes) {
    const file = new URL(route === '/' ? 'index.html' : route.slice(1), publicDir);
    let html;
    try { html = await readFile(file, 'utf8'); }
    catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    html = html.replace(/\s*<link\b[^>]*rel=["']canonical["'][^>]*>/gi, '')
      .replace(/\s*<meta\b[^>]*property=["']og:url["'][^>]*>/gi, '');
    const canonical = escapeXml(origin + route);
    html = html.replace(/<\/head>/i, `<link rel="canonical" href="${canonical}"><meta property="og:url" content="${canonical}"></head>`);
    await writeFile(file, html);
  }
  await writeFile(new URL('sitemap.xml', publicDir), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`);
} else {
  await rm(new URL('sitemap.xml', publicDir), { force: true });
  console.info('SITE_URL не задан. Для генерации sitemap.xml укажите публичный адрес сайта.');
}
