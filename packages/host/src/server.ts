import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { log } from './log.js';
import { DEFAULT_PORT, PORT_RANGE, VERSION } from './paths.js';
import { registerTools, type CommandRunner } from './tools.js';

const MAX_BODY = 8 * 1024 * 1024;
const MAX_INFLIGHT = 16;

export interface HttpOptions {
  runner: CommandRunner;
  /** Fixed port; otherwise scan DEFAULT_PORT..+PORT_RANGE. */
  port?: number;
  extensionConnected: () => boolean;
}

/** Loopback only, and only when addressed as such (DNS-rebinding protection). */
function allowedHost(host: string | undefined, port: number): boolean {
  if (!host) return false;
  const h = host.toLowerCase();
  return h === `127.0.0.1:${port}` || h === `localhost:${port}` || h === `[::1]:${port}` || h === '127.0.0.1' || h === 'localhost';
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

export async function startHttp(opts: HttpOptions): Promise<{ server: Server; port: number } | undefined> {
  const candidates = opts.port !== undefined ? [opts.port] : Array.from({ length: PORT_RANGE }, (_, i) => DEFAULT_PORT + i);
  let inflight = 0;
  const info: { port: number | undefined } = { port: undefined };

  const handler = async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname === '/health') {
      json(res, 200, { ok: true, name: 'intervene', version: VERSION, port: info.port, extensionConnected: opts.extensionConnected() });
      return;
    }
    if (url.pathname !== '/mcp') {
      json(res, 404, { error: 'not found — MCP lives at /mcp' });
      return;
    }
    if (!allowedHost(req.headers.host, info.port ?? 0)) {
      json(res, 403, { error: 'forbidden host' });
      return;
    }
    // MCP clients are local processes and send no Origin; a web page always does.
    if (req.headers.origin !== undefined) {
      json(res, 403, { error: 'browser-originated requests are not accepted' });
      return;
    }
    if (inflight >= MAX_INFLIGHT) {
      json(res, 429, { error: 'too many concurrent requests' });
      return;
    }
    inflight++;
    try {
      let body: unknown;
      if (req.method === 'POST') {
        const raw = await readBody(req);
        try {
          body = raw === '' ? undefined : JSON.parse(raw);
        } catch {
          json(res, 400, { error: 'invalid JSON' });
          return;
        }
      }
      // Stateless: a fresh server and transport per request; no session ids, any number of clients.
      const server = new McpServer({ name: 'intervene', version: VERSION });
      registerTools(server, opts.runner, info);
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on('close', () => {
        void transport.close();
        void server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch (err) {
      log(`request failed: ${err instanceof Error ? err.message : String(err)}`);
      if (!res.headersSent) json(res, 500, { error: 'internal error' });
    } finally {
      inflight--;
    }
  };

  for (const port of candidates) {
    const server = createServer((req, res) => void handler(req, res));
    const ok = await new Promise<boolean>((resolve) => {
      server.once('error', (err: NodeJS.ErrnoException) => {
        if (err.code !== 'EADDRINUSE') log(`listen error on ${port}: ${err.message}`);
        resolve(false);
      });
      server.listen(port, '127.0.0.1', () => resolve(true));
    });
    if (ok) {
      info.port = port;
      log(`MCP listening on http://127.0.0.1:${port}/mcp`);
      return { server, port };
    }
  }
  log(`no free port in ${candidates[0]}..${candidates[candidates.length - 1]}; staying idle on the native channel`);
  return undefined;
}
