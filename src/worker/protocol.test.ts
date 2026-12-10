import { beforeEach, describe, expect, it } from 'vitest';
import modernMetro from '../packs/modern-metro.json';
import { asPackId } from '../sim/ids';
import { hashWorldState } from '../sim/hashState';
import type { WorldConfig } from '../sim/types';
import {
  __resetWorkerForTests,
  handleSimWorkerMessage,
} from './simWorker';

const baseConfig: WorldConfig = {
  packId: asPackId('modern-metro'),
  seed: 7,
  name: 'Ash Harbor',
  scale: 'compact',
  pressures: {
    institutionalCorruption: 50,
    factionVolatility: 70,
    violenceCeiling: 50,
    rumorVelocity: 50,
  },
  resolutionMode: 'dice',
  bakeYears: 3,
};

describe('simWorker protocol', () => {
  beforeEach(() => {
    __resetWorkerForTests();
  });

  it('LOAD_PACK → GENESIS → SNAPSHOT returns state + matching hash', () => {
    const [loaded] = handleSimWorkerMessage({
      type: 'LOAD_PACK',
      id: '1',
      pack: modernMetro,
    });
    expect(loaded?.type).toBe('LOAD_PACK_RESULT');

    const [gen] = handleSimWorkerMessage({
      type: 'GENESIS',
      id: '2',
      config: baseConfig,
    });
    expect(gen?.type).toBe('GENESIS_RESULT');
    if (gen?.type !== 'GENESIS_RESULT') return;

    expect(hashWorldState(gen.state)).toBe(gen.hash);
    expect(Object.keys(gen.state.factions)).toHaveLength(6);

    const [snap] = handleSimWorkerMessage({ type: 'SNAPSHOT', id: '3' });
    expect(snap?.type).toBe('SNAPSHOT_RESULT');
    if (snap?.type === 'SNAPSHOT_RESULT') {
      expect(snap.hash).toBe(gen.hash);
      expect(JSON.parse(JSON.stringify(snap.state))).toEqual(snap.state);
    }
  });

  it('TICK and GET_CITY_BRIEF operate on the live world', () => {
    handleSimWorkerMessage({ type: 'LOAD_PACK', id: '1', pack: modernMetro });
    handleSimWorkerMessage({ type: 'GENESIS', id: '2', config: baseConfig });

    const [tick] = handleSimWorkerMessage({
      type: 'TICK',
      id: '3',
      segments: 4,
    });
    expect(tick?.type).toBe('TICK_RESULT');
    if (tick?.type === 'TICK_RESULT') {
      expect(tick.state.time.day).toBe(1);
      expect(tick.state.time.segment).toBe(0);
    }

    const [brief] = handleSimWorkerMessage({ type: 'GET_CITY_BRIEF', id: '4' });
    expect(brief?.type).toBe('CITY_BRIEF_RESULT');
    if (brief?.type === 'CITY_BRIEF_RESULT') {
      expect(brief.brief.worldName).toBe('Ash Harbor');
    }
  });

  it('BAKE emits progress then BAKE_RESULT', () => {
    handleSimWorkerMessage({ type: 'LOAD_PACK', id: '1', pack: modernMetro });
    handleSimWorkerMessage({
      type: 'GENESIS',
      id: '2',
      config: { ...baseConfig, seed: 99 },
    });

    const out = handleSimWorkerMessage({ type: 'BAKE', id: '3', years: 1 });
    const progress = out.filter((m) => m.type === 'BAKE_PROGRESS');
    const result = out.find((m) => m.type === 'BAKE_RESULT');
    expect(progress.length).toBe(1);
    expect(result?.type).toBe('BAKE_RESULT');
    if (result?.type === 'BAKE_RESULT') {
      expect(result.state.time.day).toBe(365);
      expect(result.hash).toBe(hashWorldState(result.state));
    }
  });

  it('LOAD_STATE restores a tweaked snapshot into the worker', () => {
    handleSimWorkerMessage({ type: 'LOAD_PACK', id: '1', pack: modernMetro });
    const [gen] = handleSimWorkerMessage({
      type: 'GENESIS',
      id: '2',
      config: baseConfig,
    });
    expect(gen?.type).toBe('GENESIS_RESULT');
    if (gen?.type !== 'GENESIS_RESULT') return;

    const tweaked = structuredClone(gen.state);
    const firstNodeId = Object.keys(tweaked.nodes)[0]!;
    tweaked.nodes[firstNodeId] = {
      ...tweaked.nodes[firstNodeId]!,
      name: 'Renamed District',
    };

    const [loaded] = handleSimWorkerMessage({
      type: 'LOAD_STATE',
      id: '3',
      state: tweaked,
    });
    expect(loaded?.type).toBe('LOAD_STATE_RESULT');
    if (loaded?.type === 'LOAD_STATE_RESULT') {
      expect(loaded.state.nodes[firstNodeId]?.name).toBe('Renamed District');
      expect(loaded.hash).toBe(hashWorldState(tweaked));
    }
  });

  it('WHISPER, CATALYST, and FAST_FORWARD mutate the live world', () => {
    handleSimWorkerMessage({ type: 'LOAD_PACK', id: '1', pack: modernMetro });
    handleSimWorkerMessage({ type: 'GENESIS', id: '2', config: baseConfig });
    const [snap] = handleSimWorkerMessage({ type: 'SNAPSHOT', id: '3' });
    expect(snap?.type).toBe('SNAPSHOT_RESULT');
    if (snap?.type !== 'SNAPSHOT_RESULT') return;
    const nodeId = Object.keys(snap.state.nodes)[0]!;

    const [whisper] = handleSimWorkerMessage({
      type: 'WHISPER',
      id: '4',
      request: {
        kind: 'rumor',
        summary: 'Union stewards are buying silence',
        nodeId,
      },
    });
    expect(whisper?.type).toBe('WHISPER_RESULT');
    if (whisper?.type === 'WHISPER_RESULT') {
      expect(whisper.rumorId).toBeTruthy();
      expect(whisper.hash).toBe(hashWorldState(whisper.state));
    }

    const [catalyst] = handleSimWorkerMessage({
      type: 'CATALYST',
      id: '5',
      request: {
        kind: 'scandal',
        summary: 'Leaked budget memo hits the Wire',
        nodeId,
        pressureDelta: { d0: 85 },
      },
    });
    expect(catalyst?.type).toBe('CATALYST_RESULT');

    const [ff] = handleSimWorkerMessage({
      type: 'FAST_FORWARD',
      id: '6',
      maxSegments: 12,
      watch: { triggers: ['heat_threshold'], heatThreshold: 80 },
    });
    expect(ff?.type).toBe('FAST_FORWARD_RESULT');
    if (ff?.type === 'FAST_FORWARD_RESULT') {
      expect(ff.paused).toBe(true);
      expect(ff.pauseHit?.kind).toBe('heat_threshold');
      expect(ff.segmentsAdvanced).toBeGreaterThanOrEqual(1);
    }
  });

  it('APPLY_SCENE_COMMIT persists approved deltas and returns matching hash', () => {
    handleSimWorkerMessage({ type: 'LOAD_PACK', id: '1', pack: modernMetro });
    const [gen] = handleSimWorkerMessage({
      type: 'GENESIS',
      id: '2',
      config: baseConfig,
    });
    expect(gen?.type).toBe('GENESIS_RESULT');
    if (gen?.type !== 'GENESIS_RESULT') return;

    const actors = Object.values(gen.state.actors).filter((a) => a.role !== 'persona');
    const a = actors[0]!;
    const b = actors[1]!;
    const nodeId = Object.keys(gen.state.nodes)[0]!;

    const [commit] = handleSimWorkerMessage({
      type: 'APPLY_SCENE_COMMIT',
      id: '3',
      request: {
        defaultChronicleSummary: 'A knife fight ended the negotiation.',
        deltas: [
          {
            id: 'c1',
            kind: 'tie',
            summary: 'Grudge formed',
            accepted: true,
            fromActorId: String(a.id),
            toActorId: String(b.id),
            tieKind: 'grudge',
            strength: 65,
            stamp: 'Cut during the pier negotiation',
          },
          {
            id: 'c2',
            kind: 'pressure',
            summary: 'Tension up',
            accepted: true,
            nodeId,
            dialDelta: { d2: 5 },
          },
        ],
      },
    });

    expect(commit?.type).toBe('APPLY_SCENE_COMMIT_RESULT');
    if (commit?.type !== 'APPLY_SCENE_COMMIT_RESULT') return;
    expect(commit.appliedDeltaIds).toEqual(['c1', 'c2']);
    expect(commit.eventId).toBeTruthy();
    expect(commit.hash).toBe(hashWorldState(commit.state));
    expect(
      commit.state.chronicle.some((e) =>
        e.summary.includes('knife fight'),
      ),
    ).toBe(true);

    const [snap] = handleSimWorkerMessage({ type: 'SNAPSHOT', id: '4' });
    expect(snap?.type).toBe('SNAPSHOT_RESULT');
    if (snap?.type === 'SNAPSHOT_RESULT') {
      expect(snap.hash).toBe(commit.hash);
    }
  });
});
