// Native-messaging MCP host. Chrome spawns this when The Intervene extension calls connectNative;
// it lives while the native port is open. stdin/stdout carry Chrome frames; diagnostics go to
// stderr and ~/.intervene/host.log.
import { ExtensionBridge } from './bridge.js';
import { log } from './log.js';
import { VERSION } from './paths.js';
import { startHttp } from './server.js';

async function main(): Promise<void> {
  log(`host ${VERSION} starting (pid ${process.pid}, node ${process.version})`);
  let connected = true;
  const bridge = new ExtensionBridge(process.stdin, process.stdout, () => {
    connected = false;
    log('extension gone; exiting');
    process.exit(0);
  });
  const portEnv = Number(process.env['INTERVENE_PORT']);
  const http = await startHttp({ runner: bridge, port: Number.isFinite(portEnv) && portEnv > 0 ? portEnv : undefined, extensionConnected: () => connected });
  const ready: { t: 'ready'; port?: number } = { t: 'ready' };
  if (http) ready.port = http.port;
  bridge.send(ready);
  bridge.startPings();
}

process.on('uncaughtException', (err) => log(`uncaught: ${err.stack ?? err.message}`));
process.on('unhandledRejection', (err) => log(`unhandled: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`));

void main();
