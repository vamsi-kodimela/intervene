import type { JsonPatch } from './types.js';

/**
 * Apply JSON patches to a parsed body. Paths are dot-separated; array indices are numeric
 * segments. `set` creates intermediate objects. Operations on paths that do not fit the
 * data (e.g. `append` on a non-array) are skipped, never thrown.
 */
export function applyPatches(root: unknown, patches: JsonPatch[]): unknown {
  let out = root;
  for (const p of patches) out = applyPatch(out, p);
  return out;
}

function splitPath(path: string): string[] {
  const trimmed = path.trim();
  if (trimmed === '' || trimmed === '$') return [];
  return trimmed.replace(/^\$\.?/, '').split('.').filter((s) => s !== '');
}

function applyPatch(root: unknown, patch: JsonPatch): unknown {
  const segs = splitPath(patch.path);
  if (segs.length === 0) {
    // whole-document operations
    switch (patch.op) {
      case 'set':
        return patch.value;
      case 'remove':
        return undefined;
      case 'merge':
        return isObject(root) ? { ...root, ...patch.value } : { ...patch.value };
      case 'append':
        return Array.isArray(root) ? [...root, patch.value] : root;
    }
  }
  const parentPath = segs.slice(0, -1);
  const last = segs[segs.length - 1] as string;
  const copy = cloneAlong(root, parentPath, patch.op === 'set');
  if (copy === undefined) return root;
  const parent = getAt(copy.root, parentPath);
  if (!isObject(parent) && !Array.isArray(parent)) return root;
  const key: string | number = Array.isArray(parent) ? Number(last) : last;
  if (Array.isArray(parent) && !Number.isInteger(key)) return root;
  const target = (parent as Record<string | number, unknown>)[key];
  switch (patch.op) {
    case 'set':
      (parent as Record<string | number, unknown>)[key] = patch.value;
      break;
    case 'remove':
      if (Array.isArray(parent)) parent.splice(key as number, 1);
      else delete (parent as Record<string, unknown>)[key as string];
      break;
    case 'merge':
      (parent as Record<string | number, unknown>)[key] = isObject(target) ? { ...target, ...patch.value } : { ...patch.value };
      break;
    case 'append':
      if (Array.isArray(target)) (parent as Record<string | number, unknown>)[key] = [...target, patch.value];
      else if (target === undefined) (parent as Record<string | number, unknown>)[key] = [patch.value];
      break;
  }
  return copy.root;
}

/** Shallow-clone every container along `path` so the original is never mutated. */
function cloneAlong(root: unknown, path: string[], create: boolean): { root: unknown } | undefined {
  let newRoot: unknown = cloneContainer(root);
  if (newRoot === undefined) {
    if (!create) return undefined;
    newRoot = {};
  }
  let cur = newRoot as Record<string | number, unknown>;
  for (const seg of path) {
    const key: string | number = Array.isArray(cur) ? Number(seg) : seg;
    let next = cloneContainer(cur[key]);
    if (next === undefined) {
      if (!create) return undefined;
      next = {};
    }
    cur[key] = next;
    cur = next as Record<string | number, unknown>;
  }
  return { root: newRoot };
}

function cloneContainer(v: unknown): unknown {
  if (Array.isArray(v)) return [...v];
  if (isObject(v)) return { ...v };
  return undefined;
}

function getAt(root: unknown, path: string[]): unknown {
  let cur: unknown = root;
  for (const seg of path) {
    if (cur === null || cur === undefined) return undefined;
    cur = (cur as Record<string | number, unknown>)[Array.isArray(cur) ? Number(seg) : seg];
  }
  return cur;
}

export function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
