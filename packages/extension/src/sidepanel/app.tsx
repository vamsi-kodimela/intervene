import { useMemo, useState } from 'preact/hooks';
import { cmd, useActiveTab, useSession, useSnapshot } from './api.js';
import { Network } from './network.jsx';
import { Rules, type RulePrefill } from './rules.jsx';
import { Settings } from './settings.jsx';
import { Traffic } from './traffic.jsx';
import { Switch } from './ui.jsx';

type Tab = 'traffic' | 'rules' | 'network' | 'settings';

export function App() {
  const { state } = useSnapshot();
  const { bridge, networkSync } = useSession();
  const tab = useActiveTab();
  const [page, setPage] = useState<Tab>('traffic');
  const [prefill, setPrefill] = useState<RulePrefill | undefined>();

  const ruleNames = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of state.rules) m.set(r.id, r.name || r.urlPattern);
    for (const r of state.networkRules ?? []) m.set(r.id, r.name || r.urlPattern);
    return m;
  }, [state]);

  const activeRules = state.enabled ? state.rules.filter((r) => r.enabled && (!r.scenarioId || (state.scenarios ?? []).find((s) => s.id === r.scenarioId)?.enabled !== false)).length : 0;

  return (
    <div class="app">
      <div class="header">
        <span class="brand">
          <span class={`dot ${bridge.connected ? 'on' : ''}`} title={bridge.connected ? 'MCP host connected' : 'MCP host not running'} />
          The Intervene
        </span>
        <span class="spacer" />
        <span class="hint" style={{ padding: 0 }}>
          {state.enabled ? `${activeRules} active` : 'paused'}
        </span>
        <Switch on={state.enabled} onChange={(on) => void cmd('set_enabled', { enabled: on })} title={state.enabled ? 'Pause all mocking' : 'Resume mocking'} />
      </div>
      <div class="tabs">
        <button class={page === 'traffic' ? 'active' : ''} onClick={() => setPage('traffic')}>
          Traffic
        </button>
        <button class={page === 'rules' ? 'active' : ''} onClick={() => setPage('rules')}>
          Rules<span class="count">{state.rules.length || ''}</span>
        </button>
        <button class={page === 'network' ? 'active' : ''} onClick={() => setPage('network')}>
          Network<span class="count">{state.networkRules?.length || ''}</span>
        </button>
        <button class={page === 'settings' ? 'active' : ''} onClick={() => setPage('settings')}>
          Settings
        </button>
      </div>
      <div class="main">
        {page === 'traffic' ? (
          <Traffic
            {...(tab.id !== undefined ? { activeTabId: tab.id } : {})}
            ruleNames={ruleNames}
            onCreateRule={(p) => {
              setPrefill(p);
              setPage('rules');
            }}
          />
        ) : null}
        {page === 'rules' ? <Rules state={state} {...(prefill ? { prefill } : {})} onPrefillConsumed={() => setPrefill(undefined)} /> : null}
        {page === 'network' ? <Network state={state} sync={networkSync} /> : null}
        {page === 'settings' ? <Settings state={state} bridge={bridge} /> : null}
      </div>
    </div>
  );
}
