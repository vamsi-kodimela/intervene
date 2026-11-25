import { DEFAULT_STATE, type CollectionsMap, type IntervenceState } from '@intervene/core';
import { PAGE_SOURCE, STORAGE_KEYS, type PageMessage, type RuntimeMessage } from '../shared/messages.js';

// ISOLATED-world bridge: mirrors storage into the page and relays page events to the service
// worker. Holds no state of its own.

function postState(state: IntervenceState, collections: CollectionsMap): void {
  const msg: PageMessage = { source: PAGE_SOURCE, t: 'state', state, collections };
  window.postMessage(msg, '*');
}

async function pushCurrent(): Promise<void> {
  try {
    const got = await chrome.storage.local.get([STORAGE_KEYS.state, STORAGE_KEYS.collections]);
    postState((got[STORAGE_KEYS.state] as IntervenceState | undefined) ?? DEFAULT_STATE, (got[STORAGE_KEYS.collections] as CollectionsMap | undefined) ?? {});
  } catch {
    // Extension context invalidated (reload). The page falls back to passthrough after the hold.
  }
}

function send(msg: RuntimeMessage): void {
  try {
    void chrome.runtime.sendMessage(msg).catch(() => undefined);
  } catch {
    // ignore: extension reloaded
  }
}

window.addEventListener('message', (ev: MessageEvent<PageMessage>) => {
  if (ev.source !== window) return;
  const data = ev.data;
  if (!data || typeof data !== 'object' || data.source !== PAGE_SOURCE) return;
  switch (data.t) {
    case 'hello':
      void pushCurrent();
      break;
    case 'log':
      send({ t: 'log', entry: data.entry });
      break;
    case 'log:frames':
      send(data.close ? { t: 'log:frames', id: data.id, frames: data.frames, close: data.close } : { t: 'log:frames', id: data.id, frames: data.frames });
      break;
    case 'coll-op':
      send({ t: 'coll-op', ruleId: data.ruleId, op: data.op });
      break;
    default:
      break;
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes[STORAGE_KEYS.state] || changes[STORAGE_KEYS.collections]) void pushCurrent();
});

void pushCurrent();
