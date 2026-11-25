import { effectiveSettings, type IntervenceState, type Snapshot } from '@intervene/core';
import { useState } from 'preact/hooks';
import type { BridgeStatus } from '../shared/messages.js';
import { cmd } from './api.js';
import { Field, Switch } from './ui.jsx';

export function Settings({ state, bridge }: { state: IntervenceState; bridge: BridgeStatus }) {
  const s = effectiveSettings(state);
  const [hosts, setHosts] = useState(s.pausedHosts.join('\n'));
  const [importError, setImportError] = useState<string | undefined>();

  const exportState = async () => {
    const snap = await cmd<Snapshot>('export_state');
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'intervene-rules.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importState = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      await cmd('import_state', parsed);
      setImportError(undefined);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : String(err));
    }
  };

  const port = bridge.port ?? 7411;
  const register = bridge.token ? `claude mcp add --transport http intervene http://127.0.0.1:${port}/mcp --header "Authorization: Bearer ${bridge.token}"` : `claude mcp add --transport http intervene http://127.0.0.1:${port}/mcp`;

  return (
    <div class="settings">
      <div class="card">
        <h3>
          <span class={`dot ${bridge.connected ? 'on' : ''}`} style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 4, background: bridge.connected ? 'var(--ok)' : 'var(--muted)', marginRight: 6 }} />
          MCP server
        </h3>
        <p>{bridge.connected ? `Running. Started with the extension; agents connect at http://127.0.0.1:${port}/mcp.` : 'Not running. Install the host once (npm run install:host in the repo, or npx intervene install), reload the extension, then retry. Chrome starts it automatically from then on.'}</p>
        <div class="inline">
          <button class="btn sm" onClick={() => void chrome.runtime.sendMessage({ t: 'host:retry' })}>
            Retry connection
          </button>
        </div>
        <Field label="Register with Claude Code">
          <div class="code-block">{register}</div>
        </Field>
      </div>

      <div class="card">
        <h3>Request log</h3>
        <div class="inline" style={{ justifyContent: 'space-between' }}>
          <span>Capture request and response bodies</span>
          <Switch on={s.logBodies} onChange={(on) => void cmd('update_settings', { logBodies: on })} />
        </div>
        <div class="grid2">
          <Field label="Max body size (KB)">
            <input type="number" value={Math.round(s.maxBodyBytes / 1024)} onChange={(e) => void cmd('update_settings', { maxBodyBytes: Math.max(1, Number((e.target as HTMLInputElement).value)) * 1024 })} />
          </Field>
          <Field label="Max entries">
            <input type="number" value={s.maxLogEntries} onChange={(e) => void cmd('update_settings', { maxLogEntries: Math.max(10, Number((e.target as HTMLInputElement).value)) })} />
          </Field>
        </div>
        <p>Query values that look like credentials and Authorization/Cookie headers are redacted before they enter the log.</p>
      </div>

      <div class="card">
        <h3>Paused hosts</h3>
        <p>Intervene never mocks or logs on these hostnames (one per line). Use it for banking, email, anything private.</p>
        <textarea rows={3} value={hosts} placeholder="mail.example.com" onInput={(e) => setHosts((e.target as HTMLTextAreaElement).value)} onBlur={() => void cmd('update_settings', { pausedHosts: hosts.split('\n').map((h) => h.trim()).filter(Boolean) })} />
      </div>

      <div class="card">
        <h3>Export / import</h3>
        <p>Rules, scenarios, network rules and live collection data as one JSON file. Secret header values are masked on export.</p>
        <div class="inline">
          <button class="btn sm" onClick={() => void exportState()}>
            Export
          </button>
          <label class="btn sm" style={{ display: 'inline-block' }}>
            Import…
            <input type="file" accept="application/json" style={{ display: 'none' }} onChange={(e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void importState(f); }} />
          </label>
        </div>
        {importError ? <div class="error">{importError}</div> : null}
      </div>

      <div class="footer-note">Intervene {__VERSION__}</div>
    </div>
  );
}
