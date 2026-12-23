'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const IGNORE_DIRS = new Set(['node_modules', '.git']);
const errors = [];

function walkJsFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkJsFiles(full, out);
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

/* 1. Syntax check every .js file with `node --check` */
const jsFiles = walkJsFiles(ROOT).sort();
for (const file of jsFiles) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    const stderr = err.stderr ? err.stderr.toString('utf8').trim() : String(err);
    errors.push(`Syntax error in ${path.relative(ROOT, file)}:\n${stderr}`);
  }
}

/* 2. Validate JSON files (manifest.json, package.json, vercel.json) */
function validateJsonFile(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) {
    errors.push(`Missing required JSON file: ${relPath}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (err) {
    errors.push(`Invalid JSON in ${relPath}: ${err.message}`);
    return null;
  }
}

const manifest = validateJsonFile('manifest.json');
if (manifest) {
  for (const field of ['name', 'short_name', 'start_url', 'display']) {
    if (typeof manifest[field] !== 'string' || !manifest[field].trim()) {
      errors.push(`manifest.json missing non-empty string field "${field}"`);
    }
  }
  if (!Array.isArray(manifest.icons) || manifest.icons.length === 0) {
    errors.push('manifest.json must declare at least one icon');
  } else {
    for (const icon of manifest.icons) {
      const iconPath = path.resolve(ROOT, String(icon.src || ''));
      if (!icon.src || !fs.existsSync(iconPath)) {
        errors.push(`manifest.json icon not found on disk: ${icon.src}`);
      }
    }
  }
}

const pkg = validateJsonFile('package.json');
if (pkg) {
  if (pkg.name !== 'realcraft') errors.push(`package.json name should be "realcraft", got "${pkg.name}"`);
  if (pkg.dependencies && Object.keys(pkg.dependencies).length > 0) {
    errors.push('package.json must have zero external runtime dependencies');
  }
}

validateJsonFile('vercel.json');

/* 3. Validate DOM ID integrity between HTML and client JS */
function extractHtmlIds(htmlPath) {
  const src = fs.readFileSync(htmlPath, 'utf8');
  const ids = new Set();
  const re = /\bid\s*=\s*["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(src)) !== null) ids.add(m[1]);
  return ids;
}

function extractDynamicIds(jsSrc) {
  const ids = new Set();
  const reAttr = /\bid\s*=\s*["']([^"'$]+)["']/g;
  const reAssign = /\.id\s*=\s*['"]([^'"]+)['"]/g;
  const reObj = /\bid\s*:\s*['"]([^'"]+)['"]/g;
  let m;
  while ((m = reAttr.exec(jsSrc)) !== null) ids.add(m[1]);
  while ((m = reAssign.exec(jsSrc)) !== null) ids.add(m[1]);
  while ((m = reObj.exec(jsSrc)) !== null) ids.add(m[1]);
  return ids;
}

function extractReferencedIds(jsSrc) {
  const ids = new Set();
  const re = /document\.getElementById\(\s*['"]([^'"]+)['"]\s*\)/g;
  let m;
  while ((m = re.exec(jsSrc)) !== null) ids.add(m[1]);
  return ids;
}

const indexIds = extractHtmlIds(path.join(ROOT, 'index.html'));
const playIds = extractHtmlIds(path.join(ROOT, 'play.html'));

const siteJsPath = path.join(ROOT, 'js', 'site.js');
const siteJsSrc = fs.readFileSync(siteJsPath, 'utf8');
const siteDynamic = extractDynamicIds(siteJsSrc);
for (const id of extractReferencedIds(siteJsSrc)) {
  if (!indexIds.has(id) && !siteDynamic.has(id)) {
    errors.push(`DOM ID "${id}" referenced in js/site.js not found in index.html`);
  }
}

const clientJsDir = path.join(ROOT, 'js');
const gameJsFiles = fs.readdirSync(clientJsDir)
  .filter(f => f.endsWith('.js') && f !== 'site.js')
  .map(f => path.join(clientJsDir, f));

const gameDynamic = new Set();
for (const f of gameJsFiles) {
  for (const id of extractDynamicIds(fs.readFileSync(f, 'utf8'))) gameDynamic.add(id);
}
for (const f of gameJsFiles) {
  const src = fs.readFileSync(f, 'utf8');
  for (const id of extractReferencedIds(src)) {
    if (!playIds.has(id) && !gameDynamic.has(id)) {
      errors.push(`DOM ID "${id}" referenced in ${path.relative(ROOT, f)} not found in play.html`);
    }
  }
}

/* 4. Verify sw.js precaches all local js/*.js files and every asset exists */
const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const coreMatch = swSrc.match(/CORE_ASSETS\s*=\s*\[([\s\S]*?)\]/);
if (!coreMatch) {
  errors.push('sw.js missing CORE_ASSETS array');
} else {
  const assetList = [];
  const strRe = /['"]([^'"]+)['"]/g;
  let m;
  while ((m = strRe.exec(coreMatch[1])) !== null) assetList.push(m[1]);
  const assetSet = new Set(assetList.map(a => a.replace(/^\.\//, '')));

  for (const a of assetList) {
    if (a === './') continue;
    const diskPath = path.resolve(ROOT, a);
    if (!fs.existsSync(diskPath)) {
      errors.push(`sw.js CORE_ASSETS references missing file: ${a}`);
    }
  }
  for (const f of fs.readdirSync(clientJsDir).filter(x => x.endsWith('.js'))) {
    const rel = `js/${f}`;
    if (!assetSet.has(rel)) {
      errors.push(`sw.js CORE_ASSETS does not precache local script: ./${rel}`);
    }
  }
}

if (errors.length > 0) {
  console.error(`Syntax & integrity check FAILED (${errors.length} error${errors.length === 1 ? '' : 's'}):`);
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}

console.log(`OK: Checked ${jsFiles.length} JS files, manifest.json, package.json, vercel.json, sw.js precache, and all DOM IDs.`);
