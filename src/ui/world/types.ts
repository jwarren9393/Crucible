import type { SearchEntityKind } from '../../sim/search';
import type { PerspectiveMode } from '../../sim/visibility';
import type { AtlasLens } from './mapLayout';

export type { PerspectiveMode, AtlasLens, SearchEntityKind };

export type DeckEntityRef =
  | { kind: 'node'; id: string }
  | { kind: 'venue'; id: string }
  | { kind: 'actor'; id: string }
  | { kind: 'faction'; id: string }
  | { kind: 'rumor'; id: string }
  | { kind: 'chronicle'; id: string }
  | { kind: 'route'; id: string };

export interface DeckSaveStatus {
  hash: string;
  savedAt: number | null;
  dirty: boolean;
  saving: boolean;
}
