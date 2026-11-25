import type { CollOp, CollectionsMap, IntervenceState, LogEntry, LogFilter, LogSummary, WsFrame } from '@intervene/core';

export const PAGE_SOURCE = 'intervene';

/** window.postMessage traffic between the injected script (MAIN) and the bridge (ISOLATED). */
export type PageMessage =
  | { source: typeof PAGE_SOURCE; t: 'state'; state: IntervenceState; collections: CollectionsMap }
  | { source: typeof PAGE_SOURCE; t: 'log'; entry: LogEntry }
  | { source: typeof PAGE_SOURCE; t: 'log:frames'; id: string; frames: WsFrame[]; close?: { code: number; reason: string } }
  | { source: typeof PAGE_SOURCE; t: 'coll-op'; ruleId: string; op: CollOp }
  | { source: typeof PAGE_SOURCE; t: 'hello' };

/** chrome.runtime messages into the service worker. */
export type RuntimeMessage =
  | { t: 'log'; entry: LogEntry }
  | { t: 'log:frames'; id: string; frames: WsFrame[]; close?: { code: number; reason: string } }
  | { t: 'coll-op'; ruleId: string; op: CollOp }
  | { t: 'cmd'; name: string; params?: unknown }
  | { t: 'log:list'; filter?: LogFilter; limit?: number; before?: number }
  | { t: 'log:get'; id: string }
  | { t: 'log:clear' }
  | { t: 'host:retry' }
  | { t: 'snapshot' };

/** Broadcasts from the service worker to extension pages. */
export type BroadcastMessage = { t: 'log:new'; entry: LogSummary } | { t: 'log:cleared' } | { t: 'log:updated'; entry: LogSummary };

export type CmdResponse = { ok: true; result: unknown } | { ok: false; error: { code: string; message: string } };

export interface BridgeStatus {
  connected: boolean;
  at: number;
  port?: number;
  token?: string;
}

export interface NetworkSyncStatus {
  applied: string[];
  errors: Record<string, string>;
}

export const STORAGE_KEYS = {
  state: 'state',
  collections: 'collections',
} as const;

export const SESSION_KEYS = {
  bridgeStatus: 'bridgeStatus',
  networkSync: 'networkSync',
} as const;
