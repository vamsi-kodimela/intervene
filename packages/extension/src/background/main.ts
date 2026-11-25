import type { IntervenceState } from '@intervene/core';
import { STORAGE_KEYS } from '../shared/messages.js';
import { syncNetworkRules } from './dnr.js';
import { ensureHostConnection } from './host.js';
import { updateIcon } from './icon.js';
import { clearEntries } from './logdb.js';
import { installMessageHandlers } from './messages.js';
import { enqueue } from './queue.js';
import { readSnapshot } from './storage.js';

installMessageHandlers();

chrome.runtime.onInstalled.addListener(() => {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  void boot();
});

chrome.runtime.onStartup.addListener(() => {
  // The request log is session-scoped: a new browser session starts clean.
  void clearEntries();
  void boot();
});

chrome.alarms.create('intervene-host', { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'intervene-host') ensureHostConnection();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes[STORAGE_KEYS.state]) return;
  const next = changes[STORAGE_KEYS.state]?.newValue as IntervenceState | undefined;
  void updateIcon(next?.enabled ?? true);
});

async function boot(): Promise<void> {
  const { state } = await readSnapshot();
  await updateIcon(state.enabled);
  await enqueue(() => syncNetworkRules(state));
  ensureHostConnection();
}

// Every worker wake: make sure the host link is up and the icon reflects state.
void boot();
