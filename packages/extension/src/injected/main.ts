import { installFetch } from './fetch.js';
import { listen } from './state.js';
import { installXHR } from './xhr.js';

// Runs in the page's MAIN world at document_start, before any page script, so app-level fetch
// wrappers (auth SDKs, retry layers) wrap The Intervene's patched functions rather than the reverse.
(() => {
  const marker = '__intervene_installed__';
  const w = window as unknown as Record<string, unknown>;
  if (w[marker]) return;
  w[marker] = true;
  try {
    listen();
    installFetch();
    installXHR();
  } catch (err) {
    console.warn('[intervene] failed to install interception', err);
  }
})();
