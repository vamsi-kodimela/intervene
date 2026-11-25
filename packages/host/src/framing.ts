import type { Readable, Writable } from 'node:stream';

/** Chrome native messaging: 4-byte little-endian length, then UTF-8 JSON. 1 MB cap per frame. */
export const MAX_FRAME = 1024 * 1024;

export function readFrames(stream: Readable, onMessage: (msg: unknown) => void): void {
  let buf: Buffer = Buffer.alloc(0);
  stream.on('data', (chunk: Buffer) => {
    buf = buf.length === 0 ? chunk : Buffer.concat([buf, chunk]);
    while (buf.length >= 4) {
      const len = buf.readUInt32LE(0);
      if (buf.length < 4 + len) break;
      const json = buf.subarray(4, 4 + len).toString('utf8');
      buf = buf.subarray(4 + len);
      try {
        onMessage(JSON.parse(json));
      } catch {
        // malformed frame: ignore
      }
    }
  });
}

export function writeFrame(stream: Writable, msg: unknown): void {
  const json = Buffer.from(JSON.stringify(msg), 'utf8');
  if (json.length > MAX_FRAME) throw new Error(`message of ${json.length} bytes exceeds the 1 MB native messaging limit`);
  const len = Buffer.alloc(4);
  len.writeUInt32LE(json.length, 0);
  stream.write(Buffer.concat([len, json]));
}
