// Renders side-panel screenshots for docs and eyeballing. Usage: npx tsx scripts/screenshots.ts <outDir>
import { chromium } from '@playwright/test';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DIST, startUpstream } from '../tests/fixtures.js';

const out = resolve(process.argv[2] ?? 'screenshots');
mkdirSync(out, { recursive: true });
const userDataDir = mkdtempSync(join(tmpdir(), 'intervene-shots-'));
const context = await chromium.launchPersistentContext(userDataDir, {
  channel: 'chromium',
  headless: true,
  colorScheme: 'dark',
  args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`],
});
const { server, url } = await startUpstream();
let [worker] = context.serviceWorkers();
if (!worker) worker = await context.waitForEvent('serviceworker');
const extensionId = worker.url().split('/')[2];

const panel = await context.newPage();
await panel.setViewportSize({ width: 400, height: 720 });
await panel.goto(`chrome-extension://${extensionId}/sidepanel.html`);
const cmd = (name: string, params: unknown = {}) => panel.evaluate(({ name, params }) => chrome.runtime.sendMessage({ t: 'cmd', name, params }), { name, params });

await cmd('delete_all_rules');
const scn = (await cmd('upsert_scenario', { name: 'Empty state' })) as { result: { id: string } };
await cmd('create_rule', { name: 'Empty items', method: 'GET', urlPattern: '/items', scenarioId: scn.result.id, body: '{"items":[],"total":0}' });
await cmd('create_rule', { kind: 'modify', urlPattern: '/echo', patches: [{ op: 'set', path: 'flag', value: true }] });
await cmd('create_rule', { kind: 'sequence', name: 'Payment polling', urlPattern: '/payments/', sequence: { loopLast: true, steps: [{ status: 200, body: '{"status":"pending"}' }, { status: 200, body: '{"status":"captured"}' }] } });

const page = await context.newPage();
await page.goto(`${url}/`);
await page.evaluate(async () => {
  await fetch('/items');
  await fetch('/echo?user=42', { method: 'POST', body: JSON.stringify({ amount: 500, currency: 'INR' }), headers: { 'content-type': 'application/json' } });
  await fetch('/payments/pay_123');
  await fetch('/missing');
});
await panel.bringToFront();
await panel.getByText('This tab').click();
await panel.waitForSelector('.row');
await panel.locator('.row', { hasText: '/echo' }).first().click();
await panel.waitForSelector('.detail pre.body');
await panel.screenshot({ path: join(out, 'traffic.png') });

await panel.getByRole('button', { name: /^Rules/ }).click();
await panel.waitForSelector('.row');
await panel.screenshot({ path: join(out, 'rules.png') });
await panel.locator('.row', { hasText: 'Empty items' }).click();
await panel.waitForSelector('.editor');
await panel.screenshot({ path: join(out, 'rule-editor.png') });

await panel.getByRole('button', { name: /^Settings/ }).click();
await panel.screenshot({ path: join(out, 'settings.png') });

await context.close();
server.closeAllConnections();
server.close();
rmSync(userDataDir, { recursive: true, force: true });
console.log(`screenshots in ${out}`);
