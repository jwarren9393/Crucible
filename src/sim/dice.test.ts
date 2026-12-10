import { describe, expect, it } from 'vitest';
import { createRng } from './rng';
import {
  formatOutcomeLock,
  rollCheck,
  shouldAutoRoll,
} from './dice';

describe('dice engine', () => {
  it('is deterministic for the same seeded stream', () => {
    const a = rollCheck(createRng(42).fork('dice:t1'), {
      attribute: 'nerve',
      attributeScore: 7,
      difficulty: 5,
      actionLabel: 'bluff the detective',
    });
    const b = rollCheck(createRng(42).fork('dice:t1'), {
      attribute: 'nerve',
      attributeScore: 7,
      difficulty: 5,
      actionLabel: 'bluff the detective',
    });
    expect(a).toEqual(b);
    expect(['clean_success', 'success_at_cost', 'hard_failure']).toContain(
      a.tier,
    );
    expect(a.outcomeLock).toContain('OUTCOME LOCK');
  });

  it('diverges across different forks', () => {
    const a = rollCheck(createRng(99).fork('a'), {
      attribute: 'grit',
      attributeScore: 5,
    });
    const b = rollCheck(createRng(99).fork('b'), {
      attribute: 'grit',
      attributeScore: 5,
    });
    // Extremely unlikely to match roll+tier if streams differ; assert roll differs.
    expect(a.roll !== b.roll || a.tier !== b.tier).toBe(true);
  });

  it('respects resolution mode auto-roll policy', () => {
    expect(shouldAutoRoll('dice')).toBe(true);
    expect(shouldAutoRoll('narrative')).toBe(false);
    expect(shouldAutoRoll('hybrid')).toBe(false);
    expect(shouldAutoRoll('hybrid', { manualFate: true })).toBe(true);
  });

  it('formats outcome locks without euphemizing tier labels', () => {
    expect(formatOutcomeLock('hard_failure', 'kick the door')).toContain(
      'Hard Failure',
    );
    expect(formatOutcomeLock('success_at_cost', 'lie')).toContain(
      'Success at a Cost',
    );
  });
});
