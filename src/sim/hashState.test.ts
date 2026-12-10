import { describe, expect, it } from 'vitest';
import { asPackId, asWorldId } from './ids';
import {
  canonicalStringify,
  cloneWorldState,
  hashWorldState,
} from './hashState';
import type { WorldState } from './types';

function emptyWorld(seed = 1): WorldState {
  return {
    id: asWorldId('world_test'),
    config: {
      packId: asPackId('modern-metro'),
      seed,
      name: 'Test City',
      scale: 'compact',
      pressures: {
        institutionalCorruption: 40,
        factionVolatility: 50,
        violenceCeiling: 40,
        rumorVelocity: 55,
      },
      resolutionMode: 'hybrid',
      bakeYears: 3,
    },
    time: { day: 0, segment: 0, tick: 0 },
    nodes: {},
    routes: {},
    venues: {},
    factions: {},
    agendas: {},
    actors: {},
    ties: {},
    rumors: {},
    publicWire: [],
    chronicle: [],
  };
}

describe('hashState', () => {
  it('canonicalStringify sorts object keys', () => {
    expect(canonicalStringify({ b: 1, a: 2 })).toBe('{"a":2,"b":1}');
  });

  it('hashWorldState is stable for identical worlds', () => {
    const a = emptyWorld(42);
    const b = emptyWorld(42);
    expect(hashWorldState(a)).toBe(hashWorldState(b));
  });

  it('hashWorldState changes when seed changes', () => {
    expect(hashWorldState(emptyWorld(1))).not.toBe(hashWorldState(emptyWorld(2)));
  });

  it('cloneWorldState is JSON-serializable and deep', () => {
    const original = emptyWorld(9);
    original.chronicle.push({
      id: 'evt_1' as WorldState['chronicle'][number]['id'],
      timestamp: { day: 1, segment: 2, tick: 6 },
      nodeId: null,
      actorIds: [],
      factionIds: [],
      eventType: 'test',
      visibility: 'public',
      summary: 'hello',
      causedByEventId: null,
    });
    const cloned = cloneWorldState(original);
    expect(cloned).toEqual(original);
    expect(cloned).not.toBe(original);
    expect(cloned.chronicle).not.toBe(original.chronicle);
    expect(() => JSON.stringify(cloned)).not.toThrow();
  });
});
