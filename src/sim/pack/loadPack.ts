import { validatePack } from './validatePack';
import type { WorldPack } from './packTypes';

/**
 * Load and validate a World Pack from parsed JSON (or already-imported module).
 * Pure — no fetch/DOM. Callers import JSON via bundler or pass objects in tests.
 */
export function loadPack(raw: unknown): WorldPack {
  return validatePack(raw);
}
