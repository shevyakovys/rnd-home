import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = path.join(root, 'pages-dist');
const url = new URL(process.env.PAGES_URL || 'https://shevyakovys.github.io/rnd-home/');
if (url.protocol !== 'https:' || url.search || url.hash || url.username || url.password) {
  throw new Error('PAGES_URL must be an HTTPS URL without credentials, query or fragment');
}
const base = url.pathname.replace(/\/$/, '');
const origin = url.origin;
const endpoint = process.env.PAGES_LEAD_ENDPOINT || '';
if (endpoint && new URL(endpoint).protocol !== 'https:') throw new Error('Lead endpoint must use HTTPS');

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true });
await cp(path.join(root, 'projects'), path.join(out, 'projects'), { recursive: true });
const htmlFiles = [
  'index.html', 'guide.html', 'privacy.html',
  ...(await readdir(path.join(root, 'projects'))).filter(f => f.endsWith('.html')).map(f => 'projects/' + f)
];
const escape = s => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
for (const file of htmlFiles) {
  let html = await readFile(path.join(root, file), 'utf8');
  html = html.replace(/\s*<link\b[^>]*rel=["']canonical["'][^>]*>/gi, '')
    .replace(/\s*<meta\b[^>]*property=["']og:url["'][^>]*>/gi, '')
    .replace(/\b(href|src)="\/(?!\/)/g, (_, attr) => attr + '="' + base + '/')
    .replace(/(property="og:image"\s+content=")\/(?!\/)/g, '$1' + origin + base + '/');
  const route = file === 'index.html' ? '/' : '/' + file;
  const canonical = escape(origin + base + route);
  html = html.replace('</head>', '<link rel="canonical" href="' + canonical + '"><meta property="og:url" content="' + canonical + '"></head>');
  html = html.replace('<script defer src="' + base + '/assets/site.js"></script>',
    '<script defer src="' + base + '/assets/deployment.js"></script><script defer src="' + base + '/assets/site.js"></script>');
  await writeFile(path.join(out, file), html);
}
await writeFile(path.join(out, 'assets/deployment.js'), 'window.DONDOM_CONFIG = ' + JSON.stringify({ staticPages: true, leadEndpoint: endpoint }) + ';\n');
const routes = ['/', '/projects/stepnoy.html', '/projects/yuzhny.html', '/projects/azov.html', '/guide.html'];
await writeFile(path.join(out, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  routes.map(route => '  <url><loc>' + escape(origin + base + route) + '</loc></url>').join('\n') + '\n</urlset>\n');
await writeFile(path.join(out, 'robots.txt'), 'User-agent: *\nAllow: /\n\nSitemap: ' + origin + base + '/sitemap.xml\n');
await writeFile(path.join(out, '.nojekyll'), '');
console.log('Pages build ready:', origin + base + '/');
