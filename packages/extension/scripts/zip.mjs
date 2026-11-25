// Packs dist/ into release/the-intervene-<version>.zip with manifest.json at the zip root, which is
// what the Chrome Web Store expects. No dependencies: a minimal zip writer over zlib deflate.
// Refuses dev builds and version drift between the manifest and package.json.
//
// The store rejects a "key" field in the manifest, so it is stripped from the packed copy. To keep
// the development id (bhjf…) on the FIRST upload of a new item, pass --pem: the private key is added
// to the zip root as key.pem, which is how the store learns the id. Never pass --pem for updates.
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const dist = resolve(root, 'dist');
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const manifest = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8'));

if (manifest.version !== pkg.version) throw new Error(`manifest version ${manifest.version} != package version ${pkg.version}; run the build first`);
if (/\(dev\)/.test(manifest.name)) throw new Error('dist is a dev build; run `npm run build` without --dev');

const outDir = resolve(root, '..', '..', 'release');
mkdirSync(outDir, { recursive: true });
const withPem = process.argv.includes("--pem");
const out = join(outDir, `the-intervene-${pkg.version}${withPem ? "-first-upload" : ""}.zip`);
const pemPath = resolve(root, "key.private.pem");
if (withPem && !statSync(pemPath, { throwIfNoEntry: false })) throw new Error(`--pem needs ${pemPath}`);

function walk(dir) {
  const files = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function dosDateTime(d) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

const locals = [];
const centrals = [];
let offset = 0;
const inputs = walk(dist).map((file) => {
  const rel = relative(dist, file).split('\\').join('/');
  let data = readFileSync(file);
  if (rel === 'manifest.json') {
    const { key: _dropped, ...rest } = JSON.parse(data.toString('utf8'));
    data = Buffer.from(JSON.stringify(rest, null, 2) + '\n');
  }
  return { rel, data, mtime: statSync(file).mtime };
});
if (withPem) inputs.push({ rel: 'key.pem', data: readFileSync(pemPath), mtime: new Date() });

for (const { rel, data, mtime } of inputs) {
  const name = Buffer.from(rel, 'utf8');
  const packed = deflateRawSync(data, { level: 9 });
  const crc = crc32(data);
  const { time, date } = dosDateTime(mtime);

  const local = Buffer.alloc(30 + name.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6); // utf-8 names
  local.writeUInt16LE(8, 8); // deflate
  local.writeUInt16LE(time, 10);
  local.writeUInt16LE(date, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(packed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(name.length, 26);
  local.writeUInt16LE(0, 28);
  name.copy(local, 30);

  const central = Buffer.alloc(46 + name.length);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(8, 10);
  central.writeUInt16LE(time, 12);
  central.writeUInt16LE(date, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(packed.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt16LE(0, 30);
  central.writeUInt16LE(0, 32);
  central.writeUInt16LE(0, 34);
  central.writeUInt16LE(0, 36);
  central.writeUInt32LE(0, 38);
  central.writeUInt32LE(offset, 42);
  name.copy(central, 46);

  locals.push(local, packed);
  centrals.push(central);
  offset += local.length + packed.length;
}

const cd = Buffer.concat(centrals);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(0, 4);
end.writeUInt16LE(0, 6);
end.writeUInt16LE(centrals.length, 8);
end.writeUInt16LE(centrals.length, 10);
end.writeUInt32LE(cd.length, 12);
end.writeUInt32LE(offset, 16);
end.writeUInt16LE(0, 20);

const zip = Buffer.concat([...locals, cd, end]);
writeFileSync(out, zip);
console.log(`${out} (${(zip.length / 1024).toFixed(1)} KB, ${centrals.length} files, ${manifest.name} ${manifest.version}${withPem ? ", key.pem included: first upload only" : ""})`);
