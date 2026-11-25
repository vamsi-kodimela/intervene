import { chromium, test as base, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const DIST = resolve(here, '..', '..', 'extension', 'dist');

/**
 * Tiny upstream: `/` serves a page, `/echo` returns the request as JSON with an `x-upstream`
 * header, `/items` returns a fixed list, everything else 404s.
 */
export function startUpstream(): Promise<{ server: Server; url: string }> {
  return new Promise((resolvePromise) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        res.setHeader('x-upstream', 'yes');
        if (url.pathname === '/') {
          res.setHeader('content-type', 'text/html');
          res.end('<!doctype html><title>intervene e2e</title><h1>e2e</h1>');
        } else if (url.pathname === '/echo') {
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ method: req.method, path: url.pathname + url.search, headers: req.headers, body }));
        } else if (url.pathname === '/items') {
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ items: [{ id: 1, name: 'real' }], total: 1 }));
        } else {
          res.statusCode = 404;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ error: 'not found' }));
        }
      });
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolvePromise({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

export interface ExtFixtures {
  context: BrowserContext;
  worker: Worker;
  extensionId: string;
  /** An extension page (the side panel document) used to talk to the service worker like the UI does. */
  panel: Page;
  upstream: string;
}

export const test = base.extend<ExtFixtures>({
  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    const userDataDir = mkdtempSync(join(tmpdir(), 'intervene-e2e-'));
    const context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      headless: true,
      args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`],
    });
    await use(context);
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
  },
  worker: async ({ context }, use) => {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker');
    await use(worker);
  },
  extensionId: async ({ worker }, use) => {
    await use(worker.url().split('/')[2] ?? '');
  },
  panel: async ({ context, extensionId }, use) => {
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/sidepanel.html`);
    await use(page);
    await page.close();
  },
  // eslint-disable-next-line no-empty-pattern
  upstream: async ({}, use) => {
    const { server, url } = await startUpstream();
    await use(url);
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
  },
});

export const expect = test.expect;

type CmdResponse = { ok: true; result: unknown } | { ok: false; error: { code: string; message: string } };

/** Run a command through the service worker exactly as the side panel and MCP host do. */
export async function cmd<T = unknown>(panel: Page, name: string, params: unknown = {}): Promise<T> {
  const res = (await panel.evaluate(({ name, params }) => chrome.runtime.sendMessage({ t: 'cmd', name, params }), { name, params })) as CmdResponse;
  if (!res.ok) throw new Error(`${res.error.code}: ${res.error.message}`);
  return res.result as T;
}

export async function listLog(panel: Page, filter: Record<string, unknown> = {}): Promise<Array<Record<string, unknown>>> {
  return (await panel.evaluate((filter) => chrome.runtime.sendMessage({ t: 'log:list', filter, limit: 200 }), filter)) as Array<Record<string, unknown>>;
}

export async function getLog(panel: Page, id: string): Promise<Record<string, unknown> | undefined> {
  return (await panel.evaluate((id) => chrome.runtime.sendMessage({ t: 'log:get', id }), id)) as Record<string, unknown> | undefined;
}

export async function clearLog(panel: Page): Promise<void> {
  await panel.evaluate(() => chrome.runtime.sendMessage({ t: 'log:clear' }));
}
