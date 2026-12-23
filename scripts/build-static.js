'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

const PUBLIC_FILES = ['index.html', 'play.html', 'manifest.json', 'sw.js', 'robots.txt', 'sitemap.xml', 'llms.txt'];
const PUBLIC_DIRS = ['assets', 'css', 'js'];

for (const file of PUBLIC_FILES) {
  const src = path.join(ROOT, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(DIST, file));
  }
}

for (const dir of PUBLIC_DIRS) {
  const src = path.join(ROOT, dir);
  if (fs.existsSync(src)) {
    fs.cpSync(src, path.join(DIST, dir), { recursive: true });
  }
}

console.log('Built static REALCRAFT bundle in dist/');
