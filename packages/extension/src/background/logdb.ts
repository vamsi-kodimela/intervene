import { matchesFilter, summarize, type LogEntry, type LogFilter, type LogSummary, type WsFrame } from '@intervene/core';

/**
 * Request log in IndexedDB (storage.session's 10 MB quota cannot hold bodies). Session-scoped by
 * convention: cleared on browser startup. The service worker is the only writer.
 */
const DB_NAME = 'intervene-log';
const STORE = 'entries';
let dbPromise: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('ts', 'ts');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | Promise<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const store = t.objectStore(STORE);
        const out = fn(store);
        if (out instanceof IDBRequest) {
          out.onsuccess = () => resolve(out.result);
          out.onerror = () => reject(out.error);
        } else {
          out.then(resolve, reject);
        }
        t.onerror = () => reject(t.error);
      }),
  );
}

export async function addEntry(entry: LogEntry): Promise<void> {
  await tx('readwrite', (s) => s.put(entry));
}

export async function getEntry(id: string): Promise<LogEntry | undefined> {
  return tx('readonly', (s) => s.get(id) as IDBRequest<LogEntry | undefined>);
}

export async function appendFrames(id: string, frames: WsFrame[], close?: { code: number; reason: string }): Promise<LogEntry | undefined> {
  const existing = await getEntry(id);
  if (!existing) return undefined;
  const next: LogEntry = { ...existing, frames: [...(existing.frames ?? []), ...frames] };
  if (close) {
    next.status = close.code;
    next.statusText = close.reason;
    next.durationMs = Date.now() - existing.ts;
  }
  await addEntry(next);
  return next;
}

/** Newest first. `before` is a ts cursor for paging. */
export function listEntries(filter: LogFilter = {}, limit = 100, before?: number): Promise<LogSummary[]> {
  return tx(
    'readonly',
    (s) =>
      new Promise<LogSummary[]>((resolve, reject) => {
        const out: LogSummary[] = [];
        const range = before !== undefined ? IDBKeyRange.upperBound(before, true) : undefined;
        const req = s.index('ts').openCursor(range, 'prev');
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor || out.length >= limit) {
            resolve(out);
            return;
          }
          const entry = cursor.value as LogEntry;
          if (matchesFilter(entry, filter)) out.push(summarize(entry));
          cursor.continue();
        };
        req.onerror = () => reject(req.error);
      }),
  );
}

export async function countEntries(): Promise<number> {
  return tx('readonly', (s) => s.count());
}

export async function clearEntries(): Promise<void> {
  await tx('readwrite', (s) => s.clear());
}

/** Drop the oldest entries beyond `max`. */
export async function prune(max: number): Promise<number> {
  const total = await countEntries();
  const excess = total - max;
  if (excess <= 0) return 0;
  return tx(
    'readwrite',
    (s) =>
      new Promise<number>((resolve, reject) => {
        let removed = 0;
        const req = s.index('ts').openCursor(null, 'next');
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor || removed >= excess) {
            resolve(removed);
            return;
          }
          cursor.delete();
          removed++;
          cursor.continue();
        };
        req.onerror = () => reject(req.error);
      }),
  );
}
