import type { HeaderOp, IntervenceState, NetworkRule } from '@intervene/core';
import { useState } from 'preact/hooks';
import { cmd, tryCmd } from './api.js';
import type { NetworkSyncStatus } from '../shared/messages.js';
import { Empty, Field, MethodTag, Switch } from './ui.jsx';

type Draft = {
  id?: string;
  name: string;
  scenarioId: string;
  method: string;
  urlPattern: string;
  isRegex: boolean;
  type: 'headers' | 'redirect' | 'block';
  requestHeaders: HeaderOp[];
  responseHeaders: HeaderOp[];
  redirectUrl: string;
  regexSubstitution: string;
};

const empty = (): Draft => ({ name: '', scenarioId: '', method: 'ANY', urlPattern: '', isRegex: false, type: 'headers', requestHeaders: [{ name: '', op: 'set', value: '' }], responseHeaders: [], redirectUrl: '', regexSubstitution: '' });

function fromRule(r: NetworkRule): Draft {
  const d = empty();
  d.id = r.id;
  d.name = r.name;
  d.scenarioId = r.scenarioId ?? '';
  d.method = r.method;
  d.urlPattern = r.urlPattern;
  d.isRegex = r.isRegex;
  d.type = r.action.type;
  if (r.action.type === 'headers') {
    d.requestHeaders = r.action.requestHeaders.length ? r.action.requestHeaders : [];
    d.responseHeaders = r.action.responseHeaders;
  } else if (r.action.type === 'redirect') {
    d.redirectUrl = r.action.url ?? '';
    d.regexSubstitution = r.action.regexSubstitution ?? '';
  }
  return d;
}

function toParams(d: Draft): Record<string, unknown> {
  const clean = (ops: HeaderOp[]) => ops.filter((o) => o.name.trim() !== '').map((o) => (o.op === 'remove' ? { name: o.name, op: o.op } : o));
  const action =
    d.type === 'headers'
      ? { type: 'headers', requestHeaders: clean(d.requestHeaders), responseHeaders: clean(d.responseHeaders) }
      : d.type === 'redirect'
        ? { type: 'redirect', url: d.redirectUrl || undefined, regexSubstitution: d.regexSubstitution || undefined }
        : { type: 'block' };
  return { id: d.id, name: d.name, scenarioId: d.scenarioId || undefined, method: d.method, urlPattern: d.urlPattern, isRegex: d.isRegex, action };
}

export function Network({ state, sync }: { state: IntervenceState; sync: NetworkSyncStatus }) {
  const rules = state.networkRules ?? [];
  const scenarios = state.scenarios ?? [];
  const [draft, setDraft] = useState<Draft | undefined>();
  const [error, setError] = useState<string | undefined>();

  const save = async () => {
    if (!draft) return;
    const params = toParams(draft);
    const res = draft.id ? await tryCmd('update_network_rule', { id: draft.id, patch: params }) : await tryCmd('create_network_rule', params);
    if (!res.ok) return setError(res.error);
    setDraft(undefined);
    setError(undefined);
  };

  return (
    <>
      <div class="toolbar">
        <span class="hint" style={{ padding: 0, flex: 1 }}>
          Network-layer rules reach everything: navigations, scripts, images, fetch, XHR.
        </span>
        <button class="btn primary sm" onClick={() => (setDraft(empty()), setError(undefined))}>
          + Network rule
        </button>
      </div>
      {draft ? <Editor draft={draft} setDraft={setDraft} scenarioOptions={scenarios} error={error} onCancel={() => setDraft(undefined)} onSave={save} /> : null}
      {rules.length === 0 && !draft ? (
        <Empty title="No network rules">Rewrite headers, redirect a host to localhost, or block a request.</Empty>
      ) : (
        <div class="list">
          {rules.map((r) => {
            const scn = scenarios.find((s) => s.id === r.scenarioId);
            const active = state.enabled && r.enabled && (!scn || scn.enabled);
            const err = sync.errors[r.id];
            return (
              <div key={r.id} class={`row ${active ? '' : 'muted'} ${draft?.id === r.id ? 'selected' : ''}`} onClick={() => (setDraft(fromRule(r)), setError(undefined))}>
                <Switch small on={r.enabled} onChange={(on) => void cmd('update_network_rule', { id: r.id, patch: { enabled: on } })} />
                <MethodTag method={r.method} />
                <span class="tag kind">{r.action.type === 'headers' ? 'HDR' : r.action.type === 'redirect' ? 'RDR' : 'BLK'}</span>
                <span class="path" title={r.urlPattern}>
                  {r.name}
                  {err ? <span class="error"> · not in effect: {err}</span> : null}
                </span>
                {scn ? <span class="meta">{scn.name}</span> : null}
                <button
                  class="btn ghost sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    void cmd('delete_network_rule', { id: r.id });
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

function OpsEditor({ label, ops, onChange }: { label: string; ops: HeaderOp[]; onChange: (ops: HeaderOp[]) => void }) {
  const set = (i: number, patch: Partial<HeaderOp>) => onChange(ops.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  return (
    <Field label={label}>
      {ops.map((o, i) => (
        <div key={i} class="op">
          <select value={o.op} onChange={(e) => set(i, { op: (e.target as HTMLSelectElement).value as HeaderOp['op'] })}>
            <option value="set">set</option>
            <option value="append">append</option>
            <option value="remove">remove</option>
          </select>
          <input type="text" class="mono" placeholder="Header-Name" value={o.name} onInput={(e) => set(i, { name: (e.target as HTMLInputElement).value })} />
          <input type="text" class="mono" placeholder="value" disabled={o.op === 'remove'} value={o.value ?? ''} onInput={(e) => set(i, { value: (e.target as HTMLInputElement).value })} />
          <button class="btn ghost sm" onClick={() => onChange(ops.filter((_, j) => j !== i))}>
            ✕
          </button>
        </div>
      ))}
      <button class="btn sm" style={{ justifySelf: 'start' }} onClick={() => onChange([...ops, { name: '', op: 'set', value: '' }])}>
        + Header
      </button>
    </Field>
  );
}

function Editor({ draft, setDraft, scenarioOptions, error, onCancel, onSave }: { draft: Draft; setDraft: (d: Draft) => void; scenarioOptions: { id: string; name: string }[]; error?: string; onCancel: () => void; onSave: () => void }) {
  const up = (p: Partial<Draft>) => setDraft({ ...draft, ...p });
  return (
    <div class="editor">
      <div class="grid3">
        <Field label="Action">
          <select value={draft.type} onChange={(e) => up({ type: (e.target as HTMLSelectElement).value as Draft['type'] })}>
            <option value="headers">Rewrite headers</option>
            <option value="redirect">Redirect</option>
            <option value="block">Block</option>
          </select>
        </Field>
        <Field label="Name (optional)">
          <input type="text" value={draft.name} onInput={(e) => up({ name: (e.target as HTMLInputElement).value })} />
        </Field>
        <Field label="Scenario">
          <select value={draft.scenarioId} onChange={(e) => up({ scenarioId: (e.target as HTMLSelectElement).value })}>
            <option value="">—</option>
            {scenarioOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div class="grid3" style={{ gridTemplateColumns: '90px 1fr auto' }}>
        <Field label="Method">
          <select value={draft.method} onChange={(e) => up({ method: (e.target as HTMLSelectElement).value })}>
            {['ANY', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </Field>
        <Field label={draft.isRegex ? 'URL matches regex (RE2, no lookaheads)' : 'URL contains'}>
          <input type="text" class="mono" value={draft.urlPattern} placeholder="api.example.com" onInput={(e) => up({ urlPattern: (e.target as HTMLInputElement).value })} />
        </Field>
        <Field label=" ">
          <label class="checkbox" style={{ marginTop: 6 }}>
            <input type="checkbox" checked={draft.isRegex} onChange={(e) => up({ isRegex: (e.target as HTMLInputElement).checked })} /> regex
          </label>
        </Field>
      </div>
      {draft.type === 'headers' ? (
        <>
          <OpsEditor label="Request headers" ops={draft.requestHeaders} onChange={(ops) => up({ requestHeaders: ops })} />
          <OpsEditor label="Response headers" ops={draft.responseHeaders} onChange={(ops) => up({ responseHeaders: ops })} />
        </>
      ) : null}
      {draft.type === 'redirect' ? (
        <div class="grid2">
          <Field label="Redirect to URL">
            <input type="text" class="mono" placeholder="http://localhost:3000/" value={draft.redirectUrl} onInput={(e) => up({ redirectUrl: (e.target as HTMLInputElement).value })} />
          </Field>
          <Field label="…or regex substitution" hint="Needs a regex pattern; \1 refers to group 1">
            <input type="text" class="mono" placeholder="http://localhost:3000/\1" value={draft.regexSubstitution} onInput={(e) => up({ regexSubstitution: (e.target as HTMLInputElement).value })} />
          </Field>
        </div>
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
