import { request } from 'node:http';
import { cmd, expect, test } from './fixtures.js';

/**
 * Requires the host to be installed for the current user (`npm run install:host`): Chrome resolves
 * native-messaging hosts from the registry (Windows) or the profile-independent NativeMessagingHosts
 * directories, so the test profile picks up the same registration.
 */
interface Bridge {
  connected: boolean;
  port?: number;
}

async function waitForBridge(panel: import('@playwright/test').Page): Promise<Bridge | undefined> {
  for (let i = 0; i < 40; i++) {
    const got = (await panel.evaluate(() => chrome.storage.session.get('bridgeStatus'))) as { bridgeStatus?: Bridge };
    if (got.bridgeStatus?.connected && got.bridgeStatus.port) return got.bridgeStatus;
    await new Promise((r) => setTimeout(r, 250));
  }
  return undefined;
}

async function rpc(endpoint: string, method: string, params: unknown, extraHeaders: Record<string, string> = {}, id = 1) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...extraHeaders },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
  });
  return { status: res.status, body: res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text() };
}

function rawStatus(port: number, headers: Record<string, string>): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path: '/mcp', method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', ...headers } }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on('error', reject);
    req.end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }));
  });
}

test('MCP host starts with the extension and drives rules end to end', async ({ context, panel, upstream }) => {
  const bridge = await waitForBridge(panel);
  test.skip(!bridge, 'native host not installed: run `npm run install:host`');
  const endpoint = `http://127.0.0.1:${bridge!.port}/mcp`;

  // no credential needed, but browser-originated and foreign-host requests are refused
  expect((await rpc(endpoint, 'tools/list', {}, { origin: 'https://evil.example' })).status).toBe(403);
  expect(await rawStatus(bridge!.port!, { host: 'evil.example' })).toBe(403); // fetch() strips Host, so go raw

  const list = await rpc(endpoint, 'tools/list', {});
  expect(list.status).toBe(200);
  const names = (list.body.result.tools as { name: string }[]).map((t) => t.name);
  expect(names).toEqual(expect.arrayContaining(['intervene_status', 'create_rule', 'list_requests', 'get_request', 'create_network_rule', 'list_tabs']));

  const status = await rpc(endpoint, 'tools/call', { name: 'intervene_status', arguments: {} });
  expect(JSON.parse(status.body.result.content[0].text)).toMatchObject({ bridgeConnected: true, enabled: true });

  await cmd(panel, 'delete_all_rules');
  const created = await rpc(endpoint, 'tools/call', {
    name: 'create_rule',
    arguments: { method: 'GET', urlPattern: '/items', status: 200, body: { items: [{ id: 'mcp' }], total: 1 } },
  });
  expect(created.body.result.isError).toBeFalsy();
  const rule = JSON.parse(created.body.result.content[0].text) as { id: string; body: string };
  expect(rule.body).toBe('{"items":[{"id":"mcp"}],"total":1}');

  const page = await context.newPage();
  await page.goto(`${upstream}/`);
  expect(await page.evaluate(async () => (await fetch('/items')).json())).toEqual({ items: [{ id: 'mcp' }], total: 1 });

  // the agent can verify the hit
  await expect
    .poll(async () => {
      const r = await rpc(endpoint, 'tools/call', { name: 'list_requests', arguments: { mocked: true, search: '/items' } });
      return (JSON.parse(r.body.result.content[0].text) as { ruleId: string }[]).map((e) => e.ruleId);
    })
    .toContain(rule.id);

  const bad = await rpc(endpoint, 'tools/call', { name: 'create_rule', arguments: { urlPattern: '(', isRegex: true } });
  expect(bad.body.result.isError).toBe(true);
  expect(bad.body.result.content[0].text).toMatch(/INVALID_PARAMS/);

  const tabs = await rpc(endpoint, 'tools/call', { name: 'list_tabs', arguments: {} });
  expect(JSON.parse(tabs.body.result.content[0].text)).toEqual(expect.arrayContaining([expect.objectContaining({ url: `${upstream}/` })]));
});
