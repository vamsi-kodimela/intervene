// Generates the pinned extension key. The public key goes into manifest.json ("key") so the
// extension id is identical on every machine; the private key is only needed to pack a .crx.
import { createHash, generateKeyPairSync } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(here, '..');
const pubPath = resolve(pkgRoot, 'key.json');
const privPath = resolve(pkgRoot, 'key.private.pem');

export function extensionIdFromPublicKey(spkiDerBase64) {
  const der = Buffer.from(spkiDerBase64, 'base64');
  const hash = createHash('sha256').update(der).digest('hex').slice(0, 32);
  return hash.replace(/[0-9a-f]/g, (c) => String.fromCharCode('a'.charCodeAt(0) + parseInt(c, 16)));
}

export function ensureKey({ force = false } = {}) {
  if (existsSync(pubPath) && !force) return JSON.parse(readFileSync(pubPath, 'utf8'));
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const spki = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const extensionId = extensionIdFromPublicKey(spki);
  writeFileSync(pubPath, JSON.stringify({ publicKey: spki, extensionId }, null, 2) + '\n');
  writeFileSync(privPath, privateKey.export({ type: 'pkcs8', format: 'pem' }));
  console.log(`generated key.json (public) and key.private.pem (gitignored)`);
  return { publicKey: spki, extensionId };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const key = ensureKey({ force: process.argv.includes('--force') });
  console.log(`extension id: ${key.extensionId}`);
}
