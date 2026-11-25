import { runCommand } from './commands.js';
import { writeBridgeStatus } from './storage.js';

/** Frames exchanged with the native host. Kept tiny; the host owns MCP schemas. */
export type HostToExt =
  | { t: 'ready'; port?: number; token?: string }
  | { t: 'ping' }
  | { t: 'cmd'; id: string; name: string; params?: unknown };

export type ExtToHost = { t: 'pong' } | { t: 'res'; id: string; ok: true; result: unknown } | { t: 'res'; id: string; ok: false; error: { code: string; message: string } };

export async function handleHostMessage(raw: unknown, send: (m: ExtToHost) => void): Promise<void> {
  const msg = raw as HostToExt;
  if (!msg || typeof msg !== 'object') return;
  switch (msg.t) {
    case 'ready': {
      const status: { connected: boolean; at: number; port?: number; token?: string } = { connected: true, at: Date.now() };
      if (msg.port !== undefined) status.port = msg.port;
      if (msg.token !== undefined) status.token = msg.token;
      await writeBridgeStatus(status);
      return;
    }
    case 'ping':
      send({ t: 'pong' });
      return;
    case 'cmd': {
      const res = await runCommand(msg.name, msg.params);
      if (res.ok) send({ t: 'res', id: msg.id, ok: true, result: res.result });
      else send({ t: 'res', id: msg.id, ok: false, error: res.error });
      return;
    }
    default:
      return;
  }
}
