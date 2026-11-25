import { clearLog, cmd, expect, getLog, listLog, test } from './fixtures.js';

test.describe('interception', () => {
  test.beforeEach(async ({ panel }) => {
    await cmd(panel, 'delete_all_rules');
    await clearLog(panel);
  });

  test('fixed rule mocks fetch and XHR; the log records the hit', async ({ context, panel, upstream }) => {
    const rule = await cmd<{ id: string }>(panel, 'create_rule', { method: 'GET', urlPattern: '/items', status: 203, body: '{"items":[],"total":0,"q":"{{req.query.q}}"}' });
    const page = await context.newPage();
    await page.goto(`${upstream}/`);

    const viaFetch = await page.evaluate(async () => {
      const r = await fetch('/items?q=hello');
      return { status: r.status, ct: r.headers.get('content-type'), json: await r.json() };
    });
    expect(viaFetch).toEqual({ status: 203, ct: 'application/json', json: { items: [], total: 0, q: 'hello' } });

    const viaXhr = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const x = new XMLHttpRequest();
          x.open('GET', '/items?q=xhr');
          x.onload = () => resolve({ status: x.status, ct: x.getResponseHeader('content-type'), json: JSON.parse(x.responseText), state: x.readyState });
          x.send();
        }),
    );
    expect(viaXhr).toEqual({ status: 203, ct: 'application/json', json: { items: [], total: 0, q: 'xhr' }, state: 4 });

    await expect.poll(async () => (await listLog(panel, { mocked: true })).length).toBe(2);
    const entries = await listLog(panel, { mocked: true });
    expect(entries.map((e) => e['source']).sort()).toEqual(['fetch', 'xhr']);
    expect(entries.every((e) => e['ruleId'] === rule.id && e['mode'] === 'mock' && e['status'] === 203)).toBe(true);
    const full = await getLog(panel, entries[0]!['id'] as string);
    expect(JSON.parse(full!['responseBody'] as string)).toMatchObject({ items: [], total: 0 });
  });

  test('passthrough is logged with redacted URL and both payloads; app-level fetch wrapper coexists', async ({ context, panel, upstream }) => {
    const page = await context.newPage();
    await page.goto(`${upstream}/`);
    const res = await page.evaluate(async () => {
      // Simulate an auth SDK wrapping fetch after Intervene installed.
      const inner = window.fetch;
      window.fetch = (i, init) => inner(i, { ...init, headers: { ...(init?.headers as Record<string, string>), 'x-sdk': '1' } });
      const r = await fetch('/echo?id=7&access_token=secret', { method: 'POST', body: JSON.stringify({ hello: 'world' }), headers: { 'content-type': 'application/json' } });
      return { status: r.status, upstream: r.headers.get('x-upstream'), json: await r.json() };
    });
    expect(res.status).toBe(200);
    expect(res.upstream).toBe('yes');
    expect(res.json.headers['x-sdk']).toBe('1');

    await expect.poll(async () => (await listLog(panel, { search: '/echo' })).length).toBe(1);
    const [row] = await listLog(panel, { search: '/echo' });
    expect(row!['url']).toBe(`${upstream}/echo?id=7&access_token=[redacted]`);
    expect(row!['mocked']).toBe(false);
    expect(row!['status']).toBe(200);
    const full = await getLog(panel, row!['id'] as string);
    expect(JSON.parse(full!['requestBody'] as string)).toEqual({ hello: 'world' });
    expect(JSON.parse(full!['responseBody'] as string)).toMatchObject({ method: 'POST', body: '{"hello":"world"}' });
    expect((full!['responseHeaders'] as Record<string, string>)['x-upstream']).toBe('yes');
  });

  test('modify rule patches the real response for fetch and XHR', async ({ context, panel, upstream }) => {
    await cmd(panel, 'create_rule', {
      kind: 'modify',
      urlPattern: '/items',
      patches: [
        { op: 'set', path: 'total', value: 99 },
        { op: 'append', path: 'items', value: { id: '{{random.int:5:5}}', name: 'patched' } },
      ],
      headers: { 'x-modified': 'yes' },
    });
    const page = await context.newPage();
    await page.goto(`${upstream}/`);
    const viaFetch = await page.evaluate(async () => {
      const r = await fetch('/items');
      return { status: r.status, up: r.headers.get('x-upstream'), mod: r.headers.get('x-modified'), json: await r.json() };
    });
    expect(viaFetch).toEqual({ status: 200, up: 'yes', mod: 'yes', json: { items: [{ id: 1, name: 'real' }, { id: 5, name: 'patched' }], total: 99 } });

    const viaXhr = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const x = new XMLHttpRequest();
          x.open('GET', '/items');
          x.responseType = 'json';
          x.addEventListener('load', () => resolve({ status: x.status, mod: x.getResponseHeader('x-modified'), json: x.response }));
          x.send();
        }),
    );
    expect(viaXhr).toMatchObject({ status: 200, mod: 'yes', json: { total: 99 } });
    await expect.poll(async () => (await listLog(panel, { mocked: true })).length).toBe(2);
    expect((await listLog(panel, { mocked: true })).every((e) => e['mode'] === 'modify')).toBe(true);
  });

  test('sequence steps then falls through; scenario toggle pauses rules', async ({ context, panel, upstream }) => {
    const scn = await cmd<{ id: string }>(panel, 'upsert_scenario', { name: 'poll' });
    await cmd(panel, 'create_rule', {
      kind: 'sequence',
      urlPattern: '/items',
      scenarioId: scn.id,
      sequence: { loopLast: false, steps: [{ status: 200, body: '{"n":{{seq.count}}}' }, { status: 202, body: '{"n":2}' }] },
    });
    const page = await context.newPage();
    await page.goto(`${upstream}/`);
    const seq = await page.evaluate(async () => {
      const out: unknown[] = [];
      for (let i = 0; i < 3; i++) {
        const r = await fetch('/items');
        out.push({ status: r.status, json: await r.json() });
      }
      return out;
    });
    expect(seq).toEqual([
      { status: 200, json: { n: 1 } },
      { status: 202, json: { n: 2 } },
      { status: 200, json: { items: [{ id: 1, name: 'real' }], total: 1 } },
    ]);

    await cmd(panel, 'upsert_scenario', { id: scn.id, enabled: false });
    await page.reload();
    const afterOff = await page.evaluate(async () => (await fetch('/items')).json());
    expect(afterOff).toEqual({ items: [{ id: 1, name: 'real' }], total: 1 });
  });

  test('REST collection keeps state across reloads and is readable by commands', async ({ context, panel, upstream }) => {
    const rule = await cmd<{ id: string }>(panel, 'create_rule', {
      kind: 'collection',
      collection: { mode: 'rest', basePath: '/api/todos', seedItems: '[{"id":"t1","title":"seed"}]', idPrefix: 'todo_' },
    });
    const page = await context.newPage();
    await page.goto(`${upstream}/`);
    const created = await page.evaluate(async () => {
      const r = await fetch('/api/todos', { method: 'POST', body: JSON.stringify({ title: 'new' }), headers: { 'content-type': 'application/json' } });
      return { status: r.status, json: await r.json() };
    });
    expect(created.status).toBe(201);
    expect(created.json.id).toMatch(/^todo_/);
    const listNow = await page.evaluate(async () => (await fetch('/api/todos')).json());
    expect(listNow).toHaveLength(2);

    await expect.poll(async () => ((await cmd<{ items: unknown[]; live: boolean }>(panel, 'get_collection_data', { ruleId: rule.id })).items as unknown[]).length).toBe(2);
    await page.reload();
    const afterReload = await page.evaluate(async () => (await fetch('/api/todos')).json());
    expect(afterReload).toHaveLength(2);

    await page.evaluate(async (id) => fetch(`/api/todos/${id}`, { method: 'DELETE' }), 't1');
    await expect.poll(async () => (await cmd<{ items: unknown[] }>(panel, 'get_collection_data', { ruleId: rule.id })).items.length).toBe(1);
    await cmd(panel, 'reset_collection_data', { ruleId: rule.id });
    await page.reload();
    expect(await page.evaluate(async () => (await fetch('/api/todos')).json())).toEqual([{ id: 't1', title: 'seed' }]);
  });

  test('network rules: request header set and block reach real traffic', async ({ context, panel, upstream }) => {
    await cmd(panel, 'create_network_rule', { urlPattern: '/echo', action: { type: 'headers', requestHeaders: [{ name: 'X-Intervene', op: 'set', value: 'on' }], responseHeaders: [{ name: 'x-upstream', op: 'remove' }] } });
    const page = await context.newPage();
    await page.goto(`${upstream}/`);
    await expect
      .poll(async () =>
        page.evaluate(async () => {
          const r = await fetch('/echo');
          return { up: r.headers.get('x-upstream'), hdr: (await r.json()).headers['x-intervene'] };
        }),
      )
      .toEqual({ up: null, hdr: 'on' });
    const rules = await cmd<Array<{ id: string; error?: string }>>(panel, 'list_network_rules');
    expect(rules[0]!.error).toBeUndefined();

    await cmd(panel, 'create_network_rule', { urlPattern: '/items', action: { type: 'block' } });
    await expect.poll(async () => page.evaluate(async () => fetch('/items').then(() => 'ok', () => 'blocked'))).toBe('blocked');
  });

  test('master switch off passes everything through', async ({ context, panel, upstream }) => {
    await cmd(panel, 'create_rule', { urlPattern: '/items', status: 500, body: 'down' });
    await cmd(panel, 'set_enabled', { enabled: false });
    const page = await context.newPage();
    await page.goto(`${upstream}/`);
    expect(await page.evaluate(async () => (await fetch('/items')).status)).toBe(200);
    await cmd(panel, 'set_enabled', { enabled: true });
    await expect.poll(async () => page.evaluate(async () => (await fetch('/items')).status)).toBe(500);
  });
});

test.describe('side panel', () => {
  test('shows traffic and creates a mock from a logged request', async ({ context, panel, upstream }) => {
    await cmd(panel, 'delete_all_rules');
    await clearLog(panel);
    const page = await context.newPage();
    await page.goto(`${upstream}/`);
    await page.evaluate(() => fetch('/items').then((r) => r.text()));

    await panel.bringToFront();
    await panel.getByText('This tab').click(); // panel's own "active tab" is not the test page; show all tabs
    const row = panel.locator('.row', { hasText: '/items' }).first();
    await expect(row).toBeVisible();
    await row.click();
    await expect(panel.locator('.detail pre.body')).toContainText('"name": "real"');
    await panel.getByRole('button', { name: 'Mock', exact: true }).click();
    await expect(panel.locator('.editor')).toBeVisible();
    await expect(panel.locator('.editor input.mono').first()).toHaveValue('/items');
    await panel.getByRole('button', { name: 'Create' }).click();
    await expect(panel.locator('.editor')).toHaveCount(0);
    const rules = await cmd<Array<{ urlPattern: string; status: number }>>(panel, 'list_rules');
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({ urlPattern: '/items', status: 200 });
    expect(await page.evaluate(async () => (await fetch('/items')).json())).toEqual({ items: [{ id: 1, name: 'real' }], total: 1 });
  });
});
