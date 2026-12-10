/** Action-driven clock — 4 segments per day. */
export const SEGMENTS_PER_DAY = 4;

/** Narrative year length for Modern Metro-style packs. */
export const DAYS_PER_YEAR = 365;

export const SEGMENTS_PER_YEAR = DAYS_PER_YEAR * SEGMENTS_PER_DAY;

/** Soft caps to keep multi-year bakes fast. */
export const MAX_ACTIVE_RUMORS = 80;
export const MAX_PUBLIC_WIRE = 120;
