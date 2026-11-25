import { handleHostMessage } from './host-protocol.js';
import { writeBridgeStatus } from './storage.js';

/**
 * Native-messaging connection to the MCP host. The host is spawned by Chrome when we connect;
 * it serves MCP over loopback HTTP and forwards each tool call here as a command. Until the
 * host is installed, connecting fails fast and the status stays "not running".
 */
export const HOST_NAME = 'com.intervene.host';

let port: chrome.runtime.Port | undefined;

export function ensureHostConnection(): void {
  if (port) return;
  try {
    port = chrome.runtime.connectNative(HOST_NAME);
  } catch (err) {
    port = undefined;
    void writeBridgeStatus({ connected: false, at: Date.now() });
    if (__DEV__) console.info('[intervene] host not available', err);
    return;
  }
  const p = port;
  p.onMessage.addListener((msg: unknown) => {
    void handleHostMessage(msg, (reply) => p.postMessage(reply));
  });
  p.onDisconnect.addListener(() => {
    void chrome.runtime.lastError; // swallow "host not found"
    if (port === p) port = undefined;
    void writeBridgeStatus({ connected: false, at: Date.now() });
  });
}

export function hostConnected(): boolean {
  return port !== undefined;
}
