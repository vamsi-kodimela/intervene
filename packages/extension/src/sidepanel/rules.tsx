import type { IntervenceState, JsonPatch, Rule, Scenario } from '@intervene/core';
import { useEffect, useState } from 'preact/hooks';
import { cmd, tryCmd } from './api.js';
import { Empty, Field, MethodTag, Switch } from './ui.jsx';

export interface RulePrefill {
  kind?: 'fixed' | 'modify' | 'sequence' | 'collection';
  method?: string;
  urlPattern?: string;
  status?: number;
  body?: string;
  headers?: Record<string, string>;
}

type Draft = {
  id?: string;
  kind: 'fixed' | 'modify' | 'sequence' | 'collection';
  name: string;
  scenarioId: string;
  method: string;
  urlPattern: string;
  isRegex: boolean;
  graphqlOperation: string;
  bodyIncludes: string;
  delayMs: string;
  // fixed
  status: string;
  body: string;
  headersText: string;
  // modify
  modifyStatus: string;
  patches: { op: JsonPatch['op']; path: string; value: string }[];
  modifyBody: string;
  // sequence
  steps: { status: string; body: string; delayMs: string }[];
  loopLast: boolean;
  // collection
  collMode: 'rest' | 'graphql';
  basePath: string;
  envelope: 'array' | 'data' | 'items';
  endpoint: string;
  opsText: string;
  idField: string;
  idPrefix: string;
  seedItems: string;
};

const DEFAULT_OPS = JSON.stringify({ list: { name: 'ListItems', field: 'items' }, get: { name: 'GetItem', field: 'item' }, create: { name: 'CreateItem', field: 'createItem' }, update: { name: 'UpdateItem', field: 'updateItem' }, delete: { name: 'DeleteItem', field: 'deleteItem' } }, null, 2);

function emptyDraft(prefill: RulePrefill = {}, scenarioId = ''): Draft {
  return {
    kind: prefill.kind ?? 'fixed',
    name: '',
    scenarioId,
    method: prefill.method?.toUpperCase() ?? 'ANY',
    urlPattern: prefill.urlPattern ?? '',
    isRegex: false,
    graphqlOperation: '',
    bodyIncludes: '',
    delayMs: '0',
    status: String(prefill.status ?? 200),
    body: prefill.body ?? '{\n  "success": true\n}',
    headersText: Object.entries(prefill.headers ?? {})
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n'),
    modifyStatus: '',
    patches: [{ op: 'set', path: '', value: '' }],
    modifyBody: '',
    steps: [{ status: '200', body: '{"state":"pending"}', delayMs: '' }],
    loopLast: true,
    collMode: 'rest',
    basePath: '/api/items',
    envelope: 'array',
    endpoint: '/graphql',
    opsText: DEFAULT_OPS,
    idField: 'id',
    idPrefix: '',
    seedItems: '[]',
  };
}

function draftFromRule(r: Rule): Draft {
  const d = emptyDraft({}, r.scenarioId ?? '');
  d.id = r.id;
  d.name = r.name;
  d.method = r.method;
  d.urlPattern = r.urlPattern;
  d.isRegex = r.isRegex;
  d.graphqlOperation = r.graphqlOperation ?? '';
  d.bodyIncludes = r.bodyIncludes ?? '';
  d.delayMs = String(r.delayMs);
  switch (r.kind) {
    case undefined:
    case 'fixed':
      d.kind = 'fixed';
      d.status = String(r.status);
      d.body = r.body;
      d.headersText = Object.entries(r.headers)
        .map(([k, v]) => `${k}: ${v}`)
        .join('\n');
      break;
    case 'modify':
      d.kind = 'modify';
      d.modifyStatus = r.status !== undefined ? String(r.status) : '';
      d.patches = r.patches.length ? r.patches.map((p) => ({ op: p.op, path: p.path, value: 'value' in p ? JSON.stringify(p.value) : '' })) : [{ op: 'set', path: '', value: '' }];
      d.modifyBody = r.body ?? '';
      d.headersText = Object.entries(r.headers ?? {})
        .map(([k, v]) => `${k}: ${v ?? ''}`)
        .join('\n');
      break;
    case 'sequence':
      d.kind = 'sequence';
      d.steps = r.sequence.steps.map((s) => ({ status: String(s.status), body: s.body, delayMs: s.delayMs !== undefined ? String(s.delayMs) : '' }));
      d.loopLast = r.sequence.loopLast;
      break;
    case 'collection':
      d.kind = 'collection';
      d.collMode = r.collection.mode;
      d.basePath = r.collection.basePath ?? '';
      d.envelope = r.collection.envelope ?? 'array';
      d.endpoint = r.collection.endpoint ?? '/graphql';
      d.opsText = r.collection.ops ? JSON.stringify(r.collection.ops, null, 2) : DEFAULT_OPS;
      d.idField = r.collection.idField ?? 'id';
      d.idPrefix = r.collection.idPrefix ?? '';
      d.seedItems = r.collection.seedItems;
      break;
    case 'websocket':
      d.kind = 'fixed';
      break;
  }
  return d;
}

function parseHeaders(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const i = line.indexOf(':');
    if (i === -1) continue;
    const k = line.slice(0, i).trim();
    if (k) out[k] = line.slice(i + 1).trim();
  }
  return out;
}

function parseLoose(v: string): unknown {
  const t = v.trim();
  if (t === '') return '';
  try {
    return JSON.parse(t);
  } catch {
    return t; // bare strings are allowed
  }
}

/** Form draft to the untyped record the command layer normalises. */
function toParams(d: Draft): Record<string, unknown> {
  const common = {
    id: d.id,
    name: d.name,
    scenarioId: d.scenarioId || undefined,
    method: d.method,
    urlPattern: d.urlPattern,
    isRegex: d.isRegex,
    graphqlOperation: d.graphqlOperation || undefined,
    bodyIncludes: d.bodyIncludes || undefined,
    delayMs: Number(d.delayMs) || 0,
    kind: d.kind,
  };
  switch (d.kind) {
    case 'fixed':
      return { ...common, kind: undefined, status: Number(d.status), body: d.body, headers: parseHeaders(d.headersText) };
    case 'modify': {
      const headers: Record<string, string | null> = {};
      for (const [k, v] of Object.entries(parseHeaders(d.headersText))) headers[k] = v === '' ? null : v;
      return {
        ...common,
        status: d.modifyStatus.trim() === '' ? undefined : Number(d.modifyStatus),
        body: d.modifyBody.trim() === '' ? undefined : d.modifyBody,
        headers,
        patches: d.patches.filter((p) => p.path.trim() !== '' || p.op === 'merge' || p.op === 'append' || p.op === 'set').filter((p) => !(p.path.trim() === '' && p.value.trim() === '')).map((p) => (p.op === 'remove' ? { op: p.op, path: p.path } : { op: p.op, path: p.path, value: parseLoose(p.value) })),
      };
    }
    case 'sequence':
      return { ...common, sequence: { loopLast: d.loopLast, steps: d.steps.map((s) => ({ status: Number(s.status), body: s.body, ...(s.delayMs.trim() ? { delayMs: Number(s.delayMs) } : {}) })) } };
    case 'collection': {
      let ops: unknown;
      try {
        ops = JSON.parse(d.opsText);
      } catch {
        ops = undefined;
      }
      return {
        ...common,
        collection: d.collMode === 'rest' ? { mode: 'rest', basePath: d.basePath, envelope: d.envelope, idField: d.idField, idPrefix: d.idPrefix, seedItems: d.seedItems } : { mode: 'graphql', endpoint: d.endpoint, ops, idField: d.idField, idPrefix: d.idPrefix, seedItems: d.seedItems },
      };
    }
  }
}

export function Rules({ state, prefill, onPrefillConsumed }: { state: IntervenceState; prefill?: RulePrefill; onPrefillConsumed: () => void }) {
  const scenarios = state.scenarios ?? [];
  const [filter, setFilter] = useState<string>('');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<Draft | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [confirm, setConfirm] = useState<'all' | undefined>();

  useEffect(() => {
    if (prefill) {
      setDraft(emptyDraft(prefill, filter));
      setError(undefined);
      onPrefillConsumed();
    }
  }, [prefill]);

  const visible = state.rules.filter((r) => (!filter || r.scenarioId === filter) && (!search || r.name.toLowerCase().includes(search.toLowerCase()) || r.urlPattern.includes(search)));

  const save = async () => {
    if (!draft) return;
    const params = toParams(draft);
    const res = draft.id ? await tryCmd('update_rule', { id: draft.id, patch: params }) : await tryCmd('create_rule', params);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setDraft(undefined);
    setError(undefined);
  };

  return (
    <>
      <ScenarioBar scenarios={scenarios} state={state} filter={filter} setFilter={setFilter} />
      <div class="toolbar">
        <input type="search" placeholder="Search rules" value={search} onInput={(e) => setSearch((e.target as HTMLInputElement).value)} />
        <button class="btn primary sm" onClick={() => (setDraft(emptyDraft({}, filter)), setError(undefined))}>
          + Rule
        </button>
        {state.rules.length ? (
          confirm === 'all' ? (
            <>
              <button class="btn danger sm" onClick={() => (void cmd('delete_all_rules', filter ? { scenarioId: filter } : {}), setConfirm(undefined))}>
                Delete {filter ? visible.length : state.rules.length}
              </button>
              <button class="btn ghost sm" onClick={() => setConfirm(undefined)}>
                Cancel
              </button>
            </>
          ) : (
            <button class="btn ghost sm" onClick={() => setConfirm('all')}>
              Delete all
            </button>
          )
        ) : null}
      </div>
      {draft ? <Editor key={draft.id ?? 'new'} draft={draft} setDraft={setDraft} scenarios={scenarios} error={error} onCancel={() => setDraft(undefined)} onSave={save} /> : null}
      {visible.length === 0 && !draft ? (
        <Empty title="No rules">Create one here, click Mock on a request in Traffic, or ask your agent.</Empty>
      ) : (
        <div class="list">
          {visible.map((r) => {
            const scn = scenarios.find((s) => s.id === r.scenarioId);
            const active = state.enabled && r.enabled && (!scn || scn.enabled);
            return (
              <div key={r.id} class={`row ${active ? '' : 'muted'} ${draft?.id === r.id ? 'selected' : ''}`} onClick={() => (setDraft(draftFromRule(r)), setError(undefined))}>
                <Switch small on={r.enabled} onChange={(on) => void cmd('update_rule', { id: r.id, patch: { enabled: on } })} />
                <MethodTag method={r.method} kind={r.kind} />
                <span class="path" title={r.urlPattern}>
                  {r.name || r.urlPattern}
                  {r.isRegex ? <span class="meta"> · regex</span> : null}
                </span>
                {scn ? <span class="meta">{scn.name}</span> : null}
                {r.kind === undefined || r.kind === 'fixed' ? <span class="meta">{r.status}</span> : null}
                {r.delayMs > 0 ? <span class="meta">+{r.delayMs}ms</span> : null}
                <button
                  class="btn ghost sm"
                  title="Delete rule"
                  onClick={(e) => {
                    e.stopPropagation();
                    void cmd('delete_rule', { id: r.id });
                    if (draft?.id === r.id) setDraft(undefined);
                  }}
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function ScenarioBar({ scenarios, state, filter, setFilter }: { scenarios: Scenario[]; state: IntervenceState; filter: string; setFilter: (id: string) => void }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [confirmId, setConfirmId] = useState<string | undefined>();
  const commit = async () => {
    const n = name.trim();
    setAdding(false);
    setName('');
    if (!n) return;
    const scn = await cmd<Scenario>('upsert_scenario', { name: n });
    setFilter(scn.id);
  };
  return (
    <div class="scenarios">
      <button class={`chip ${filter === '' ? 'active' : ''}`} onClick={() => setFilter('')}>
        All
      </button>
      {scenarios.map((s) => {
        const count = state.rules.filter((r) => r.scenarioId === s.id).length + (state.networkRules ?? []).filter((r) => r.scenarioId === s.id).length;
        if (confirmId === s.id) {
          return (
            <span key={s.id} class="chip active">
              Delete “{s.name}”:
              <button class="btn sm" onClick={() => (void cmd('delete_scenario', { id: s.id }), setConfirmId(undefined), filter === s.id && setFilter(''))}>
                keep rules
              </button>
              {count ? (
                <button class="btn sm danger" onClick={() => (void cmd('delete_scenario', { id: s.id, deleteMembers: true }), setConfirmId(undefined), filter === s.id && setFilter(''))}>
                  + {count} rules
                </button>
              ) : null}
              <button class="btn ghost sm" onClick={() => setConfirmId(undefined)}>
                ✕
              </button>
            </span>
          );
        }
        return (
          <span key={s.id} class={`chip ${filter === s.id ? 'active' : ''} ${s.enabled ? '' : 'off'}`} onClick={() => setFilter(filter === s.id ? '' : s.id)} style={{ cursor: 'pointer' }}>
            <span class={`sw ${s.enabled ? 'on' : ''}`} title={s.enabled ? 'Scenario on — click to pause' : 'Scenario off — click to enable'} onClick={(e) => (e.stopPropagation(), void cmd('upsert_scenario', { id: s.id, enabled: !s.enabled }))} />
            {s.name} ({count})
            <span
              title="Delete scenario"
              onClick={(e) => {
                e.stopPropagation();
                setConfirmId(s.id);
              }}
            >
              ✕
            </span>
          </span>
        );
      })}
      {adding ? (
        <input type="text" autoFocus placeholder="Scenario name" value={name} style={{ width: 140 }} onInput={(e) => setName((e.target as HTMLInputElement).value)} onBlur={() => void commit()} onKeyDown={(e) => (e.key === 'Enter' ? void commit() : e.key === 'Escape' ? (setAdding(false), setName('')) : undefined)} />
      ) : (
        <button class="chip" onClick={() => setAdding(true)}>
          + Scenario
        </button>
      )}
    </div>
  );
}

function Editor({ draft, setDraft, scenarios, error, onCancel, onSave }: { draft: Draft; setDraft: (d: Draft) => void; scenarios: Scenario[]; error?: string; onCancel: () => void; onSave: () => void }) {
  const up = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const isColl = draft.kind === 'collection';
  return (
    <div class="editor">
      <div class="grid3">
        <Field label="Kind">
          <select value={draft.kind} onChange={(e) => up({ kind: (e.target as HTMLSelectElement).value as Draft['kind'] })} disabled={Boolean(draft.id)}>
            <option value="fixed">Mock response</option>
            <option value="modify">Modify response</option>
            <option value="sequence">Sequence</option>
            <option value="collection">Data collection</option>
          </select>
        </Field>
        <Field label="Name (optional)">
          <input type="text" value={draft.name} onInput={(e) => up({ name: (e.target as HTMLInputElement).value })} />
        </Field>
        <Field label="Scenario">
          <select value={draft.scenarioId} onChange={(e) => up({ scenarioId: (e.target as HTMLSelectElement).value })}>
            <option value="">—</option>
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {!isColl ? (
        <>
          <div class="grid3" style={{ gridTemplateColumns: '90px 1fr auto' }}>
            <Field label="Method">
              <select value={draft.method} onChange={(e) => up({ method: (e.target as HTMLSelectElement).value })}>
                {['ANY', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </Field>
            <Field label={draft.isRegex ? 'URL matches regex' : 'URL contains'}>
              <input type="text" class="mono" value={draft.urlPattern} placeholder="/api/users" onInput={(e) => up({ urlPattern: (e.target as HTMLInputElement).value })} />
            </Field>
            <Field label=" ">
              <label class="checkbox" style={{ marginTop: 6 }}>
                <input type="checkbox" checked={draft.isRegex} onChange={(e) => up({ isRegex: (e.target as HTMLInputElement).checked })} /> regex
              </label>
            </Field>
          </div>
          <details>
            <summary class="hint" style={{ cursor: 'pointer', padding: 0 }}>
              More matchers (GraphQL operation, body contains)
            </summary>
            <div class="grid2" style={{ marginTop: 6 }}>
              <Field label="GraphQL operation">
                <input type="text" value={draft.graphqlOperation} onInput={(e) => up({ graphqlOperation: (e.target as HTMLInputElement).value })} />
              </Field>
              <Field label="Body contains">
                <input type="text" value={draft.bodyIncludes} onInput={(e) => up({ bodyIncludes: (e.target as HTMLInputElement).value })} />
              </Field>
            </div>
          </details>
        </>
      ) : null}

      {draft.kind === 'fixed' ? (
        <>
          <div class="grid2">
            <Field label="Status">
              <input type="number" value={draft.status} onInput={(e) => up({ status: (e.target as HTMLInputElement).value })} />
            </Field>
            <Field label="Delay (ms)">
              <input type="number" value={draft.delayMs} onInput={(e) => up({ delayMs: (e.target as HTMLInputElement).value })} />
            </Field>
          </div>
          <Field label="Response body" hint="Templates: {{req.query.id}} {{req.body.name}} {{match.1}} {{random.uuid}} {{now.iso}}">
            <textarea rows={8} value={draft.body} onInput={(e) => up({ body: (e.target as HTMLTextAreaElement).value })} />
          </Field>
          <Field label="Extra response headers (one per line, name: value)">
            <textarea rows={2} value={draft.headersText} onInput={(e) => up({ headersText: (e.target as HTMLTextAreaElement).value })} />
          </Field>
        </>
      ) : null}

      {draft.kind === 'modify' ? (
        <>
          <div class="hint" style={{ padding: 0 }}>
            The real request goes through; the response is altered before the page sees it.
          </div>
          <Field label="JSON patches (dot paths; value is JSON or a bare string; templates allowed)">
            {draft.patches.map((p, i) => (
              <div key={i} class="patch">
                <select value={p.op} onChange={(e) => up({ patches: draft.patches.map((x, j) => (j === i ? { ...x, op: (e.target as HTMLSelectElement).value as JsonPatch['op'] } : x)) })}>
                  {['set', 'remove', 'merge', 'append'].map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
                <input type="text" class="mono" placeholder="items.0.status" value={p.path} onInput={(e) => up({ patches: draft.patches.map((x, j) => (j === i ? { ...x, path: (e.target as HTMLInputElement).value } : x)) })} />
                <input type="text" class="mono" placeholder={p.op === 'remove' ? '' : '"failed" or {"a":1}'} disabled={p.op === 'remove'} value={p.value} onInput={(e) => up({ patches: draft.patches.map((x, j) => (j === i ? { ...x, value: (e.target as HTMLInputElement).value } : x)) })} />
                <button class="btn ghost sm" onClick={() => up({ patches: draft.patches.filter((_, j) => j !== i) })}>
                  ✕
                </button>
              </div>
            ))}
            <button class="btn sm" style={{ justifySelf: 'start' }} onClick={() => up({ patches: [...draft.patches, { op: 'set', path: '', value: '' }] })}>
              + Patch
            </button>
          </Field>
          <div class="grid2">
            <Field label="Override status (optional)">
              <input type="number" value={draft.modifyStatus} onInput={(e) => up({ modifyStatus: (e.target as HTMLInputElement).value })} />
            </Field>
            <Field label="Delay (ms)">
              <input type="number" value={draft.delayMs} onInput={(e) => up({ delayMs: (e.target as HTMLInputElement).value })} />
            </Field>
          </div>
          <details>
            <summary class="hint" style={{ cursor: 'pointer', padding: 0 }}>
              Replace whole body / set or remove headers
            </summary>
            <Field label="Replace body (templated; applied before patches)">
              <textarea rows={4} value={draft.modifyBody} onInput={(e) => up({ modifyBody: (e.target as HTMLTextAreaElement).value })} />
            </Field>
            <Field label="Headers (name: value; empty value removes)">
              <textarea rows={2} value={draft.headersText} onInput={(e) => up({ headersText: (e.target as HTMLTextAreaElement).value })} />
            </Field>
          </details>
        </>
      ) : null}

      {draft.kind === 'sequence' ? (
        <>
          <Field label="Steps (the Nth matching call gets the Nth step)">
            {draft.steps.map((s, i) => (
              <div key={i} class="step">
                <input type="number" value={s.status} onInput={(e) => up({ steps: draft.steps.map((x, j) => (j === i ? { ...x, status: (e.target as HTMLInputElement).value } : x)) })} />
                <textarea rows={2} value={s.body} onInput={(e) => up({ steps: draft.steps.map((x, j) => (j === i ? { ...x, body: (e.target as HTMLTextAreaElement).value } : x)) })} />
                <input type="number" placeholder="ms" value={s.delayMs} onInput={(e) => up({ steps: draft.steps.map((x, j) => (j === i ? { ...x, delayMs: (e.target as HTMLInputElement).value } : x)) })} />
                <button class="btn ghost sm" onClick={() => up({ steps: draft.steps.filter((_, j) => j !== i) })}>
                  ✕
                </button>
              </div>
            ))}
            <div class="inline">
              <button class="btn sm" onClick={() => up({ steps: [...draft.steps, { status: '200', body: '', delayMs: '' }] })}>
                + Step
              </button>
              <label class="checkbox">
                <input type="checkbox" checked={draft.loopLast} onChange={(e) => up({ loopLast: (e.target as HTMLInputElement).checked })} /> repeat the last step forever
              </label>
            </div>
          </Field>
          <Field label="Default delay (ms)">
            <input type="number" value={draft.delayMs} onInput={(e) => up({ delayMs: (e.target as HTMLInputElement).value })} />
          </Field>
        </>
      ) : null}

      {isColl ? (
        <>
          <div class="hint" style={{ padding: 0 }}>
            A stateful resource: creates show up in lists, updates stick, deletes disappear. Survives reloads.
          </div>
          <div class="grid3">
            <Field label="Transport">
              <select value={draft.collMode} onChange={(e) => up({ collMode: (e.target as HTMLSelectElement).value as Draft['collMode'] })}>
                <option value="rest">REST</option>
                <option value="graphql">GraphQL</option>
              </select>
            </Field>
            <Field label="Id field">
              <input type="text" value={draft.idField} onInput={(e) => up({ idField: (e.target as HTMLInputElement).value })} />
            </Field>
            <Field label="Id prefix">
              <input type="text" value={draft.idPrefix} onInput={(e) => up({ idPrefix: (e.target as HTMLInputElement).value })} />
            </Field>
          </div>
          {draft.collMode === 'rest' ? (
            <div class="grid2">
              <Field label="Base path" hint="GET/POST here; GET/PUT/PATCH/DELETE at base/:id">
                <input type="text" class="mono" value={draft.basePath} onInput={(e) => up({ basePath: (e.target as HTMLInputElement).value })} />
              </Field>
              <Field label="Envelope">
                <select value={draft.envelope} onChange={(e) => up({ envelope: (e.target as HTMLSelectElement).value as Draft['envelope'] })}>
                  <option value="array">bare array / item</option>
                  <option value="data">{'{ success, data }'}</option>
                  <option value="items">{'{ items, count }'}</option>
                </select>
              </Field>
            </div>
          ) : (
            <>
              <Field label="Endpoint contains">
                <input type="text" class="mono" value={draft.endpoint} onInput={(e) => up({ endpoint: (e.target as HTMLInputElement).value })} />
              </Field>
              <Field label="Operations map (JSON: op → { name: operationName, field: data field })">
                <textarea rows={6} value={draft.opsText} onInput={(e) => up({ opsText: (e.target as HTMLTextAreaElement).value })} />
              </Field>
            </>
          )}
          <Field label="Seed items (JSON array)">
            <textarea rows={4} value={draft.seedItems} onInput={(e) => up({ seedItems: (e.target as HTMLTextAreaElement).value })} />
          </Field>
          {draft.id ? (
            <button class="btn sm" style={{ justifySelf: 'start' }} onClick={() => void cmd('reset_collection_data', { ruleId: draft.id })}>
              Reset data to seed
            </button>
          ) : null}
        </>
      ) : null}

      {error ? <div class="error">{error}</div> : null}
      <div class="actions">
        <button class="btn" onClick={onCancel}>
          Cancel
        </button>
        <button class="btn primary" onClick={onSave}>
          {draft.id ? 'Save' : 'Create'}
        </button>
      </div>
    </div>
  );
}
