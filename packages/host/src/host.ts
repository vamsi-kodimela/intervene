// Native-messaging MCP host. Chrome spawns this when the Intervene extension calls connectNative;
// it lives while the native port is open. stdin/stdout carry Chrome frames; diagnostics go to
// stderr and ~/.intervene/host.log.
import { readFileSync } from 'node:fs';
import { ExtensionBridge } from './bridge.js';
import { log } from './log.js';
import { tokenPath, VERSION } from './paths.js';
import { startHttp } from './server.js';

function readToken(): string {
  try {
    const t = readFileSync(tokenPath(), 'utf8').trim();
    if (t.length >= 32) return t;
    log(`token file ${tokenPath()} is too short; refusing to serve MCP`);
  } catch {
    log(`token file ${tokenPath()} missing; run "intervene install"`);
  }
  return '';
}

async function main(): Promise<void> {
  log(`host ${VERSION} starting (pid ${process.pid}, node ${process.version})`);
  let connected = true;
  const bridge = new ExtensionBridge(process.stdin, process.stdout, () => {
    connected = false;
    log('extension gone; exiting');
    process.exit(0);
  });
  const token = readToken();
  const portEnv = Number(process.env['INTERVENE_PORT']);
  const http = token ? await startHttp({ token, runner: bridge, port: Number.isFinite(portEnv) && portEnv > 0 ? portEnv : undefined, extensionConnected: () => connected }) : undefined;
  const ready: { t: 'ready'; port?: number; token?: string } = { t: 'ready' };
  if (http) {
    ready.port = http.port;
    ready.token = token;
  }
  bridge.send(ready);
  bridge.startPings();
}

process.on('uncaughtException', (err) => log(`uncaught: ${err.stack ?? err.message}`));
process.on('unhandledRejection', (err) => log(`unhandled: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`));

void main();
