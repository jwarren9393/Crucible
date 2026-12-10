import type { PackId, WorldScale } from '../types';

export interface PackLabels {
  node: string;
  route: string;
  venue: string;
  faction: string;
  actor: string;
  agenda: string;
  rumor: string;
  publicWire: string;
  chronicle: string;
  daySegments: [string, string, string, string];
  pressureDials: [string, string, string, string];
  resources: [string, string, string];
}

export interface PackScaleSpec {
  nodeCount: number;
}

export interface PackNamePools {
  city: string[];
  node: string[];
  venue: string[];
  actorFirst: string[];
  actorLast: string[];
  faction: string[];
}

export interface VenueArchetype {
  id: string;
  label: string;
  publicAccess: boolean;
  tags: string[];
}

export interface FactionTemplate {
  id: string;
  namePoolKey: keyof PackNamePools;
  defaultName: string;
  startingResources: {
    influence: number;
    muscle: number;
    capital: number;
  };
  agendaTemplateIds: string[];
}

export interface AgendaTemplate {
  id: string;
  title: string;
  steps: number;
  incompatibleWith: string[];
}

export interface PersonalityRange {
  ambition: [number, number];
  loyalty: [number, number];
  ruthlessness: [number, number];
  caution: [number, number];
}

export interface ActorCountRange {
  compact: [number, number];
  standard: [number, number];
  sprawling: [number, number];
}

export interface PackGraphConfig {
  minDegree: number;
  maxDegree: number;
  bidirectionalRoutes: boolean;
}

export interface PackRumorConfig {
  baseDecayPerSegment: number;
  distortAcrossFactionChance: number;
}

export interface VoiceProfile {
  genre: string;
  rules: string[];
}

/** Validated World Pack document. */
export interface WorldPack {
  id: PackId;
  version: number;
  displayName: string;
  labels: PackLabels;
  scales: Record<WorldScale, PackScaleSpec>;
  bakePresetsYears: number[];
  namePools: PackNamePools;
  venueArchetypes: VenueArchetype[];
  factionTemplates: FactionTemplate[];
  agendaTemplates: AgendaTemplate[];
  personalityDefaults: PersonalityRange;
  behaviorTags: string[];
  actorCountRange: ActorCountRange;
  graph: PackGraphConfig;
  rumor: PackRumorConfig;
  voiceProfile: VoiceProfile;
}
