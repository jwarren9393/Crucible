import modernMetro from '../packs/modern-metro.json';
import { loadPack } from '../sim/pack/loadPack';
import type { WorldPack } from '../sim/pack/packTypes';

/** Built-in packs available in the Genesis Studio selector. */
export const BUILTIN_PACKS: WorldPack[] = [loadPack(modernMetro)];

export function getPackById(packId: string): WorldPack | undefined {
  return BUILTIN_PACKS.find((p) => String(p.id) === packId);
}

export function getDefaultPack(): WorldPack {
  return BUILTIN_PACKS[0]!;
}
