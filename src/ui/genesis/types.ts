import type { CityBrief } from '../../sim/cityBrief';
import type {
  SceneResolutionMode,
  WorldConfig,
  WorldPressureWeights,
  WorldScale,
  WorldState,
} from '../../sim/types';

export type GenesisStep = 1 | 2 | 3 | 4 | 5;

export interface GenesisDraft {
  packId: string;
  name: string;
  seed: number;
  scale: WorldScale;
  pressures: WorldPressureWeights;
  resolutionMode: SceneResolutionMode;
  bakeYears: number;
}

export const DEFAULT_PRESSURES: WorldPressureWeights = {
  institutionalCorruption: 45,
  factionVolatility: 55,
  violenceCeiling: 40,
  rumorVelocity: 50,
};

export function draftToConfig(draft: GenesisDraft): WorldConfig {
  return {
    packId: draft.packId as WorldConfig['packId'],
    seed: draft.seed,
    name: draft.name,
    scale: draft.scale,
    pressures: { ...draft.pressures },
    resolutionMode: draft.resolutionMode,
    bakeYears: draft.bakeYears,
  };
}

export interface GenesisSession {
  draft: GenesisDraft;
  step: GenesisStep;
  previewState: WorldState | null;
  previewHash: string | null;
  bakedState: WorldState | null;
  bakedHash: string | null;
  cityBrief: CityBrief | null;
  bakeLines: string[];
  baking: boolean;
}
