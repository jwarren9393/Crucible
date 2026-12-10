import type { WorldState } from './types';

/** Stable JSON with sorted object keys (arrays keep order). */
export function canonicalStringify(value: unknown): string {
  return JSON.stringify(value, replacer);
}

function replacer(_key: string, value: unknown): unknown {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const k of Object.keys(obj).sort()) {
      sorted[k] = obj[k];
    }
    return sorted;
  }
  return value;
}

/** FNV-1a 32-bit → 8-char hex. Fast, deterministic, good enough for seed tests. */
export function hashString(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * Fingerprint a WorldState for Vitest seed snapshots and worker SNAPSHOT.
 * Does not replace persisting the full serializable state.
 */
export function hashWorldState(state: WorldState): string {
  return hashString(canonicalStringify(state));
}

/** Deep clone via JSON — ensures structured-clone / persistence safety. */
export function cloneWorldState(state: WorldState): WorldState {
  return JSON.parse(JSON.stringify(state)) as WorldState;
}
