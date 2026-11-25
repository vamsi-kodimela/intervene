import { randomBytes } from 'node:crypto';
import type { Readable, Writable } from 'node:stream';
import { readFrames, writeFrame } from './framing.js';
import { log } from './log.js';

export class HostError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = 'HostError';
  }
}

type ExtToHost = { t: 'pong' } | { t: 'res'; id: string; ok: true; result: unknown } | { t: 'res'; id: string; ok: false; error: { code: string; message: string } };

const CMD_TIMEOUT_MS = 10_000;
const PING_MS = 20_000;

/**
 * The extension side of the native-messaging channel. Each MCP tool call becomes one `cmd`
 * frame; the extension answers with `res`. Pings every 20 s keep the service worker alive.
 */
export class ExtensionBridge {
  private pending = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: NodeJS.Timeout }>();
  private pingTimer: NodeJS.Timeout | undefined;

  constructor(
    private input: Readable,
    private output: Writable,
    private onClose: () => void,
  ) {
    readFrames(input, (m) => this.onMessage(m as ExtToHost));
    input.on('end', () => this.close('stdin ended'));
    input.on('error', (e) => this.close(`stdin error: ${e.message}`));
    output.on('error', (e) => this.close(`stdout error: ${e.message}`));
  }

  send(msg: unknown): void {
    try {
      writeFrame(this.output, msg);
    } catch (err) {
      log(`send failed: ${err instanceof Error ? err.message : String(err)}`);
      throw err;
    }
  }

  startPings(): void {
    this.pingTimer = setInterval(() => {
      try {
        this.send({ t: 'ping' });
      } catch {
        this.close('ping failed');
      }
    }, PING_MS);
  }

  call(name: string, params: unknown): Promise<unknown> {
    const id = randomBytes(6).toString('base64url');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new HostError('CMD_TIMEOUT', `the extension did not answer within ${CMD_TIMEOUT_MS / 1000}s — is Chrome running with The Intervene enabled?`));
      }, CMD_TIMEOUT_MS);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.send({ t: 'cmd', id, name, params });
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  private onMessage(msg: ExtToHost): void {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'pong') return;
    if (msg.t === 'res') {
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.ok) p.resolve(msg.result);
      else p.reject(new HostError(msg.error?.code ?? 'INTERNAL', msg.error?.message ?? 'unknown error'));
    }
  }

  private close(reason: string): void {
    log(`closing: ${reason}`);
    if (this.pingTimer) clearInterval(this.pingTimer);
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(new HostError('INTERNAL', 'extension disconnected'));
    }
    this.pending.clear();
    this.onClose();
  }
}
