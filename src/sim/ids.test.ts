import { describe, expect, it, beforeEach } from 'vitest';
import {
  makeActorId,
  makeNodeId,
  resetIdCounters,
  asFactionId,
} from './ids';

describe('ids', () => {
  beforeEach(() => {
    resetIdCounters(0);
  });

  it('makeId helpers increment deterministically', () => {
    expect(makeNodeId()).toBe('node_1');
    expect(makeNodeId('a')).toBe('node_a_2');
    expect(makeActorId()).toBe('actor_3');
  });

  it('brand casts preserve string value', () => {
    expect(asFactionId('faction_x')).toBe('faction_x');
  });
});
