import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { HostError } from './bridge.js';
import { VERSION } from './paths.js';

export interface CommandRunner {
  call(name: string, params: unknown): Promise<unknown>;
}

const method = z.enum(['ANY', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);
const jsonBody = z.union([z.string(), z.record(z.unknown()), z.array(z.unknown())]).describe('Response body: a string, or JSON that will be serialised');
const headerOp = z.object({ name: z.string(), op: z.enum(['set', 'append', 'remove']), value: z.string().optional() });
const patch = z.object({
  op: z.enum(['set', 'remove', 'merge', 'append']).describe('set replaces/creates; remove deletes; merge shallow-merges an object; append pushes onto an array'),
  path: z.string().describe('Dot path into the JSON body, e.g. "items.0.status" or "" for the root'),
  value: z.unknown().optional(),
});

const ruleFields = {
  id: z.string().optional().describe('Supply to pin an id; otherwise generated'),
  name: z.string().optional(),
  description: z.string().optional().describe('Why this rule exists; shown to humans'),
  enabled: z.boolean().optional().describe('Default true'),
  scenarioId: z.string().optional().describe('Group this rule into a scenario so it toggles with the others'),
  method: method.optional().describe('Default ANY'),
  urlPattern: z.string().optional().describe('Substring of the full URL (case-sensitive), or a JS regex when isRegex. Required except for collections.'),
  isRegex: z.boolean().optional(),
  bodyIncludes: z.string().optional().describe('Only match when the request body contains this'),
  graphqlOperation: z.string().optional().describe('Only match this GraphQL operationName'),
  delayMs: z.number().min(0).optional().describe('Delay before responding'),
  kind: z.enum(['fixed', 'modify', 'sequence', 'collection', 'websocket']).optional().describe('Default fixed'),
  // fixed
  status: z.number().int().min(100).max(599).optional().describe('fixed: response status (default 200); modify: override status'),
  headers: z.record(z.string().nullable()).optional().describe('fixed: extra response headers; modify: set (string) or remove (null)'),
  body: jsonBody.optional().describe('fixed: the response body; modify: replace the whole body. Templates like {{req.query.id}} {{match.1}} {{random.uuid}} {{now.iso}} are resolved per request'),
  // modify
  patches: z.array(patch).optional().describe('modify: JSON patches applied to the real response body in order'),
  // sequence
  sequence: z
    .object({
      steps: z.array(z.object({ status: z.number().int(), body: jsonBody.optional(), delayMs: z.number().optional(), headers: z.record(z.string()).optional() })).min(1),
      loopLast: z.boolean().optional().describe('Repeat the last step forever (default true); otherwise fall through to the network after the last step'),
    })
    .optional(),
  // collection
  collection: z
    .object({
      mode: z.enum(['rest', 'graphql']),
      basePath: z.string().optional().describe('rest: GET/POST here, GET/PUT/PATCH/DELETE at basePath/:id'),
      envelope: z.enum(['array', 'data', 'items']).optional().describe('rest: array = bare array/item; data = {success,data}; items = {items,count}'),
      endpoint: z.string().optional().describe('graphql: URL substring (default /graphql)'),
      ops: z.record(z.object({ name: z.string(), field: z.string().optional() })).optional().describe('graphql: { list|get|create|update|delete: { name: operationName, field: data field } }'),
      idField: z.string().optional(),
      idPrefix: z.string().optional(),
      seedItems: z.union([z.string(), z.array(z.record(z.unknown()))]).optional().describe('Starting rows (JSON array or its text)'),
    })
    .optional(),
  // websocket
  websocket: z
    .object({
      onConnect: z.array(z.string()).optional(),
      replies: z.array(z.object({ match: z.string(), isRegex: z.boolean().optional(), send: z.array(z.string()), delayMs: z.number().optional() })).optional(),
      rejectWithCode: z.number().int().optional(),
    })
    .optional(),
};

const networkRuleFields = {
  id: z.string().optional(),
  name: z.string().optional(),
  enabled: z.boolean().optional(),
  scenarioId: z.string().optional(),
  method: method.optional(),
  urlPattern: z.string().describe('Substring, or RE2-compatible regex (no lookaheads) when isRegex'),
  isRegex: z.boolean().optional(),
  action: z.union([
    z.object({ type: z.literal('headers'), requestHeaders: z.array(headerOp).optional(), responseHeaders: z.array(headerOp).optional() }),
    z.object({ type: z.literal('redirect'), url: z.string().optional(), regexSubstitution: z.string().optional().describe('With a regex pattern: \\1 refers to group 1') }),
    z.object({ type: z.literal('block') }),
  ]),
};

const logFilter = {
  limit: z.number().int().min(1).max(500).optional().describe('Default 50'),
  before: z.number().optional().describe('Timestamp cursor for paging: entries older than this'),
  search: z.string().optional().describe('Case-insensitive substring of the URL'),
  mocked: z.boolean().optional().describe('true = answered/altered by a rule; false = real network'),
  method: z.string().optional(),
  tabId: z.number().int().optional(),
  status: z.union([z.number().int(), z.enum(['error', '2xx', '3xx', '4xx', '5xx'])]).optional(),
  since: z.number().optional().describe('Only entries after this epoch-ms timestamp'),
  source: z.enum(['fetch', 'xhr', 'sse', 'ws', 'debugger']).optional(),
};

function stringifyBodies<T extends Record<string, unknown>>(input: T): T {
  const out: Record<string, unknown> = { ...input };
  if (out['body'] !== undefined && typeof out['body'] !== 'string') out['body'] = JSON.stringify(out['body']);
  const seq = out['sequence'] as { steps?: { body?: unknown }[] } | undefined;
  if (seq?.steps) out['sequence'] = { ...seq, steps: seq.steps.map((s) => ({ ...s, body: s.body === undefined ? '' : typeof s.body === 'string' ? s.body : JSON.stringify(s.body) })) };
  const coll = out['collection'] as { seedItems?: unknown } | undefined;
  if (coll && coll.seedItems !== undefined && typeof coll.seedItems !== 'string') out['collection'] = { ...coll, seedItems: JSON.stringify(coll.seedItems) };
  return out as T;
}

export function registerTools(server: McpServer, runner: CommandRunner, info: { port: number | undefined }): void {
  const text = (v: unknown) => ({ content: [{ type: 'text' as const, text: typeof v === 'string' ? v : JSON.stringify(v, null, 2) }] });
  const run = async (name: string, params: unknown) => {
    try {
      return text(await runner.call(name, params));
    } catch (err) {
      const msg = err instanceof HostError ? `${err.code}: ${err.message}` : err instanceof Error ? err.message : String(err);
      return { content: [{ type: 'text' as const, text: msg }], isError: true };
    }
  };
  const tool = <S extends z.ZodRawShape>(name: string, description: string, shape: S, handler: (args: z.objectOutputType<S, z.ZodTypeAny>) => Promise<unknown>, readOnly = false) =>
    server.registerTool(name, { description, inputSchema: shape, annotations: { readOnlyHint: readOnly, destructiveHint: !readOnly } }, ((args: unknown) => handler(args as z.objectOutputType<S, z.ZodTypeAny>)) as never);

  tool(
    'intervene_status',
    'Connectivity to the extension, the master switch, and counts of rules, scenarios and network rules. Call first to confirm The Intervene is reachable.',
    {},
    async () => {
      try {
        const result = (await runner.call('status', {})) as Record<string, unknown>;
        return text({ ...result, bridgeConnected: true, mcp: { version: VERSION, port: info.port } });
      } catch (err) {
        return { content: [{ type: 'text' as const, text: err instanceof Error ? err.message : String(err) }], isError: true };
      }
    },
    true,
  );
  tool('set_enabled', 'Master switch: pause or resume ALL mocking, modifying and network rules without deleting anything.', { enabled: z.boolean() }, (a) => run('set_enabled', a));
  tool('list_tabs', 'Open browser tabs (id, url, title, active). Use the active tab URL to understand what page the user is on and which origin to match.', {}, () => run('list_tabs', {}), true);

  tool('list_rules', 'List page-level rules (mock, modify, sequence, collection, websocket) in priority order; first match wins. `active` tells whether it is currently in effect.', { scenarioId: z.string().optional() }, (a) => run('list_rules', a), true);
  tool('get_rule', 'One rule by id.', { id: z.string() }, (a) => run('get_rule', a), true);
  tool(
    'create_rule',
    'Create a rule. kind=fixed answers matching requests with status/headers/body (no network). kind=modify lets the real request through and patches the response. kind=sequence returns the Nth step on the Nth call. kind=collection mocks a whole REST or GraphQL resource with create/read/update/delete state. New rules go to the top (highest priority) unless position=bottom. Put related rules in a scenario so the user can toggle them together.',
    { ...ruleFields, position: z.enum(['top', 'bottom']).optional() },
    (a) => run('create_rule', stringifyBodies(a)),
  );
  tool('update_rule', 'Patch an existing rule by id. Only the given fields change.', { id: z.string(), patch: z.object(ruleFields) }, (a) => run('update_rule', { id: a.id, patch: stringifyBodies(a.patch) }));
  tool('delete_rule', 'Delete a rule (and, for a collection, its live data).', { id: z.string() }, (a) => run('delete_rule', a));
  tool(
    'delete_all_rules',
    'Delete every page-level rule, or only those in one scenario. Includes rules the user made by hand, so prefer scenarioId or delete_scenario with deleteMembers for cleaning up your own work.',
    { scenarioId: z.string().optional() },
    (a) => run('delete_all_rules', a),
  );

  tool('list_scenarios', 'Scenarios are named groups of rules and network rules toggled together, e.g. "empty state", "checkout fails".', {}, () => run('list_scenarios', {}), true);
  tool('upsert_scenario', 'Create a scenario, or rename/enable/disable one by id. Disabling pauses all its members.', { id: z.string().optional(), name: z.string().optional(), enabled: z.boolean().optional(), description: z.string().optional() }, (a) => run('upsert_scenario', a));
  tool('delete_scenario', 'Delete a scenario. By default its members stay and become ungrouped; deleteMembers=true deletes them too.', { id: z.string(), deleteMembers: z.boolean().optional() }, (a) => run('delete_scenario', a));

  tool(
    'list_network_rules',
    'Network-layer rules (header rewrite, redirect, block) applied by Chrome to REAL traffic of every kind: navigations, scripts, images, fetch, XHR. An `error` field means Chrome refused that rule; fix or delete it.',
    { scenarioId: z.string().optional() },
    (a) => run('list_network_rules', a),
    true,
  );
  tool(
    'create_network_rule',
    'Add a network rule. headers: set/append/remove request and response headers (like ModHeader). redirect: send matching requests elsewhere (e.g. a CDN host to localhost; with regex + regexSubstitution to keep the path). block: fail the request. Applies from the next request. Every matching rule applies; higher in the list wins header conflicts.',
    networkRuleFields,
    (a) => run('create_network_rule', a),
  );
  tool('update_network_rule', 'Patch a network rule by id.', { id: z.string(), patch: z.object({ ...networkRuleFields, urlPattern: z.string().optional() }) }, (a) => run('update_network_rule', a));
  tool('delete_network_rule', 'Delete a network rule.', { id: z.string() }, (a) => run('delete_network_rule', a));

  tool('get_collection_data', "A collection rule's live rows (or its seed when nothing was written yet).", { ruleId: z.string() }, (a) => run('get_collection_data', a), true);
  tool('set_collection_data', 'Replace a collection\'s rows wholesale, e.g. to seed 50 realistic records.', { ruleId: z.string(), items: z.array(z.record(z.unknown())) }, (a) => run('set_collection_data', a));
  tool('reset_collection_data', 'Drop live rows so the seed applies again.', { ruleId: z.string() }, (a) => run('reset_collection_data', a));

  tool(
    'list_requests',
    'Recent requests the browser made (newest first) with method, URL, status, timing and which rule answered. Bodies are omitted here; use get_request for payloads. Use it to discover real endpoints and response shapes before mocking, and to verify a rule was hit.',
    logFilter,
    (a) => run('list_requests', a),
    true,
  );
  tool('get_request', 'Full log entry including request and response headers and bodies (bodies may be truncated; credentials are redacted).', { id: z.string() }, (a) => run('get_request', a), true);
  tool('clear_requests', 'Empty the request log.', {}, () => run('clear_requests', {}));

  tool('get_settings', 'Current settings (body capture, caps, paused hosts).', {}, () => run('get_settings', {}), true);
  tool(
    'update_settings',
    'Change settings. pausedHosts are hostnames The Intervene never touches or logs.',
    { logBodies: z.boolean().optional(), maxBodyBytes: z.number().int().optional(), maxLogEntries: z.number().int().optional(), pausedHosts: z.array(z.string()).optional() },
    (a) => run('update_settings', a),
  );
  tool('export_state', 'Export everything ({state, collections}) as JSON for sharing or backup.', {}, () => run('export_state', {}), true);
  tool('import_state', 'Replace everything with an exported bundle. Accepts {state, collections} or a bare state.', { state: z.record(z.unknown()), collections: z.record(z.array(z.record(z.unknown()))).optional() }, (a) => run('import_state', a));
}
