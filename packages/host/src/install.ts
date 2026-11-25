import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_PORT, extensionId, HOST_NAME, home, hostJsPath, isWindows, manifestPath, tokenPath, wrapperPath } from './paths.js';

const WIN_KEYS = ['HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts', 'HKCU\\Software\\Chromium\\NativeMessagingHosts', 'HKCU\\Software\\Microsoft\\Edge\\NativeMessagingHosts', 'HKCU\\Software\\BraveSoftware\\Brave-Browser\\NativeMessagingHosts'];

function posixBrowserDirs(): string[] {
  const h = homedir();
  if (process.platform === 'darwin') {
    const base = join(h, 'Library', 'Application Support');
    return ['Google/Chrome', 'Google/Chrome Canary', 'Google/Chrome Beta', 'Chromium', 'Microsoft Edge', 'BraveSoftware/Brave-Browser'].map((d) => join(base, d));
  }
  const base = join(h, '.config');
  return ['google-chrome', 'google-chrome-beta', 'google-chrome-unstable', 'chromium', 'microsoft-edge', 'BraveSoftware/Brave-Browser'].map((d) => join(base, d));
}

export function ensureToken(): string {
  mkdirSync(home(), { recursive: true });
  if (existsSync(tokenPath())) {
    const t = readFileSync(tokenPath(), 'utf8').trim();
    if (t.length >= 32) return t;
  }
  const token = randomBytes(32).toString('hex');
  writeFileSync(tokenPath(), token + '\n', { mode: 0o600 });
  if (!isWindows) chmodSync(tokenPath(), 0o600);
  return token;
}

export function registerCommand(token: string, port = DEFAULT_PORT): string {
  return `claude mcp add --transport http intervene http://127.0.0.1:${port}/mcp --header "Authorization: Bearer ${token}"`;
}

export interface InstallResult {
  home: string;
  manifest: string;
  registered: string[];
  token: string;
  extensionId: string;
}

export function install(): InstallResult {
  const id = extensionId();
  if (!id) throw new Error('extension id unknown: build the host from the repo (it is pinned from packages/extension/key.json) or set INTERVENE_EXTENSION_ID');
  mkdirSync(home(), { recursive: true });
  const token = ensureToken();

  // The host bundle lives next to this CLI; copy it so the install survives npx cache cleanup.
  const src = resolve(dirname(fileURLToPath(import.meta.url)), 'host.js');
  if (!existsSync(src)) throw new Error(`host bundle not found at ${src}`);
  const tmp = hostJsPath() + '.tmp';
  copyFileSync(src, tmp);
  renameSync(tmp, hostJsPath());

  // Chrome spawns the host without the user's shell PATH, so pin the absolute Node path.
  if (isWindows) {
    writeFileSync(wrapperPath(), `@echo off\r\n"${process.execPath}" "${hostJsPath()}" %*\r\n`);
  } else {
    writeFileSync(wrapperPath(), `#!/bin/sh\nexec "${process.execPath}" "${hostJsPath()}" "$@"\n`);
    chmodSync(wrapperPath(), 0o755);
  }

  const manifest = {
    name: HOST_NAME,
    description: 'Intervene MCP host — serves http://127.0.0.1:7411/mcp while the extension runs',
    path: wrapperPath(),
    type: 'stdio',
    allowed_origins: [`chrome-extension://${id}/`],
  };
  writeFileSync(manifestPath(), JSON.stringify(manifest, null, 2) + '\n');

  const registered: string[] = [];
  if (isWindows) {
    for (const key of WIN_KEYS) {
      try {
        execFileSync('reg', ['add', `${key}\\${HOST_NAME}`, '/ve', '/t', 'REG_SZ', '/d', manifestPath(), '/f'], { stdio: 'ignore' });
        registered.push(`${key}\\${HOST_NAME}`);
      } catch {
        // key not writable; skip
      }
    }
  } else {
    for (const dir of posixBrowserDirs()) {
      if (!existsSync(dir)) continue;
      const target = join(dir, 'NativeMessagingHosts');
      mkdirSync(target, { recursive: true });
      const file = join(target, `${HOST_NAME}.json`);
      writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n');
      registered.push(file);
    }
  }
  return { home: home(), manifest: manifestPath(), registered, token, extensionId: id };
}

export function uninstall(purge: boolean): string[] {
  const removed: string[] = [];
  if (isWindows) {
    for (const key of WIN_KEYS) {
      try {
        execFileSync('reg', ['delete', `${key}\\${HOST_NAME}`, '/f'], { stdio: 'ignore' });
        removed.push(`${key}\\${HOST_NAME}`);
      } catch {
        // not present
      }
    }
  } else {
    for (const dir of posixBrowserDirs()) {
      const file = join(dir, 'NativeMessagingHosts', `${HOST_NAME}.json`);
      if (existsSync(file)) {
        rmSync(file);
        removed.push(file);
      }
    }
  }
  if (purge && existsSync(home())) {
    rmSync(home(), { recursive: true, force: true });
    removed.push(home());
  }
  return removed;
}

export async function status(): Promise<{ installed: boolean; manifest: string; endpoint?: string; health?: unknown }> {
  const installed = existsSync(manifestPath()) && existsSync(hostJsPath());
  for (let port = DEFAULT_PORT; port < DEFAULT_PORT + 10; port++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(500) });
      if (res.ok) {
        const health = (await res.json()) as { name?: string };
        if (health.name === 'intervene') return { installed, manifest: manifestPath(), endpoint: `http://127.0.0.1:${port}/mcp`, health };
      }
    } catch {
      // not listening
    }
  }
  return { installed, manifest: manifestPath() };
}
