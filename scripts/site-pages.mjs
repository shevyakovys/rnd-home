import { readdir } from 'node:fs/promises';
import path from 'node:path';

export async function sitePages(root) {
  const pages = ['index.html', 'guide.html', 'privacy.html', 'about.html', 'contacts.html', 'conditions.html', 'process.html'];
  for (const dir of ['portfolio', 'services']) {
    const files = await readdir(path.join(root, dir));
    pages.push(...files.filter(file => file.endsWith('.html')).sort().map(file => dir + '/' + file));
  }
  return pages;
}
export function pageRoute(file) {
  return file === 'index.html' ? '/' : '/' + file;
}
