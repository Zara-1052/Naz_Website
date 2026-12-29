// scripts/build.mjs — stitches src/partials into src/pages, copies static assets,
// and injects image dimensions into gallery manifests, producing dist/.
// Two-pass fail-fast: pass 1 validates everything in memory; pass 2 writes.
// A broken source tree never produces a partial dist/.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { galleryMarkup, prepareImages } from './gallery.mjs';
import { renderAbout } from '../studio/biography.mjs';
import about from '../content/about.json' with {type: 'json'};
import { build } from 'esbuild';
import { imageSize } from 'image-size';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGES_DIR = path.join(ROOT, 'src', 'pages');
const PARTIALS_DIR = path.join(ROOT, 'src', 'partials');
const DIST = path.join(ROOT, 'dist', 'public');

// Static assets copied into dist/ (repo-relative from → dist-relative to).
// Directories copy recursively; .DS_Store is always skipped.
const STATIC_COPIES = [
  { from: 'photos', to: 'photos' },
  { from: 'fonts/HelloWordsmith.ttf', to: 'fonts/HelloWordsmith.ttf' },
  { from: 'fonts/HelloSixBoys.ttf', to: 'fonts/HelloSixBoys.ttf' },
  { from: 'fonts/Poppins-Regular.ttf', to: 'fonts/Poppins-Regular.ttf' },
  { from: 'src/css', to: 'css' },
  // Keep import URLs available to tabs with the previous unbundled scripts.
  { from: 'src/js/rows.js', to: 'js/rows.js' },
  { from: 'src/js/publications.js', to: 'js/publications.js' },
  { from: 'studio/public/index.html', to: 'admin/write.html' },
  { from: 'studio/public/editor.css', to: 'admin/editor.css' },
  { from: 'studio/home.html', to: 'admin/index.html' },
  { from: 'studio/about.html', to: 'admin/about.html' },
  { from: 'studio/home.html', to: 'practice/index.html' },
  { from: 'content/home.json', to: 'content/home.json' },
];

// Gallery manifests: copied with per-item image dimensions (w/h) injected.
const DIMENSION_MANIFESTS = ['content/portfolio.json', 'content/cakes.json'];

// Manifests validated for JSON syntax and copied verbatim.
const VERBATIM_MANIFESTS = ['content/posts.json'];

const INCLUDE_PATTERN = /<!--\s*build:include\s+([\w.-]+)\s*-->/g;

class BuildError extends Error {}

function log(message) {
  process.stdout.write(`${message}\n`);
}

function fail(message) {
  process.stderr.write(`ERROR: ${message}\n`);
  process.exit(1);
}

// Empties dist/ instead of deleting the directory itself so a local static
// server whose working directory is dist/ doesn't wedge the build.
function emptyDist() {
  fs.mkdirSync(DIST, { recursive: true });
  for (const entry of fs.readdirSync(DIST)) {
    fs.rmSync(path.join(DIST, entry), { recursive: true, force: true });
  }
}

// macOS resolves paths case-insensitively but Netlify's Linux runner does not,
// so every repo path is verified segment-by-segment with exact case.
function assertRepoPathCase(relPath) {
  let dir = ROOT;
  for (const segment of relPath.split('/')) {
    let entries;
    try {
      entries = fs.readdirSync(dir);
    } catch {
      throw new BuildError(`path not found: ${relPath} (missing directory: ${path.relative(ROOT, dir)})`);
    }
    if (!entries.includes(segment)) {
      throw new BuildError(`path not found with exact case: ${relPath} (no "${segment}" in ${path.relative(ROOT, dir) || '.'})`);
    }
    dir = path.join(dir, segment);
  }
}

function loadPartials() {
  const partials = new Map();
  for (const name of fs.readdirSync(PARTIALS_DIR)) {
    if (name.endsWith('.html')) {
      partials.set(name, fs.readFileSync(path.join(PARTIALS_DIR, name), 'utf8'));
    }
  }
  return partials;
}

function buildPage(fileName, source, partials) {
  const stitched = source.replace(INCLUDE_PATTERN, (_match, partialName) => {
    if (!partials.has(partialName)) {
      throw new BuildError(`${fileName}: unknown partial "${partialName}" (have: ${[...partials.keys()].join(', ')})`);
    }
    return partials.get(partialName).trimEnd();
  });
  if (/build:include/.test(stitched)) {
    throw new BuildError(`${fileName}: unresolved build:include marker after stitching`);
  }
  const pageName = fileName.replace(/\.html$/, '');
  return stitched.replace(`data-page="${pageName}"`, `data-page="${pageName}" aria-current="page"`);
}

function buildManifest(relPath, { withDimensions }) {
  const raw = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  let data;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    throw new BuildError(`${relPath}: invalid JSON (${error.message})`);
  }
  if (!Array.isArray(data.items)) {
    throw new BuildError(`${relPath}: expected top-level {"items": [...]}`);
  }
  if (!withDimensions) {
    for (const item of data.items) {
      if (item.image) assertRepoPathCase(item.image.slice(1));
    }
    return { data, count: data.items.length };
  }
  const items = data.items.map((item, index) => {
    if (typeof item.src !== 'string' || !/^\/photos\/[a-zA-Z0-9_/-]+\.(jpg|jpeg|png|webp)$/i.test(item.src)) {
      throw new BuildError(`${relPath} item ${index}: "src" must name a JPG, PNG or WebP file under /photos/`);
    }
    if (typeof item.alt !== 'string' || item.alt.trim() === '') {
      throw new BuildError(`${relPath} item ${index} (${item.src}): "alt" is required`);
    }
    const repoRel = item.src.slice(1);
    assertRepoPathCase(repoRel);
    const { width, height } = imageSize(fs.readFileSync(path.join(ROOT, repoRel)));
    if (!width || !height) {
      throw new BuildError(`${relPath} item ${index}: could not read dimensions of ${item.src}`);
    }
    return { ...item, w: width, h: height };
  });
  return { data: { items }, count: items.length };
}

function copyFiltered(from, to) {
  fs.cpSync(from, to, {
    recursive: true,
    filter: source => path.basename(source) !== '.DS_Store' &&
      source !== path.join(ROOT, 'photos', 'art'),
  });
}

// The browser and Cloudflare can both retain a file after its HTML has changed.
// Keep the paths stable for older tabs, but give changed bytes a new cache key.
function versionPageAssets(fileName) {
  const file = path.join(DIST, fileName);
  const source = fs.readFileSync(file, 'utf8');
  const linkedAsset = /\b(href|src|data-manifest)="(\/?(?:css|js|admin|content)\/[\w.-]+\.(?:css|js|json))"/g;
  const html = source.replace(linkedAsset, (_, attribute, url) => {
    const asset = path.join(DIST, url);
    if (!fs.existsSync(asset)) throw new BuildError(`${fileName}: missing asset ${url}`);
    const version = createHash('sha256').update(fs.readFileSync(asset)).digest('hex').slice(0, 16);
    return `${attribute}="${url}?v=${version}"`;
  });
  fs.writeFileSync(file, html);
}

async function main() {
  // Pass 1 — validate and assemble everything in memory.
  const partials = loadPartials();
  if (partials.size === 0) {
    throw new BuildError(`no partials found in ${path.relative(ROOT, PARTIALS_DIR)}`);
  }

  const pageFiles = fs.readdirSync(PAGES_DIR).filter((name) => name.endsWith('.html'));
  if (pageFiles.length === 0) {
    throw new BuildError(`no pages found in ${path.relative(ROOT, PAGES_DIR)}`);
  }
  const builtPages = pageFiles.map((fileName) => ({
    fileName,
    html: buildPage(fileName, fs.readFileSync(path.join(PAGES_DIR, fileName), 'utf8'), partials),
  }));

  for (const { from } of STATIC_COPIES) {
    assertRepoPathCase(from);
  }

  const builtManifests = [
    ...DIMENSION_MANIFESTS.map((relPath) => ({ relPath, ...buildManifest(relPath, { withDimensions: true }) })),
    ...VERBATIM_MANIFESTS.map((relPath) => ({ relPath, ...buildManifest(relPath, { withDimensions: false }) })),
  ];

  const galleries = new Map(builtManifests.filter(m => DIMENSION_MANIFESTS.includes(m.relPath))
    .map(m => [path.basename(m.relPath, '.json'), m.data.items]));
  const { intro } = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/home.json'), 'utf8'));
  const introduction = intro.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
  for (const page of builtPages) {
    if (page.fileName === 'about.html') {
      page.html = renderAbout(page.html, about.bio);
      if (!page.html.includes('class="about-paragraph"')) throw new BuildError('Missing About biography');
    }
    page.html = page.html.replaceAll('{{introduction}}', () => introduction);
    page.html = page.html.replace(/<!-- gallery:(\w+) -->/g, (_, name) => {
      if (!galleries.has(name)) throw new BuildError('Unknown gallery: ' + name);
      return galleryMarkup(name, galleries.get(name));
    });
    page.html = page.html.replace('</head>', '  <link rel="icon" href="/photos/mark.png">\n</head>');
  }

  // Pass 2 — wipe dist/ contents and write everything.
  emptyDist();

  for (const { fileName, html } of builtPages) {
    fs.writeFileSync(path.join(DIST, fileName), html);
    log(`built: ${fileName}`);
  }

  for (const { from, to } of STATIC_COPIES) {
    const dest = path.join(DIST, to);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    copyFiltered(path.join(ROOT, from), dest);
  }
  log(`copied: ${STATIC_COPIES.length} static entries`);

  for (const { relPath, data, count } of builtManifests) {
    const dest = path.join(DIST, relPath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, `${JSON.stringify(data, null, 2)}\n`);
    log(`manifest validated: ${relPath} (${count} items)`);
  }

  // Bundle imports so a change in a shared module versions every affected page.
  await build({
    entryPoints: {
      'admin/editor': 'studio/editor.mjs',
      'admin/about': 'studio/about-editor.mjs',
      'js/site': 'src/js/site.js',
      'js/gallery': 'src/js/gallery.js',
      'js/posts': 'src/js/posts.js',
      'js/home-editor': 'src/js/home-editor.js',
    },
    bundle: true, format: 'esm', platform: 'browser', outdir: DIST,
  });
  for (const { fileName } of builtPages) versionPageAssets(fileName);
  for (const { to } of STATIC_COPIES) {
    if (to.endsWith('.html')) versionPageAssets(to);
  }
  await build({
    entryPoints: ['studio/server.mjs'], platform: 'node', format: 'esm',
    bundle: true, outfile: path.join(ROOT, 'dist/server.mjs'),
  });
  await prepareImages(DIST, [...galleries.values()].flat());
  log(`build complete → ${path.relative(ROOT, DIST)}/`);
}

try {
  await main();
} catch (error) {
  if (error instanceof BuildError) {
    fail(error.message);
  }
  throw error;
}
