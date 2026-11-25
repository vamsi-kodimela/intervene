import { describe, expect, it } from 'vitest';
import { applyPatches } from '../src/patch.js';

describe('applyPatches', () => {
  const doc = { a: { b: [1, 2, 3] }, keep: true };
  it('set creates intermediate objects and does not mutate the input', () => {
    const out = applyPatches(doc, [{ op: 'set', path: 'x.y.z', value: 1 }]) as Record<string, unknown>;
    expect(out).toEqual({ a: { b: [1, 2, 3] }, keep: true, x: { y: { z: 1 } } });
    expect(doc).toEqual({ a: { b: [1, 2, 3] }, keep: true });
  });
  it('array index set and remove', () => {
    expect(applyPatches(doc, [{ op: 'set', path: 'a.b.1', value: 'two' }])).toEqual({ a: { b: [1, 'two', 3] }, keep: true });
    expect(applyPatches(doc, [{ op: 'remove', path: 'a.b.0' }])).toEqual({ a: { b: [2, 3] }, keep: true });
  });
  it('merge and append', () => {
    expect(applyPatches(doc, [{ op: 'merge', path: 'a', value: { c: 1 } }])).toEqual({ a: { b: [1, 2, 3], c: 1 }, keep: true });
    expect(applyPatches(doc, [{ op: 'append', path: 'a.b', value: 4 }])).toEqual({ a: { b: [1, 2, 3, 4] }, keep: true });
    expect(applyPatches(doc, [{ op: 'append', path: 'new', value: 4 }])).toEqual({ ...doc, new: [4] });
  });
  it('root operations', () => {
    expect(applyPatches(doc, [{ op: 'set', path: '', value: [] }])).toEqual([]);
    expect(applyPatches([1], [{ op: 'append', path: '$', value: 2 }])).toEqual([1, 2]);
    expect(applyPatches(doc, [{ op: 'merge', path: '$', value: { z: 0 } }])).toEqual({ ...doc, z: 0 });
  });
  it('misfit ops are skipped', () => {
    expect(applyPatches(doc, [{ op: 'append', path: 'keep', value: 1 }])).toEqual(doc);
    expect(applyPatches(doc, [{ op: 'remove', path: 'nope.deeper' }])).toEqual(doc);
    expect(applyPatches('str', [{ op: 'set', path: 'a', value: 1 }])).toEqual({ a: 1 });
  });
});
