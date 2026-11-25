import type { ComponentChildren } from 'preact';

export function Switch({ on, onChange, small, title }: { on: boolean; onChange: (next: boolean) => void; small?: boolean; title?: string }) {
  return (
    <button
      type="button"
      class={`switch ${on ? 'on' : ''} ${small ? 'sm' : ''}`}
      role="switch"
      aria-checked={on}
      title={title ?? (on ? 'On' : 'Off')}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!on);
      }}
    />
  );
}

export function MethodTag({ method, kind }: { method: string; kind?: string }) {
  if (kind && kind !== 'fixed') return <span class="tag kind">{kind === 'sequence' ? 'SEQ' : kind === 'collection' ? 'COLL' : kind === 'modify' ? 'MOD' : kind === 'websocket' ? 'WS' : kind.toUpperCase()}</span>;
  return <span class={`tag ${method.toUpperCase()}`}>{method.toUpperCase()}</span>;
}

export function StatusCode({ status, error }: { status?: number; error?: string }) {
  if (error) return <span class="status err" title={error}>ERR</span>;
  if (status === undefined) return <span class="status">…</span>;
  return <span class={`status s${Math.floor(status / 100)}`}>{status}</span>;
}

export function Field({ label, children, hint }: { label: string; children: ComponentChildren; hint?: string }) {
  return (
    <div class="field">
      <label>{label}</label>
      {children}
      {hint ? <span class="hint" style={{ padding: 0 }}>{hint}</span> : null}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ComponentChildren }) {
  return (
    <div class="empty">
      <strong>{title}</strong>
      {children}
    </div>
  );
}

export function relTime(ts: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}

export function pathOf(url: string): string {
  try {
    const u = new URL(url);
    return u.pathname + u.search;
  } catch {
    return url;
  }
}

export function prettyJson(text: string | undefined): string {
  if (!text) return '';
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

export function KeyValues({ entries }: { entries: Record<string, string> | undefined }) {
  const list = Object.entries(entries ?? {});
  if (list.length === 0) return <div class="hint">none</div>;
  return (
    <div class="kv">
      {list.map(([k, v]) => (
        <>
          <span class="k" title={k}>
            {k}
          </span>
          <span class="v">{v}</span>
        </>
      ))}
    </div>
  );
}
