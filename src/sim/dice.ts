/**
 * Deterministic 3-tier Dice & Consequences engine.
 * Rolls happen BEFORE NanoGPT narrates; outcomes feed the Outcome Lock.
 * Never uses Math.random() — always an injected seeded Rng.
 */
import type { Rng } from './rng';
import type { Persona, SceneResolutionMode } from './types';

export type DiceAttribute =
  | 'nerve'
  | 'streetwise'
  | 'leverage'
  | 'presence'
  | 'grit'
  | 'looks'
  | 'intelligence';

export type DiceOutcomeTier =
  | 'clean_success'
  | 'success_at_cost'
  | 'hard_failure';

export interface DiceCheckInput {
  attribute: DiceAttribute;
  /** 1–10 typical; missing attributes default to 5. */
  attributeScore: number;
  /** 1–10; higher is harder. Default 5. */
  difficulty?: number;
  /** Optional human label for the lock text. */
  actionLabel?: string;
}

export interface DiceCheckResult {
  tier: DiceOutcomeTier;
  attribute: DiceAttribute;
  attributeScore: number;
  difficulty: number;
  /** Raw modified roll on a 0–100 scale (deterministic). */
  roll: number;
  /** Threshold band edges used for this check. */
  bands: { cleanSuccess: number; successAtCost: number };
  actionLabel: string;
  /** Authoritative lock line injected into scene briefings. */
  outcomeLock: string;
}

const DEFAULT_ATTR = 5;
const DEFAULT_DIFFICULTY = 5;

const TIER_LABEL: Record<DiceOutcomeTier, string> = {
  clean_success: 'Clean Success',
  success_at_cost: 'Success at a Cost',
  hard_failure: 'Hard Failure',
};

export function personaAttributeScore(
  persona: Persona | null | undefined,
  attribute: DiceAttribute,
): number {
  const score = persona?.attributes?.[attribute];
  if (typeof score !== 'number' || Number.isNaN(score)) return DEFAULT_ATTR;
  return clampInt(score, 1, 10);
}

/**
 * Whether a check should auto-fire for a risky action given world mode.
 * - dice: always (caller decides what is "risky")
 * - hybrid: only when player explicitly rolls Fate
 * - narrative: never
 */
export function shouldAutoRoll(
  mode: SceneResolutionMode,
  opts?: { manualFate?: boolean },
): boolean {
  if (mode === 'narrative') return false;
  if (mode === 'hybrid') return opts?.manualFate === true;
  return true;
}

/**
 * Seeded 3-tier check. Call with a forked stream, e.g.
 * `createRng(seed).fork(\`tick:${tick}\`).fork('dice:scene:…')`.
 */
export function rollCheck(rng: Rng, input: DiceCheckInput): DiceCheckResult {
  const attributeScore = clampInt(input.attributeScore, 1, 10);
  const difficulty = clampInt(input.difficulty ?? DEFAULT_DIFFICULTY, 1, 10);
  const actionLabel = (input.actionLabel ?? input.attribute).trim() || input.attribute;

  // Higher attribute / lower difficulty → easier clean success.
  const modifier = (attributeScore - difficulty) * 6;
  const raw = Math.floor(rng.next() * 100);
  const roll = clampInt(raw + modifier, 0, 100);

  // Fixed bands on the modified 0–100 scale.
  const cleanSuccess = 65;
  const successAtCost = 35;

  let tier: DiceOutcomeTier;
  if (roll >= cleanSuccess) tier = 'clean_success';
  else if (roll >= successAtCost) tier = 'success_at_cost';
  else tier = 'hard_failure';

  const outcomeLock = formatOutcomeLock(tier, actionLabel);

  return {
    tier,
    attribute: input.attribute,
    attributeScore,
    difficulty,
    roll,
    bands: { cleanSuccess, successAtCost },
    actionLabel,
    outcomeLock,
  };
}

export function formatOutcomeLock(
  tier: DiceOutcomeTier,
  actionLabel: string,
): string {
  return `OUTCOME LOCK: ${TIER_LABEL[tier]} — Narrate “${actionLabel}” as ${TIER_LABEL[tier].toLowerCase()}. Do not overturn this mechanical result.`;
}

function clampInt(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}
