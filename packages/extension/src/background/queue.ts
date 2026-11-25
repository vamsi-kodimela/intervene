/**
 * One serialised promise chain for every storage write in the worker. A task already inside
 * the queue must call other queued work directly, never re-enqueue (deadlock).
 */
let chain: Promise<unknown> = Promise.resolve();

export function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = chain.then(task, task);
  chain = run.catch(() => undefined);
  return run;
}
