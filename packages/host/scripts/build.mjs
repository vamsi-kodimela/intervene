// Bundles the native-messaging MCP host and the CLI into dist/ as self-contained Node scripts.
import * as esbuild from 'esbuild';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const key = JSON.parse(readFileSync(resolve(root, '..', 'extension', 'key.json'), 'utf8'));

const common = {
  bundle: true,
  platform: 'node',
  target: ['node22'],
  format: 'esm',
  logLevel: 'info',
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  define: { __VERSION__: JSON.stringify(pkg.version), __EXTENSION_ID__: JSON.stringify(key.extensionId) },
};

await Promise.all([
  esbuild.build({ ...common, entryPoints: [resolve(root, 'src/host.ts')], outfile: resolve(root, 'dist/host.js') }),
  esbuild.build({ ...common, entryPoints: [resolve(root, 'src/cli.ts')], outfile: resolve(root, 'dist/cli.js'), banner: { js: '#!/usr/bin/env node\n' + common.banner.js } }),
]);
console.log(`host built for extension id ${key.extensionId}`);
