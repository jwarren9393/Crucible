/** Branded IDs — engine primitives only; display labels live in World Packs. */

export type WorldId = string & { readonly __brand: 'WorldId' };
export type NodeId = string & { readonly __brand: 'NodeId' };
export type RouteId = string & { readonly __brand: 'RouteId' };
export type VenueId = string & { readonly __brand: 'VenueId' };
export type FactionId = string & { readonly __brand: 'FactionId' };
export type ActorId = string & { readonly __brand: 'ActorId' };
export type AgendaId = string & { readonly __brand: 'AgendaId' };
export type TieId = string & { readonly __brand: 'TieId' };
export type RumorId = string & { readonly __brand: 'RumorId' };
export type ChronicleEventId = string & { readonly __brand: 'ChronicleEventId' };
export type PackId = string & { readonly __brand: 'PackId' };

/** Day-segment clock (action-driven; pack supplies labels). */
export type DaySegment = 0 | 1 | 2 | 3;

export interface SimTime {
  day: number;
  segment: DaySegment;
  /** Absolute tick index for ordering / PRNG streams. */
  tick: number;
}

export type Visibility = 'public' | 'street' | 'secret';

export type RouteStatus = 'clear' | 'checkpoint' | 'blockaded' | 'high_risk';

export type WorldScale = 'compact' | 'standard' | 'sprawling';

export type SceneResolutionMode = 'dice' | 'narrative' | 'hybrid';

/** Pressure dials — indices map via World Pack labels (d0–d3). */
export interface PressureDials {
  d0: number;
  d1: number;
  d2: number;
  d3: number;
}

export interface Personality {
  ambition: number;
  loyalty: number;
  ruthlessness: number;
  caution: number;
  /** Short tags for NanoGPT speech color only. */
  tags: string[];
}

export type TieKind = 'trust' | 'fear' | 'debt' | 'grudge' | 'alliance';

export interface Tie {
  id: TieId;
  fromActorId: ActorId;
  toActorId: ActorId;
  kind: TieKind;
  strength: number;
  stamp: string;
}

export type ActorLocation =
  | { kind: 'at'; nodeId: NodeId; venueId: VenueId }
  | {
      kind: 'transit';
      routeId: RouteId;
      fromNodeId: NodeId;
      toNodeId: NodeId;
      arriveTick: number;
    };

export type ActorStatus = 'active' | 'injured' | 'missing' | 'dead';

export interface Actor {
  id: ActorId;
  name: string;
  factionId: FactionId | null;
  role: string;
  personality: Personality;
  location: ActorLocation;
  knowledgeEventIds: ChronicleEventId[];
  knowledgeRumorIds: RumorId[];
  status: ActorStatus;
}

export interface FactionResources {
  influence: number;
  muscle: number;
  capital: number;
}

export type AgendaStatus = 'active' | 'completed' | 'failed' | 'abandoned';

export interface Agenda {
  id: AgendaId;
  factionId: FactionId;
  templateId: string;
  title: string;
  targetNodeId: NodeId | null;
  targetFactionId: FactionId | null;
  step: number;
  status: AgendaStatus;
}

export interface Faction {
  id: FactionId;
  name: string;
  templateId: string;
  resources: FactionResources;
  controlledNodeIds: NodeId[];
  agendaIds: AgendaId[];
}

export interface Venue {
  id: VenueId;
  nodeId: NodeId;
  name: string;
  archetypeId: string;
  publicAccess: boolean;
}

export interface Node {
  id: NodeId;
  name: string;
  dials: PressureDials;
  tags: string[];
  venueIds: VenueId[];
}

export interface Route {
  id: RouteId;
  fromNodeId: NodeId;
  toNodeId: NodeId;
  travelSegments: number;
  status: RouteStatus;
}

export interface Rumor {
  id: RumorId;
  originEventId: ChronicleEventId | null;
  summary: string;
  biasFactionId: FactionId | null;
  currentNodeId: NodeId;
  strength: number;
  createdTick: number;
}

export interface PublicWireItem {
  id: string;
  eventId: ChronicleEventId;
  headline: string;
  spinFactionId: FactionId | null;
  publishedTick: number;
}

export interface ChronicleEvent {
  id: ChronicleEventId;
  timestamp: SimTime;
  nodeId: NodeId | null;
  actorIds: ActorId[];
  factionIds: FactionId[];
  eventType: string;
  visibility: Visibility;
  summary: string;
  causedByEventId: ChronicleEventId | null;
}

export interface WorldPressureWeights {
  institutionalCorruption: number;
  factionVolatility: number;
  violenceCeiling: number;
  rumorVelocity: number;
}

export interface WorldConfig {
  packId: PackId;
  seed: number;
  name: string;
  scale: WorldScale;
  pressures: WorldPressureWeights;
  resolutionMode: SceneResolutionMode;
  bakeYears: number;
}

/** Full serializable world blob — worker SNAPSHOT, Dexie, JSON export. */
export interface WorldState {
  id: WorldId;
  config: WorldConfig;
  time: SimTime;
  nodes: Record<string, Node>;
  routes: Record<string, Route>;
  venues: Record<string, Venue>;
  factions: Record<string, Faction>;
  agendas: Record<string, Agenda>;
  actors: Record<string, Actor>;
  ties: Record<string, Tie>;
  rumors: Record<string, Rumor>;
  publicWire: PublicWireItem[];
  chronicle: ChronicleEvent[];
}

export interface PersonaAttributes {
  nerve: number;
  streetwise: number;
  leverage: number;
  presence: number;
  grit: number;
  looks?: number;
  intelligence?: number;
}

export interface Persona {
  name: string;
  appearance: string;
  privateNotes: string;
  attributes?: PersonaAttributes;
  actorId: ActorId;
  startingNodeId: NodeId;
  startingVenueId: VenueId;
}
