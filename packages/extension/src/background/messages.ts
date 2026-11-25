import { applyCollOp, effectiveSettings, parseSeedItems, summarize, type LogEntry } from '@intervene/core';
import type { BroadcastMessage, CmdResponse, RuntimeMessage } from '../shared/messages.js';
import { runCommand } from './commands.js';
import { ensureHostConnection } from './host.js';
import { addEntry, appendFrames, clearEntries, getEntry, listEntries, prune } from './logdb.js';
import { enqueue } from './queue.js';
import { readSnapshot, writeCollections } from './storage.js';

let pendingPrune = false;

export function broadcast(msg: BroadcastMessage): void {
  void chrome.runtime.sendMessage(msg).catch(() => undefined); // no listener when the panel is closed
}

function fromExtensionPage(sender: chrome.runtime.MessageSender): boolean {
  return sender.id === chrome.runtime.id && typeof sender.url === 'string' && sender.url.startsWith(`chrome-extension://${chrome.runtime.id}/`);
}

export function installMessageHandlers(): void {
  chrome.runtime.onMessage.addListener((raw: RuntimeMessage, sender, sendResponse) => {
    const reply = (p: Promise<unknown>) => {
      p.then(sendResponse, (err) => sendResponse({ ok: false, error: { code: 'INTERNAL', message: err instanceof Error ? err.message : String(err) } } satisfies CmdResponse));
      return true;
    };
    switch (raw.t) {
      case 'log': {
        if (sender.id !== chrome.runtime.id) return false;
        const entry: LogEntry = { ...raw.entry };
        if (sender.tab?.id !== undefined) entry.tabId = sender.tab.id;
        if (sender.url) entry.pageUrl = sender.url;
        void recordEntry(entry);
        return false;
      }
      case 'log:frames': {
        if (sender.id !== chrome.runtime.id) return false;
        void appendFrames(raw.id, raw.frames, raw.close).then((e) => e && broadcast({ t: 'log:updated', entry: summarize(e) }));
        return false;
      }
      case 'coll-op': {
        if (sender.id !== chrome.runtime.id) return false;
        void enqueue(async () => {
          const { state, collections } = await readSnapshot();
          const rule = state.rules.find((r) => r.id === raw.ruleId);
          if (!rule || rule.kind !== 'collection') return;
          const next = { ...collections };
          if (raw.op.type === 'reset') delete next[raw.ruleId];
          else next[raw.ruleId] = applyCollOp(collections[raw.ruleId] ?? parseSeedItems(rule.collection), raw.op, rule.collection.idField ?? 'id');
          await writeCollections(next);
        });
        return false;
      }
      case 'cmd':
        if (!fromExtensionPage(sender)) {
          sendResponse({ ok: false, error: { code: 'FORBIDDEN', message: 'commands are accepted from extension pages only' } } satisfies CmdResponse);
          return false;
        }
        return reply(runCommand(raw.name, raw.params));
      case 'log:list':
        if (!fromExtensionPage(sender)) return false;
        return reply(listEntries(raw.filter ?? {}, raw.limit ?? 200, raw.before));
      case 'log:get':
        if (!fromExtensionPage(sender)) return false;
        return reply(getEntry(raw.id));
      case 'log:clear':
        if (!fromExtensionPage(sender)) return false;
        return reply(
          clearEntries().then(() => {
            broadcast({ t: 'log:cleared' });
            return { ok: true };
          }),
        );
      case 'host:retry':
        if (!fromExtensionPage(sender)) return false;
        ensureHostConnection();
        sendResponse({ ok: true });
        return false;
      case 'snapshot':
        if (!fromExtensionPage(sender)) return false;
        return reply(readSnapshot());
      default:
        return false;
    }
  });
}

async function recordEntry(entry: LogEntry): Promise<void> {
  try {
    await addEntry(entry);
    broadcast({ t: 'log:new', entry: summarize(entry) });
    if (!pendingPrune) {
      pendingPrune = true;
      setTimeout(async () => {
        pendingPrune = false;
        const { state } = await readSnapshot();
        await prune(effectiveSettings(state).maxLogEntries).catch(() => 0);
      }, 5000);
    }
  } catch (err) {
    console.warn('[intervene] failed to record log entry', err);
  }
}
