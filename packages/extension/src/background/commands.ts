import { applyCommand, CommandError, effectiveSettings, uid, type Snapshot } from '@intervene/core';
import type { CmdResponse } from '../shared/messages.js';
import { syncNetworkRules } from './dnr.js';
import { listEntries, getEntry, clearEntries } from './logdb.js';
import { enqueue } from './queue.js';
import { readNetworkSync, readSnapshot, writeSnapshot } from './storage.js';

const deps = { uid: (prefix: string) => uid(prefix), now: () => Date.now() };

/**
 * Run one command against a fresh snapshot inside the write queue. Shared by the side panel
 * and the MCP host so both see identical semantics.
 */
export function runCommand(name: string, params: unknown): Promise<CmdResponse> {
  return enqueue(async () => {
    try {
      // Log commands are not snapshot commands.
      if (name === 'list_requests') return { ok: true, result: await listRequests(params) };
      if (name === 'get_request') return { ok: true, result: await getRequest(params) };
      if (name === 'clear_requests') {
        await clearEntries();
        return { ok: true, result: { cleared: true } };
      }
      if (name === 'list_tabs') {
        const tabs = await chrome.tabs.query({});
        return {
          ok: true,
          result: tabs
            .filter((t) => t.id !== undefined && t.url && /^https?:/.test(t.url))
            .map((t) => ({ id: t.id, url: t.url, title: t.title ?? '', active: t.active, windowId: t.windowId })),
        };
      }
      const snapshot = await readSnapshot();
      const out = applyCommand(snapshot, name, params, deps);
      if (out.snapshot) await writeSnapshot(out.snapshot);
      let result = out.result;
      if (out.touchesNetwork && out.snapshot) await syncNetworkRules(out.snapshot.state);
      if (name === 'list_network_rules' && Array.isArray(result)) {
        const sync = await readNetworkSync();
        result = result.map((r: { id: string }) => (sync.errors[r.id] ? { ...r, error: sync.errors[r.id] } : r));
      }
      return { ok: true, result };
    } catch (err) {
      if (err instanceof CommandError) return { ok: false, error: { code: err.code, message: err.message } };
      return { ok: false, error: { code: 'INTERNAL', message: err instanceof Error ? err.message : String(err) } };
    }
  });
}

async function listRequests(params: unknown) {
  const p = (params ?? {}) as { limit?: number; before?: number; filter?: Record<string, unknown>; search?: string; mocked?: boolean; method?: string; tabId?: number; status?: unknown };
  const limit = Math.min(500, Math.max(1, Math.floor(typeof p.limit === 'number' ? p.limit : 50)));
  const filter = { ...(p.filter ?? {}) } as Record<string, unknown>;
  for (const k of ['search', 'mocked', 'method', 'tabId', 'status', 'since', 'source'] as const) if (p[k as keyof typeof p] !== undefined) filter[k] = p[k as keyof typeof p];
  return listEntries(filter, limit, p.before);
}

async function getRequest(params: unknown) {
  const p = (params ?? {}) as { id?: string };
  if (typeof p.id !== 'string') throw new CommandError('INVALID_PARAMS', 'id is required');
  const entry = await getEntry(p.id);
  if (!entry) throw new CommandError('NOT_FOUND', `no request with id ${p.id}`);
  return entry;
}

export async function currentSnapshot(): Promise<Snapshot & { settings: ReturnType<typeof effectiveSettings> }> {
  const snap = await readSnapshot();
  return { ...snap, settings: effectiveSettings(snap.state) };
}
