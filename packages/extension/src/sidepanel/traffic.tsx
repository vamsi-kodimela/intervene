import type { LogEntry, LogFilter, LogSummary } from '@intervene/core';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { logApi, onBroadcast } from './api.js';
import type { RulePrefill } from './rules.js';
import { Empty, KeyValues, MethodTag, StatusCode, pathOf, prettyJson, relTime } from './ui.jsx';

type Mode = 'all' | 'mocked' | 'live';

export function Traffic({ activeTabId, ruleNames, onCreateRule }: { activeTabId?: number; ruleNames: Map<string, string>; onCreateRule: (prefill: RulePrefill) => void }) {
  const [entries, setEntries] = useState<LogSummary[]>([]);
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<Mode>('all');
  const [thisTab, setThisTab] = useState(true);
  const [selected, setSelected] = useState<string | undefined>();
  const [now, setNow] = useState(Date.now());

  const filter = useMemo((): LogFilter => {
    const f: LogFilter = {};
    if (mode === 'mocked') f.mocked = true;
    if (mode === 'live') f.mocked = false;
    if (thisTab && activeTabId !== undefined) f.tabId = activeTabId;
    if (search.trim()) f.search = search.trim();
    return f;
  }, [mode, thisTab, activeTabId, search]);

  useEffect(() => {
    let alive = true;
    void logApi.list(filter).then((list) => alive && setEntries(list ?? []));
    const off = onBroadcast((msg) => {
      if (msg.t === 'log:cleared') setEntries([]);
      if (msg.t === 'log:new' || msg.t === 'log:updated') {
        // Cheap re-query keeps filters exact without duplicating matcher logic in the panel.
        void logApi.list(filter).then((list) => alive && setEntries(list ?? []));
      }
    });
    return () => {
      alive = false;
      off();
    };
  }, [filter]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  return (
    <>
      <div class="toolbar">
        <input type="search" placeholder="Filter by URL" value={search} onInput={(e) => setSearch((e.target as HTMLInputElement).value)} />
        <select value={mode} onChange={(e) => setMode((e.target as HTMLSelectElement).value as Mode)} style={{ width: 'auto' }}>
          <option value="all">All</option>
          <option value="mocked">Mocked</option>
          <option value="live">Live</option>
        </select>
        <button class={`chip ${thisTab ? 'active' : ''}`} onClick={() => setThisTab(!thisTab)} title="Only requests from the tab this panel is attached to">
          This tab
        </button>
        <button class="btn ghost sm" title="Clear log" onClick={() => void logApi.clear()}>
          Clear
        </button>
      </div>
      {entries.length === 0 ? (
        <Empty title="No requests yet">Browse the page. fetch and XHR calls appear here with their payloads.</Empty>
      ) : (
        <div class="list">
          {entries.map((e) => (
            <div key={e.id} class={`row ${selected === e.id ? 'selected' : ''}`} onClick={() => setSelected(selected === e.id ? undefined : e.id)}>
              <MethodTag method={e.method} />
              <span class="path" title={e.url}>
                {pathOf(e.url)}
              </span>
              {e.mocked ? <span class={`badge ${e.mode === 'modify' ? 'modify' : ''}`}>{e.mode === 'modify' ? 'modified' : 'mock'}</span> : null}
              <StatusCode status={e.status} error={e.error} />
              <span class="meta">{relTime(e.ts, now)}</span>
            </div>
          ))}
        </div>
      )}
      {selected ? <Detail id={selected} ruleNames={ruleNames} onClose={() => setSelected(undefined)} onCreateRule={onCreateRule} /> : null}
    </>
  );
}

function Detail({ id, ruleNames, onClose, onCreateRule }: { id: string; ruleNames: Map<string, string>; onClose: () => void; onCreateRule: (p: RulePrefill) => void }) {
  const [entry, setEntry] = useState<LogEntry | undefined>();
  const [tab, setTab] = useState<'overview' | 'request' | 'response'>('response');
  useEffect(() => {
    void logApi.get(id).then(setEntry);
    const off = onBroadcast((msg) => {
      if (msg.t === 'log:updated' && msg.entry.id === id) void logApi.get(id).then(setEntry);
    });
    return off;
  }, [id]);
  if (!entry) return null;

  const pathNoQuery = (() => {
    try {
      return new URL(entry.url).pathname;
    } catch {
      return entry.url;
    }
  })();
  const mock = () =>
    onCreateRule({
      kind: 'fixed',
      method: entry.method,
      urlPattern: pathNoQuery,
      status: entry.status ?? 200,
      body: entry.responseBody ?? '{\n  \n}',
      headers: entry.responseHeaders?.['content-type'] ? { 'content-type': entry.responseHeaders['content-type'] } : {},
    });
  const modify = () => onCreateRule({ kind: 'modify', method: entry.method, urlPattern: pathNoQuery });

  return (
    <div class="detail">
      <div class="bar">
        <MethodTag method={entry.method} />
        <span class="path mono" style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={entry.url}>
          {pathOf(entry.url)}
        </span>
        <StatusCode status={entry.status} error={entry.error} />
        {!entry.mocked ? (
          <>
            <button class="btn sm primary" onClick={mock} title="Create a fixed rule that returns this response">
              Mock
            </button>
            <button class="btn sm" onClick={modify} title="Create a modify rule that patches the real response">
              Modify
            </button>
          </>
        ) : null}
        <button class="btn ghost sm" onClick={onClose} title="Close">
          ✕
        </button>
      </div>
      <div class="subtabs">
        {(['overview', 'request', 'response'] as const).map((t) => (
          <button key={t} class={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {t[0]?.toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>
      {tab === 'overview' ? (
        <div class="kv">
          <span class="k">url</span>
          <span class="v">{entry.url}</span>
          <span class="k">source</span>
          <span class="v">{entry.source}</span>
          <span class="k">status</span>
          <span class="v">
            {entry.status ?? '—'} {entry.statusText ?? ''}
          </span>
          <span class="k">duration</span>
          <span class="v">{entry.durationMs !== undefined ? `${entry.durationMs} ms` : '—'}</span>
          <span class="k">time</span>
          <span class="v">{new Date(entry.ts).toLocaleTimeString()}</span>
          <span class="k">answered by</span>
          <span class="v">{entry.ruleId ? `${ruleNames.get(entry.ruleId) ?? entry.ruleId} (${entry.mode})` : 'network'}</span>
          {entry.networkRuleIds?.length ? (
            <>
              <span class="k">network rules</span>
              <span class="v">{entry.networkRuleIds.map((r) => ruleNames.get(r) ?? r).join(', ')}</span>
            </>
          ) : null}
          {entry.error ? (
            <>
              <span class="k">error</span>
              <span class="v">{entry.error}</span>
            </>
          ) : null}
          {entry.pageUrl ? (
            <>
              <span class="k">page</span>
              <span class="v">{entry.pageUrl}</span>
            </>
          ) : null}
        </div>
      ) : null}
      {tab === 'request' ? (
        <>
          <div class="section-title">Headers</div>
          <KeyValues entries={entry.requestHeaders} />
          <div class="section-title">Body {entry.requestBodyTruncated ? '(truncated)' : ''}</div>
          {entry.requestBody ? <pre class="body">{prettyJson(entry.requestBody)}</pre> : <div class="hint">none</div>}
        </>
      ) : null}
      {tab === 'response' ? (
        <>
          <div class="section-title">Headers</div>
          <KeyValues entries={entry.responseHeaders} />
          <div class="section-title">Body {entry.responseBodyTruncated ? '(truncated)' : ''}</div>
          {entry.responseBody !== undefined ? <pre class="body">{prettyJson(entry.responseBody)}</pre> : <div class="hint">{entry.status === undefined ? 'pending' : 'not captured'}</div>}
        </>
      ) : null}
    </div>
  );
}
