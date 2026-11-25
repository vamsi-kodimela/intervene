import { applyCollOp, DEFAULT_STATE, parseSeedItems, type CollOp, type CollectionsMap, type EngineContext, type IntervenceState, type Item, uid } from '@intervene/core';
import { PAGE_SOURCE, type PageMessage } from '../shared/messages.js';

/** Requests arriving before the first state message wait at most this long. */
const HOLD_MS = 1200;

let state: IntervenceState = DEFAULT_STATE;
let collections: CollectionsMap = {};
let ready = false;
let bridgeUp = false;
const waiters: (() => void)[] = [];
const outbox: PageMessage[] = [];
const seqCounts = new Map<string, number>();

export function getState(): IntervenceState {
  return state;
}

export function whenReady(): Promise<void> {
  if (ready) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(done, HOLD_MS);
    function done() {
      clearTimeout(timer);
      resolve();
    }
    waiters.push(done);
  });
}

function markReady(): void {
  ready = true;
  for (const w of waiters.splice(0)) w();
}

export function post(msg: PageMessage): void {
  if (!bridgeUp) {
    outbox.push(msg);
    return;
  }
  window.postMessage(msg, '*');
}

export function listen(): void {
  window.addEventListener('message', (ev: MessageEvent<PageMessage>) => {
    if (ev.source !== window) return;
    const data = ev.data;
    if (!data || typeof data !== 'object' || data.source !== PAGE_SOURCE) return;
    if (data.t === 'state') {
      state = data.state ?? DEFAULT_STATE;
      collections = data.collections ?? {};
      if (!bridgeUp) {
        bridgeUp = true;
        for (const m of outbox.splice(0)) window.postMessage(m, '*');
      }
      markReady();
    }
  });
  // In case the bridge already posted before we attached (unlikely but cheap to handle).
  window.postMessage({ source: PAGE_SOURCE, t: 'hello' } satisfies PageMessage, '*');
}

export const engineContext: EngineContext = {
  getItems(ruleId) {
    return collections[ruleId];
  },
  getSeqCount(ruleId) {
    return seqCounts.get(ruleId) ?? 0;
  },
  genId(prefix) {
    return uid(prefix, 10);
  },
  now: () => Date.now(),
  random: () => Math.random(),
};

export function advanceSequence(ruleId: string): void {
  seqCounts.set(ruleId, (seqCounts.get(ruleId) ?? 0) + 1);
}

/** Apply a collection op optimistically so a follow-up read in this page is fresh, then forward it. */
export function applyCollectionOp(ruleId: string, op: CollOp): void {
  const rule = state.rules.find((r) => r.id === ruleId);
  if (rule?.kind === 'collection') {
    const idField = rule.collection.idField ?? 'id';
    const base: Item[] = collections[ruleId] ?? parseSeedItems(rule.collection);
    if (op.type === 'reset') delete collections[ruleId];
    else collections = { ...collections, [ruleId]: applyCollOp(base, op, idField) };
  }
  post({ source: PAGE_SOURCE, t: 'coll-op', ruleId, op });
}
