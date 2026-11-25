import type { LogEntry, LogSummary } from './types.js';

export function summarize(entry: LogEntry): LogSummary {
  const { requestBody, responseBody, frames, ...rest } = entry;
  const out: LogSummary = rest;
  if (requestBody !== undefined) out.requestBodyBytes = requestBody.length;
  if (responseBody !== undefined) out.responseBodyBytes = responseBody.length;
  if (frames !== undefined) out.frameCount = frames.length;
  return out;
}

export interface LogFilter {
  /** Case-insensitive substring of URL. */
  search?: string;
  mocked?: boolean;
  method?: string;
  tabId?: number;
  status?: number | 'error' | '2xx' | '3xx' | '4xx' | '5xx';
  since?: number;
  source?: LogEntry['source'];
}

export function matchesFilter(e: LogEntry | LogSummary, f: LogFilter): boolean {
  if (f.search && !e.url.toLowerCase().includes(f.search.toLowerCase())) return false;
  if (f.mocked !== undefined && e.mocked !== f.mocked) return false;
  if (f.method && e.method.toUpperCase() !== f.method.toUpperCase()) return false;
  if (f.tabId !== undefined && e.tabId !== f.tabId) return false;
  if (f.since !== undefined && e.ts < f.since) return false;
  if (f.source && e.source !== f.source) return false;
  if (f.status !== undefined) {
    if (f.status === 'error') return e.error !== undefined;
    if (typeof f.status === 'number') return e.status === f.status;
    if (e.status === undefined) return false;
    const hundreds = Math.floor(e.status / 100);
    return `${hundreds}xx` === f.status;
  }
  return true;
}
