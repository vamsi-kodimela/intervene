import { DEFAULT_STATE, type CollectionsMap, type IntervenceState, type LogEntry, type LogFilter, type LogSummary, type Snapshot } from '@intervene/core';
import { useEffect, useState } from 'preact/hooks';
import { SESSION_KEYS, STORAGE_KEYS, type BridgeStatus, type BroadcastMessage, type CmdResponse, type NetworkSyncStatus, type RuntimeMessage } from '../shared/messages.js';

function send<T>(msg: RuntimeMessage): Promise<T> {
  return chrome.runtime.sendMessage(msg) as Promise<T>;
}

export async function cmd<T = unknown>(name: string, params?: unknown): Promise<T> {
  const res = await send<CmdResponse>({ t: 'cmd', name, params });
  if (!res) throw new Error('no response from the service worker');
  if (!res.ok) throw new Error(res.error.message);
  return res.result as T;
}

/** Like cmd() but returns the error message instead of throwing (for inline form errors). */
export async function tryCmd<T = unknown>(name: string, params?: unknown): Promise<{ ok: true; result: T } | { ok: false; error: string }> {
  try {
    return { ok: true, result: await cmd<T>(name, params) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export const logApi = {
  list: (filter: LogFilter, limit = 300, before?: number) => send<LogSummary[]>(before !== undefined ? { t: 'log:list', filter, limit, before } : { t: 'log:list', filter, limit }),
  get: (id: string) => send<LogEntry | undefined>({ t: 'log:get', id }),
  clear: () => send<{ ok: boolean }>({ t: 'log:clear' }),
};

export function onBroadcast(handler: (msg: BroadcastMessage) => void): () => void {
  const listener = (msg: BroadcastMessage) => {
    if (msg && typeof msg === 'object' && 't' in msg) handler(msg);
  };
  chrome.runtime.onMessage.addListener(listener);
  return () => chrome.runtime.onMessage.removeListener(listener);
}

/** Live view of {state, collections}: initial read plus storage.onChanged. */
export function useSnapshot(): Snapshot {
  const [snap, setSnap] = useState<Snapshot>({ state: DEFAULT_STATE, collections: {} });
  useEffect(() => {
    void send<Snapshot>({ t: 'snapshot' }).then((s) => s && setSnap(s));
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'local') return;
      setSnap((prev) => ({
        state: (changes[STORAGE_KEYS.state]?.newValue as IntervenceState | undefined) ?? prev.state,
        collections: (changes[STORAGE_KEYS.collections]?.newValue as CollectionsMap | undefined) ?? prev.collections,
      }));
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);
  return snap;
}

export function useSession(): { bridge: BridgeStatus; networkSync: NetworkSyncStatus } {
  const [bridge, setBridge] = useState<BridgeStatus>({ connected: false, at: 0 });
  const [networkSync, setNetworkSync] = useState<NetworkSyncStatus>({ applied: [], errors: {} });
  useEffect(() => {
    void chrome.storage.session.get([SESSION_KEYS.bridgeStatus, SESSION_KEYS.networkSync]).then((got) => {
      if (got[SESSION_KEYS.bridgeStatus]) setBridge(got[SESSION_KEYS.bridgeStatus] as BridgeStatus);
      if (got[SESSION_KEYS.networkSync]) setNetworkSync(got[SESSION_KEYS.networkSync] as NetworkSyncStatus);
    });
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area !== 'session') return;
      if (changes[SESSION_KEYS.bridgeStatus]) setBridge(changes[SESSION_KEYS.bridgeStatus]?.newValue as BridgeStatus);
      if (changes[SESSION_KEYS.networkSync]) setNetworkSync(changes[SESSION_KEYS.networkSync]?.newValue as NetworkSyncStatus);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);
  return { bridge, networkSync };
}

/** Id of the tab the side panel is attached to (the active tab in this window). */
export function useActiveTab(): { id?: number; url?: string } {
  const [tab, setTab] = useState<{ id?: number; url?: string }>({});
  useEffect(() => {
    const refresh = () => {
      void chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => {
        const next: { id?: number; url?: string } = {};
        if (t?.id !== undefined) next.id = t.id;
        if (t?.url) next.url = t.url;
        setTab(next);
      });
    };
    refresh();
    chrome.tabs.onActivated.addListener(refresh);
    const onUpdated = (_id: number, info: chrome.tabs.TabChangeInfo, t: chrome.tabs.Tab) => {
      if (t.active && info.url) refresh();
    };
    chrome.tabs.onUpdated.addListener(onUpdated);
    return () => {
      chrome.tabs.onActivated.removeListener(refresh);
      chrome.tabs.onUpdated.removeListener(onUpdated);
    };
  }, []);
  return tab;
}
