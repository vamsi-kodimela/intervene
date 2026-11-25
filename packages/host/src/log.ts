import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { logPath } from './paths.js';

let fileReady = false;

/** stdout is the native-messaging channel, so diagnostics go to stderr and a small log file. */
export function log(line: string): void {
  const msg = `${new Date().toISOString()} ${line}`;
  process.stderr.write(`[intervene-host] ${msg}\n`);
  try {
    if (!fileReady) {
      mkdirSync(dirname(logPath()), { recursive: true });
      writeFileSync(logPath(), '');
      fileReady = true;
    }
    appendFileSync(logPath(), msg + '\n');
  } catch {
    // logging must never take the host down
  }
}
