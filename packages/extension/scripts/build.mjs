// Builds the extension into dist/: four bundles, static files, generated manifest.
// Usage: node scripts/build.mjs [--watch] [--dev]
import * as esbuild from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureKey } from './gen-key.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const dist = resolve(root, 'dist');
const watch = process.argv.includes('--watch');
const dev = watch || process.argv.includes('--dev');

const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const INJECTED_BUDGET = 120 * 1024;

if (!existsSync(resolve(root, 'public', 'icons', 'icon-16.png'))) {
  await import('./gen-icons.mjs');
}
const key = ensureKey();

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const common = {
  bundle: true,
  target: ['chrome116'],
  sourcemap: dev ? 'inline' : false,
  minify: !dev,
  legalComments: 'none',
  logLevel: 'info',
  define: { __DEV__: String(dev), __VERSION__: JSON.stringify(pkg.version) },
  alias: { '@intervene/core': resolve(root, '..', 'core', 'src', 'index.ts') },
};

const builds = [
  { entryPoints: [resolve(root, 'src/injected/main.ts')], outfile: resolve(dist, 'injected.js'), format: 'iife' },
  { entryPoints: [resolve(root, 'src/content/main.ts')], outfile: resolve(dist, 'content.js'), format: 'iife' },
  { entryPoints: [resolve(root, 'src/background/main.ts')], outfile: resolve(dist, 'background.js'), format: 'esm' },
  {
    entryPoints: [resolve(root, 'src/sidepanel/main.tsx')],
    outfile: resolve(dist, 'sidepanel.js'),
    format: 'esm',
    jsx: 'automatic',
    jsxImportSource: 'preact',
  },
];

function writeStatic() {
  cpSync(resolve(root, 'public'), dist, { recursive: true });
  const manifest = {
    manifest_version: 3,
    name: dev ? 'The Intervene (dev)' : 'The Intervene',
    description: 'Intercept, mock and modify any request. AI-first: agents drive it over MCP.',
    version: pkg.version,
    minimum_chrome_version: '116',
    key: key.publicKey,
    icons: { 16: 'icons/icon-16.png', 32: 'icons/icon-32.png', 48: 'icons/icon-48.png', 128: 'icons/icon-128.png' },
    permissions: ['storage', 'unlimitedStorage', 'alarms', 'nativeMessaging', 'declarativeNetRequestWithHostAccess', 'sidePanel', 'tabs'],
    host_permissions: ['http://*/*', 'https://*/*'],
    content_scripts: [
      { matches: ['http://*/*', 'https://*/*'], js: ['injected.js'], run_at: 'document_start', world: 'MAIN', all_frames: true },
      { matches: ['http://*/*', 'https://*/*'], js: ['content.js'], run_at: 'document_start', world: 'ISOLATED', all_frames: true },
    ],
    background: { service_worker: 'background.js', type: 'module' },
    action: { default_title: 'The Intervene', default_icon: { 16: 'icons/icon-16.png', 32: 'icons/icon-32.png', 48: 'icons/icon-48.png', 128: 'icons/icon-128.png' } },
    side_panel: { default_path: 'sidepanel.html' },
  };
  writeFileSync(resolve(dist, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
}

function checkBudget() {
  const size = statSync(resolve(dist, 'injected.js')).size;
  if (size > INJECTED_BUDGET) {
    console.error(`injected.js is ${size} bytes; budget is ${INJECTED_BUDGET}`);
    if (!dev) process.exit(1);
  } else {
    console.log(`injected.js ${(size / 1024).toFixed(1)} KB (budget ${INJECTED_BUDGET / 1024} KB)`);
  }
}

writeStatic();
if (watch) {
  const contexts = await Promise.all(builds.map((b) => esbuild.context({ ...common, ...b })));
  await Promise.all(contexts.map((c) => c.watch()));
  console.log(`watching… load ${dist} as an unpacked extension (id ${key.extensionId})`);
} else {
  await Promise.all(builds.map((b) => esbuild.build({ ...common, ...b })));
  checkBudget();
  console.log(`built ${dist} (extension id ${key.extensionId})`);
}
