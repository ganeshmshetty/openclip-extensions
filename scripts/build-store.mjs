#!/usr/bin/env node
// build-store.mjs — generates the static store catalog for the in-app extension
// store from raw manifests, published zips, download stats, and featured ids.
//
// Output (gitignored; deployed to GitHub Pages in CI):
//   store/catalog.json            lean index consumed by the app
//   store/details/<id>.json       per-extension detail document (README, options, ...)
//
// Contract: validate every input before writing anything. A missing manifest,
// zip, required field, or a version mismatch fails the run with a clear error
// instead of emitting a partial store.
//
// Usage: node scripts/build-store.mjs [--out store]

import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const SCHEMA_VERSION = 1;
const REPO = 'ganeshmshetty/openclip-extensions';
const BRANCH = 'main';

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
}

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, 'raw');
const PUBLISHED_DIR = path.join(ROOT, 'published');
const OUT_DIR = path.resolve(ROOT, arg('out', 'store'));

function rel(file) {
  return path.relative(ROOT, file) || file;
}

function fail(message) {
  throw new Error(message);
}

function readJsonFile(file, label) {
  if (!existsSync(file)) fail(`Missing ${label}: ${rel(file)}`);
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    fail(`Could not read ${label} at ${rel(file)}: ${err.message}`);
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    fail(`Invalid JSON in ${label} at ${rel(file)}: ${err.message}`);
  }
}

function requireString(value, label) {
  if (typeof value !== 'string' || value.trim() === '') {
    fail(`Missing required field ${label}`);
  }
  return value;
}

function loadEnglishLocale(pkgDir, pkgName) {
  const enPath = path.join(pkgDir, 'locales', 'en.json');
  if (!existsSync(enPath)) return undefined;
  const parsed = readJsonFile(enPath, `English locale for ${pkgName}`);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  fail(`English locale for ${pkgName} must be a JSON object: ${rel(enPath)}`);
}

// Mirrors resolveText in web/scripts/sync-extensions.ts so details match the
// website's synced metadata (in-app store and website read the same manifest).
function resolveText(val, enLocale) {
  if (!val) return '';
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (enLocale && trimmed.length >= 3 && trimmed.startsWith('%') && trimmed.endsWith('%')) {
      const key = trimmed.slice(1, -1);
      if (typeof enLocale[key] === 'string' && enLocale[key].trim()) {
        return enLocale[key].trim();
      }
    }
    return trimmed;
  }
  if (typeof val === 'object') {
    if (typeof val.en === 'string' && val.en.trim()) return val.en.trim();
    for (const k of Object.keys(val)) {
      if (typeof val[k] === 'string' && val[k].trim()) return val[k].trim();
    }
  }
  return '';
}

function manifestActions(manifest) {
  if (Array.isArray(manifest.actions) && manifest.actions.length > 0) return manifest.actions;
  return manifest.action ? [manifest.action] : [];
}

function determineActionType(manifest) {
  const actions = manifestActions(manifest);
  if (actions.length > 1) return 'Action Group';
  const action = actions[0];
  if (!action) return 'Native Action';

  if (action.type) {
    switch (String(action.type).toLowerCase()) {
      case 'javascript':
        return 'JavaScript';
      case 'shell':
        return 'Shell Script';
      case 'applescript':
        return 'AppleScript';
      case 'url':
        return 'URL Template';
      case 'keypress':
        return 'Keypress Simulation';
      case 'shortcut':
        return 'macOS Shortcut';
      case 'group':
        return 'Action Group';
      case 'service':
        return 'macOS Service';
      default:
        return String(action.type).charAt(0).toUpperCase() + String(action.type).slice(1);
    }
  }

  if (action.url) return 'URL Template';
  if (typeof action.script === 'string') {
    if (action.script.endsWith('.js')) return 'JavaScript';
    if (action.script.endsWith('.sh') || action.script.endsWith('.zsh')) return 'Shell Script';
    if (action.script.endsWith('.applescript') || action.script.endsWith('.scpt')) return 'AppleScript';
    if (action.script.endsWith('.py')) return 'Python Script';
  }
  if (action.keyCodes || action.keyEquivalent) return 'Keypress Simulation';

  return 'Native Action';
}

function fallbackIdentifier(pkgName) {
  return `com.openclip.${pkgName.replace(/\.openclipext$/, '').toLowerCase()}`;
}

function listTrackedManifests() {
  let out;
  try {
    out = execFileSync('git', ['ls-files', '-z', '--', 'raw'], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    });
  } catch (err) {
    fail(`Could not list tracked raw manifests with git (run from the repository root): ${err.message}`);
  }
  return out
    .split('\0')
    .filter(Boolean)
    .filter((file) => /^raw\/[^/]+\/openclip\.json$/.test(file))
    .sort();
}

function loadRawPackages() {
  const files = listTrackedManifests();
  if (files.length === 0) fail('No tracked raw/*.openclip.json manifests found; refusing to build an empty store.');

  const byId = new Map();
  const packages = [];

  for (const relManifest of files) {
    const manifestPath = path.join(ROOT, relManifest);
    const pkgDir = path.dirname(manifestPath);
    const pkgName = path.basename(pkgDir);
    const manifest = readJsonFile(manifestPath, `manifest for ${pkgName}`);
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
      fail(`Manifest must be a JSON object: ${relManifest}`);
    }

    let identifier;
    if (manifest.identifier !== undefined && manifest.identifier !== null) {
      identifier = requireString(manifest.identifier, `identifier in ${relManifest}`);
    } else {
      identifier = fallbackIdentifier(pkgName);
    }
    if (identifier !== identifier.toLowerCase()) {
      fail(`Extension identifier must be lowercase: ${identifier} (${relManifest})`);
    }

    const key = identifier.toLowerCase();
    if (byId.has(key)) {
      const previous = byId.get(key);
      fail(
        `Duplicate extension identifier ${identifier}: ${previous.relManifest} and ${relManifest}`
      );
    }

    const pkg = {
      id: identifier,
      dir: pkgDir,
      pkgName,
      relManifest,
      manifest,
      enLocale: loadEnglishLocale(pkgDir, pkgName),
    };
    byId.set(key, pkg);
    packages.push(pkg);
  }

  return { packages, byId };
}

function loadCatalog() {
  const catalogPath = path.join(PUBLISHED_DIR, 'catalog.json');
  const catalog = readJsonFile(catalogPath, 'published catalog');
  if (!catalog || typeof catalog !== 'object' || !Array.isArray(catalog.extensions)) {
    fail(`Published catalog must be an object with an "extensions" array: ${rel(catalogPath)}`);
  }

  const entries = [];
  const seen = new Map();
  for (const entry of catalog.extensions) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      fail(`Invalid extension entry in ${rel(catalogPath)}: expected an object`);
    }
    const id = requireString(entry.id, `extension id in ${rel(catalogPath)}`);
    const lowerId = id.toLowerCase();
    if (id !== lowerId) {
      fail(`Extension id must be lowercase in ${rel(catalogPath)}: ${id}`);
    }
    if (seen.has(lowerId)) {
      fail(`Duplicate extension id in ${rel(catalogPath)}: ${id}`);
    }
    seen.set(lowerId, entry);
    entries.push(entry);
  }
  return entries;
}

function loadStats() {
  const statsPath = path.join(PUBLISHED_DIR, 'extension-stats.json');
  const stats = readJsonFile(statsPath, 'extension download stats');
  if (
    !stats ||
    typeof stats !== 'object' ||
    !stats.downloads ||
    typeof stats.downloads !== 'object' ||
    Array.isArray(stats.downloads)
  ) {
    fail(`Download stats must be an object with a "downloads" object: ${rel(statsPath)}`);
  }
  return stats.downloads;
}

function loadFeatured() {
  const featuredPath = path.join(PUBLISHED_DIR, 'featured.json');
  const raw = readJsonFile(featuredPath, 'featured extensions list');
  if (!Array.isArray(raw)) {
    fail(`Featured extensions list must be a JSON array: ${rel(featuredPath)}`);
  }
  return raw
    .filter((id) => typeof id === 'string' && id.trim() !== '')
    .map((id) => id.trim());
}

function resolveDetailsFields(pkg) {
  const { manifest, enLocale, pkgName, dir } = pkg;
  const name =
    resolveText(manifest.name, enLocale) ||
    resolveText(manifest.action?.title, enLocale) ||
    resolveText(manifest.actions?.[0]?.title, enLocale) ||
    pkgName.replace(/\.openclipext$/, '');
  const description = resolveText(manifest.description, enLocale);
  const author = manifest.author || 'OpenClip Team';
  const version = typeof manifest.version === 'string' && manifest.version.trim() ? manifest.version : '1.0.0';
  const minOpenClipVersion =
    typeof manifest.minOpenClipVersion === 'string' && manifest.minOpenClipVersion.trim()
      ? manifest.minOpenClipVersion.trim()
      : '';

  const options = Array.isArray(manifest.options)
    ? manifest.options.map((o) => ({
        identifier: o.identifier,
        label: resolveText(o.label, enLocale) || o.identifier,
        type: o.type || 'string',
        default: o.default,
        values: Array.isArray(o.choices)
          ? o.choices.map((c) => resolveText(c?.label, enLocale) || String(c?.value ?? ''))
          : Array.isArray(o.values)
            ? o.values
            : undefined,
        description: resolveText(o.description, enLocale),
      }))
    : [];

  const actionType = determineActionType(manifest);
  const actions = manifestActions(manifest);

  const subActions = [];
  const groupAction = actions.find((action) => action?.type === 'group');
  if (groupAction && Array.isArray(groupAction.subActions)) {
    for (const sa of groupAction.subActions) {
      subActions.push({
        id: sa.id,
        title: resolveText(sa.title, enLocale) || sa.id || 'Action',
        type: sa.type || 'shell',
        icon: sa.icon,
      });
    }
  } else if (actions.length > 1) {
    for (const sa of actions) {
      subActions.push({
        id: sa.identifier || sa.id,
        title: resolveText(sa.title, enLocale) || sa.identifier || 'Action',
        type: sa.type || 'action',
        icon: sa.icon,
      });
    }
  }

  const requirements = manifest.requirements || actions[0]?.requirements;

  const readmePath = path.join(dir, 'README.md');
  let hasAuthoredReadme = false;
  let readmeMarkdown = '';
  if (existsSync(readmePath)) {
    const content = readFileSync(readmePath, 'utf8').trim();
    if (content.length > 0) {
      hasAuthoredReadme = true;
      readmeMarkdown = content;
    }
  }

  const keywords = Array.isArray(manifest.keywords) ? manifest.keywords : [];
  if (keywords.some((keyword) => typeof keyword !== 'string')) {
    fail(`Manifest keywords must be an array of strings: ${pkg.relManifest}`);
  }

  return {
    name,
    description,
    author,
    version,
    minOpenClipVersion,
    actionType,
    sourceURL: `https://github.com/${REPO}/tree/${BRANCH}/raw/${pkgName}`,
    hasAuthoredReadme,
    readmeMarkdown,
    options,
    requirements,
    keywords,
    subActions,
  };
}

function listZipFiles(zipPath, pkgName) {
  const listing = spawnSync('unzip', ['-Z1', zipPath], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (listing.error) {
    fail(`Could not run unzip for ${rel(zipPath)}: ${listing.error.message}`);
  }
  if (listing.status !== 0) {
    fail(`unzip failed for ${rel(zipPath)} (exit ${listing.status}): ${listing.stderr?.trim() || ''}`);
  }

  const prefix = `${pkgName}/`;
  const files = [];
  for (const rawEntry of listing.stdout.split(/\r?\n/)) {
    if (!rawEntry) continue;
    const entry = rawEntry.replace(/\\/g, '/');
    if (entry.endsWith('/')) continue;
    if (!entry.startsWith(prefix)) {
      fail(`Published zip ${rel(zipPath)} contains an entry outside ${prefix}: ${entry}`);
    }
    const relative = entry.slice(prefix.length);
    if (relative) files.push(relative);
  }
  files.sort();
  if (files.length === 0) fail(`Published zip is empty: ${rel(zipPath)}`);
  return files;
}

function readZipManifest(zipPath, pkgName) {
  const entry = `${pkgName}/openclip.json`;
  const read = spawnSync('unzip', ['-p', zipPath, entry], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  if (read.error) {
    fail(`Could not read ${entry} from ${rel(zipPath)}: ${read.error.message}`);
  }
  if (read.status !== 0) {
    fail(`Published zip ${rel(zipPath)} is missing ${entry}; rebuild the package before publishing the store.`);
  }
  try {
    return JSON.parse(read.stdout);
  } catch (err) {
    fail(`Published zip ${rel(zipPath)} has invalid JSON in ${entry}: ${err.message}`);
  }
}

function validateDownloadURL(downloadURL, id, version, pkgName) {
  let parsed;
  try {
    parsed = new URL(downloadURL);
  } catch {
    fail(`Invalid downloadURL for ${id}: ${downloadURL}`);
  }
  const marker = '/releases/download/';
  const idx = parsed.pathname.indexOf(marker);
  if (idx === -1) {
    fail(`downloadURL for ${id} is not a GitHub release download URL: ${downloadURL}`);
  }
  const remainder = parsed.pathname.slice(idx + marker.length);
  const slash = remainder.indexOf('/');
  if (slash === -1) {
    fail(`downloadURL for ${id} is missing the release asset name: ${downloadURL}`);
  }
  const tag = decodeURIComponent(remainder.slice(0, slash));
  const asset = decodeURIComponent(remainder.slice(slash + 1));
  if (tag !== `${id}@${version}`) {
    fail(
      `downloadURL for ${id} points at release tag "${tag}", expected "${id}@${version}": ${downloadURL}`
    );
  }
  if (asset !== `${pkgName}.zip`) {
    fail(`downloadURL for ${id} points at asset "${asset}", expected "${pkgName}.zip": ${downloadURL}`);
  }
}

function build() {
  const { packages, byId: rawById } = loadRawPackages();
  const catalogEntries = loadCatalog();
  const statsDownloads = loadStats();
  const featured = loadFeatured();

  const catalogById = new Map();
  for (const entry of catalogEntries) catalogById.set(entry.id.toLowerCase(), entry);

  for (const pkg of packages) {
    if (!catalogById.has(pkg.id)) {
      fail(
        `Raw package ${pkg.pkgName} (${pkg.id}) is missing from published/catalog.json. ` +
          `Regenerate the catalog (build workflow) before generating the store.`
      );
    }
  }
  for (const entry of catalogEntries) {
    if (!rawById.has(entry.id)) {
      fail(
        `published/catalog.json lists ${entry.id}, but no tracked raw/*.openclipext/openclip.json ` +
          `manifest declares that identifier.`
      );
    }
  }

  const catalogExtensions = [];
  const detailsById = new Map();

  for (const entry of catalogEntries) {
    const id = entry.id;
    const lowerId = id.toLowerCase();
    const pkg = rawById.get(lowerId);
    const { pkgName, manifest } = pkg;

    for (const field of [
      'id',
      'name',
      'description',
      'author',
      'version',
      'downloadCount',
      'downloadURL',
      'icon',
      'iconURL',
      'publishedAt',
      'addedAt',
    ]) {
      if (entry[field] === undefined || entry[field] === null) {
        fail(`published/catalog.json entry ${id} is missing required field "${field}"`);
      }
    }
    requireString(entry.name, `name for ${id} in published/catalog.json`);
    requireString(entry.author, `author for ${id} in published/catalog.json`);
    requireString(entry.version, `version for ${id} in published/catalog.json`);
    requireString(entry.downloadURL, `downloadURL for ${id} in published/catalog.json`);
    requireString(entry.icon, `icon for ${id} in published/catalog.json`);
    requireString(entry.iconURL, `iconURL for ${id} in published/catalog.json`);
    requireString(entry.publishedAt, `publishedAt for ${id} in published/catalog.json`);
    requireString(entry.addedAt, `addedAt for ${id} in published/catalog.json`);
    if (typeof entry.description !== 'string') {
      fail(`description for ${id} in published/catalog.json must be a string`);
    }
    if (typeof entry.downloadCount !== 'number' || !Number.isFinite(entry.downloadCount)) {
      fail(`downloadCount for ${id} in published/catalog.json must be a number`);
    }

    const manifestIdentifier = manifest.identifier || fallbackIdentifier(pkgName);
    if (manifestIdentifier !== id) {
      fail(
        `Identifier mismatch for ${pkgName}: raw manifest declares ${manifestIdentifier} ` +
          `but published/catalog.json lists ${id}.`
      );
    }

    const detailsFields = resolveDetailsFields(pkg);
    const manifestVersion = detailsFields.version;
    if (manifestVersion !== entry.version) {
      fail(
        `Version mismatch for ${id}: ${pkg.relManifest} is ${manifestVersion} but ` +
          `published/catalog.json is ${entry.version}. The catalog is stale relative to raw/; ` +
          `run the build workflow to publish the release and regenerate the catalog before ` +
          `generating the store.`
      );
    }

    const version = entry.version;
    validateDownloadURL(entry.downloadURL, id, version, pkgName);

    const zipPath = path.join(PUBLISHED_DIR, `${pkgName}.zip`);
    if (!existsSync(zipPath)) {
      fail(
        `Missing published zip for ${id}: expected ${rel(zipPath)} to match ${entry.downloadURL}`
      );
    }
    const zipManifest = readZipManifest(zipPath, pkgName);
    const zipIdentifier = zipManifest.identifier || fallbackIdentifier(pkgName);
    if (zipIdentifier !== id) {
      fail(
        `Published zip ${rel(zipPath)} contains identifier ${zipIdentifier}, expected ${id}; ` +
          `rebuild ${pkgName} before publishing the store.`
      );
    }
    const zipVersion =
      typeof zipManifest.version === 'string' && zipManifest.version.trim()
        ? zipManifest.version
        : '1.0.0';
    if (zipVersion !== version) {
      fail(
        `Published zip ${rel(zipPath)} contains version ${zipVersion}, but downloadURL is for ` +
          `version ${version} (${entry.downloadURL}). Rebuild/republish ${pkgName} so the zip ` +
          `matches the released version before generating the store.`
      );
    }

    const zipBuffer = readFileSync(zipPath);
    const sha256 = createHash('sha256').update(zipBuffer).digest('hex');
    const sizeBytes = statSync(zipPath).size;
    const files = listZipFiles(zipPath, pkgName);

    const minOpenClipVersion =
      detailsFields.minOpenClipVersion ||
      (typeof entry.minOpenClipVersion === 'string' && entry.minOpenClipVersion.trim()
        ? entry.minOpenClipVersion.trim()
        : '1.0.0');

    const statsCount = statsDownloads[id] ?? statsDownloads[lowerId] ?? 0;
    if (typeof statsCount !== 'number' || !Number.isFinite(statsCount)) {
      fail(`Download count for ${id} in published/extension-stats.json must be a number`);
    }
    const downloadCount = Math.max(statsCount, entry.downloadCount);

    const iconPath = path.join(PUBLISHED_DIR, 'icons', `${id}.svg`);
    if (!existsSync(iconPath)) {
      fail(`Missing published icon for ${id}: ${rel(iconPath)}`);
    }

    const detailsRel = `details/${lowerId}.json`;
    const catalogEntry = {
      id,
      name: entry.name,
      description: entry.description,
      author: entry.author,
      version,
      minOpenClipVersion,
      icon: entry.icon,
      iconURL: entry.iconURL,
      downloadCount,
      downloadURL: entry.downloadURL,
      sha256,
      sizeBytes,
      publishedAt: entry.publishedAt,
      addedAt: entry.addedAt,
      keywords: detailsFields.keywords,
      details: detailsRel,
    };
    catalogExtensions.push(catalogEntry);

    const details = {
      schemaVersion: SCHEMA_VERSION,
      id,
      name: detailsFields.name,
      description: detailsFields.description,
      author: detailsFields.author,
      version,
      minOpenClipVersion,
      actionType: detailsFields.actionType,
      sourceURL: detailsFields.sourceURL,
      hasAuthoredReadme: detailsFields.hasAuthoredReadme,
      readmeMarkdown: detailsFields.readmeMarkdown,
      options: detailsFields.options,
      ...(detailsFields.requirements !== undefined ? { requirements: detailsFields.requirements } : {}),
      subActions: detailsFields.subActions,
      files,
    };
    detailsById.set(lowerId, details);
  }

  if (catalogExtensions.length === 0) fail('Refusing to write an empty store catalog.');
  if (detailsById.size !== catalogExtensions.length) {
    fail(
      `Internal error: ${catalogExtensions.length} catalog entries but ${detailsById.size} details files`
    );
  }

  const catalog = {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    featured,
    extensions: catalogExtensions,
  };

  return { catalog, detailsById };
}

function writeStore({ catalog, detailsById }) {
  const tmpDir = path.join(ROOT, '.store-tmp');
  try {
    rmSync(tmpDir, { recursive: true, force: true });
    mkdirSync(path.join(tmpDir, 'details'), { recursive: true });
    writeFileSync(path.join(tmpDir, 'catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`);
    for (const [lowerId, details] of detailsById) {
      writeFileSync(path.join(tmpDir, 'details', `${lowerId}.json`), `${JSON.stringify(details, null, 2)}\n`);
    }
    rmSync(OUT_DIR, { recursive: true, force: true });
    renameSync(tmpDir, OUT_DIR);
  } catch (err) {
    rmSync(tmpDir, { recursive: true, force: true });
    throw err;
  }
}

function main() {
  const result = build();
  writeStore(result);
  console.log(
    `[build-store] ✓ Wrote ${rel(path.join(OUT_DIR, 'catalog.json'))} ` +
      `(${result.catalog.extensions.length} extensions, ${result.catalog.featured.length} featured) ` +
      `and ${result.detailsById.size} files under ${rel(path.join(OUT_DIR, 'details'))}`
  );
}

try {
  main();
} catch (err) {
  console.error(`[build-store] ✗ ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
