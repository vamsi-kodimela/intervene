import { effectiveSettings, lowerKeys, type RequestInfo } from '@intervene/core';
import { absoluteUrl, applyEffects, applyModify, bodyToText, decide, finishLog, isTextLike, mockHeaders, NativeXHR, sleep, startLog, wantRequestBody } from './common.js';
import { statusTextFor } from './fetch.js';
import { engineContext, getState } from './state.js';

interface Presented {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: string | null;
}

/**
 * Subclass of the native XMLHttpRequest. Passthrough requests run on the native machinery
 * (with logging hooks); mocked and modified requests never call the native send and instead
 * present a synthetic response through own-property overrides and dispatched events.
 */
export function installXHR(): void {
  class IntervenedXHR extends NativeXHR {
    private _method = 'GET';
    private _url = '';
    private _async = true;
    private _headers: Record<string, string> = {};
    private _aborted = false;
    private _presenting = false;
    private _draft: ReturnType<typeof startLog> | undefined;
    private _sent = false;
    private _timer: ReturnType<typeof setTimeout> | undefined;

    override open(method: string, url: string | URL, async?: boolean, username?: string | null, password?: string | null): void {
      this._method = String(method).toUpperCase();
      this._url = absoluteUrl(url instanceof URL ? url.href : String(url));
      this._async = async !== false;
      this._headers = {};
      this._aborted = false;
      this._presenting = false;
      this._sent = false;
      if (arguments.length <= 2) super.open(method, url);
      else super.open(method, url, async !== false, username ?? null, password ?? null);
    }

    override setRequestHeader(name: string, value: string): void {
      this._headers[name] = this._headers[name] ? `${this._headers[name]}, ${value}` : value;
      super.setRequestHeader(name, value);
    }

    override send(body?: Document | XMLHttpRequestBodyInit | null): void {
      if (!this._async || this._sent) {
        super.send(body);
        return;
      }
      this._sent = true;
      const info: RequestInfo = { method: this._method, url: this._url, headers: { ...this._headers } };
      if (wantRequestBody(this._method)) {
        const text = body instanceof Document ? new XMLSerializer().serializeToString(body) : bodyToText(body);
        if (text !== undefined) info.bodyText = text;
      }
      this._draft = startLog('xhr', info);
      void this._run(info, body);
    }

    override abort(): void {
      this._aborted = true;
      if (this._timer) clearTimeout(this._timer);
      if (this._presenting) {
        this._define({ readyState: NativeXHR.DONE, status: 0, statusText: '', response: '', responseText: '' });
        this._fire('readystatechange');
        this._fire('abort');
        this._fire('loadend');
        return;
      }
      super.abort();
    }

    private async _run(info: RequestInfo, body: Document | XMLHttpRequestBodyInit | null | undefined): Promise<void> {
      const draft = this._draft;
      if (!draft) return;
      const { hit, networkRuleIds } = await decide(info);
      if (this._aborted) return;

      if (hit?.mode === 'mock') {
        applyEffects(hit);
        const headers = mockHeaders(info, hit.headers);
        finishLog(draft, { status: hit.status, responseHeaders: headers, responseBody: hit.body, hit, networkRuleIds });
        this._present({ status: hit.status, statusText: statusTextFor(hit.status), headers, body: hit.body }, hit.delayMs);
        return;
      }

      if (hit?.mode === 'modify' && (this.responseType === '' || this.responseType === 'text' || this.responseType === 'json')) {
        // Real request on an inner native XHR, then present the altered result.
        const inner = new NativeXHR();
        inner.open(info.method, info.url, true);
        inner.withCredentials = this.withCredentials;
        inner.timeout = this.timeout;
        for (const [k, v] of Object.entries(info.headers)) inner.setRequestHeader(k, v);
        inner.onerror = () => {
          finishLog(draft, { error: 'network error', networkRuleIds });
          this._presentError('error');
        };
        inner.ontimeout = () => {
          finishLog(draft, { error: 'timeout', networkRuleIds });
          this._presentError('timeout');
        };
        inner.onload = () => {
          const realHeaders = parseRawHeaders(inner.getAllResponseHeaders());
          const modified = applyModify(hit.rule, info, { status: inner.status, statusText: inner.statusText, headers: realHeaders, bodyText: inner.responseText }, engineContext);
          const headers = mockHeaders(info, modified.headers);
          finishLog(draft, { status: modified.status, responseHeaders: headers, responseBody: modified.body, hit, networkRuleIds });
          this._present({ status: modified.status, statusText: statusTextFor(modified.status), headers, body: modified.body }, hit.delayMs);
        };
        inner.send(body as XMLHttpRequestBodyInit | null | undefined);
        return;
      }

      // Passthrough with logging.
      const settings = effectiveSettings(getState());
      this.addEventListener('loadend', () => {
        if (this.status === 0) {
          finishLog(draft, { error: this._aborted ? 'aborted' : 'network error', networkRuleIds });
          return;
        }
        const headers = parseRawHeaders(this.getAllResponseHeaders());
        let text: string | null | undefined;
        if (settings.logBodies) {
          const ct = headers['content-type'];
          if (this.responseType === '' || this.responseType === 'text') text = isTextLike(ct, info.url) ? this.responseText : `[binary ${ct ?? 'unknown'}]`;
          else if (this.responseType === 'json') text = JSON.stringify(this.response);
          else text = `[${this.responseType}]`;
        }
        finishLog(draft, { status: this.status, statusText: this.statusText, responseHeaders: headers, responseBody: text, networkRuleIds });
      });
      super.send(body);
    }

    private _define(props: Record<string, unknown>): void {
      for (const [k, v] of Object.entries(props)) Object.defineProperty(this, k, { configurable: true, enumerable: true, writable: false, value: v });
    }

    private _fire(type: string, init?: ProgressEventInit): void {
      this.dispatchEvent(type === 'readystatechange' ? new Event(type) : new ProgressEvent(type, init));
    }

    private _present(p: Presented, delayMs: number): void {
      this._presenting = true;
      const go = async () => {
        if (this._aborted) return;
        const headers = lowerKeys(p.headers);
        const bodyText = p.body ?? '';
        const response = this._coerce(bodyText);
        this._define({
          responseURL: this._url,
          getAllResponseHeaders: () =>
            Object.entries(headers)
              .map(([k, v]) => `${k}: ${v}\r\n`)
              .join(''),
          getResponseHeader: (name: string) => headers[name.toLowerCase()] ?? null,
        });
        this._define({ readyState: NativeXHR.HEADERS_RECEIVED, status: p.status, statusText: p.statusText });
        this._fire('readystatechange');
        this._fire('loadstart', { lengthComputable: false });
        this._define({ readyState: NativeXHR.LOADING });
        this._fire('readystatechange');
        this._define({ readyState: NativeXHR.DONE, response, responseText: this.responseType === '' || this.responseType === 'text' ? bodyText : undefined, responseXML: null });
        this._fire('readystatechange');
        this._fire('progress', { lengthComputable: true, loaded: bodyText.length, total: bodyText.length });
        this._fire('load', { lengthComputable: true, loaded: bodyText.length, total: bodyText.length });
        this._fire('loadend', { lengthComputable: true, loaded: bodyText.length, total: bodyText.length });
      };
      if (delayMs > 0) this._timer = setTimeout(() => void go(), delayMs);
      else void sleep(0).then(go);
    }

    private _presentError(kind: 'error' | 'timeout'): void {
      this._presenting = true;
      this._define({ readyState: NativeXHR.DONE, status: 0, statusText: '', response: '', responseText: '' });
      this._fire('readystatechange');
      this._fire(kind);
      this._fire('loadend');
    }

    private _coerce(text: string): unknown {
      switch (this.responseType) {
        case 'json':
          try {
            return JSON.parse(text);
          } catch {
            return null;
          }
        case 'arraybuffer':
          return new TextEncoder().encode(text).buffer;
        case 'blob':
          return new Blob([text]);
        case 'document':
          return null;
        default:
          return text;
      }
    }
  }
  Object.defineProperty(IntervenedXHR, 'name', { value: 'XMLHttpRequest' });
  window.XMLHttpRequest = IntervenedXHR as unknown as typeof XMLHttpRequest;
}

function parseRawHeaders(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i === -1) continue;
    const k = line.slice(0, i).trim().toLowerCase();
    const v = line.slice(i + 1).trim();
    if (k) out[k] = out[k] ? `${out[k]}, ${v}` : v;
  }
  return out;
}
