import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = path.join(root, 'dist');
execFileSync(process.execPath, [path.join(root, 'scripts/generate-seo.mjs')], { cwd: root, stdio: 'inherit' });
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
const entries = await readdir(root, { withFileTypes: true });
for (const entry of entries) {
  if ((entry.isFile() && /\.(html|css|js|ico|webmanifest|txt|xml)$/.test(entry.name)) ||
      (entry.isDirectory() && ['assets', 'portfolio', 'services'].includes(entry.name))) {
    await cp(path.join(root, entry.name), path.join(dist, entry.name), { recursive: true });
  }
}
