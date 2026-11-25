import type { SequenceRule, SequenceStep } from './types.js';

/**
 * `count` = number of previous hits on this rule in this document.
 * Past the last step: loop it when loopLast, else null (exhausted, fall through).
 */
export function nextStep(sequence: SequenceRule['sequence'], count: number): SequenceStep | null {
  const steps = sequence.steps;
  if (steps.length === 0) return null;
  if (count < steps.length) return steps[count] ?? null;
  return sequence.loopLast ? (steps[steps.length - 1] ?? null) : null;
}
