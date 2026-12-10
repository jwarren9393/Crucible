import { asPackId } from '../ids';
import type { WorldScale } from '../types';
import type {
  AgendaTemplate,
  FactionTemplate,
  PackLabels,
  PackNamePools,
  VenueArchetype,
  WorldPack,
} from './packTypes';

export class PackValidationError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(`World Pack validation failed:\n- ${issues.join('\n- ')}`);
    this.name = 'PackValidationError';
    this.issues = issues;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((x) => typeof x === 'string');
}

function isNumberPair(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'number' &&
    typeof value[1] === 'number'
  );
}

function requireString(
  obj: Record<string, unknown>,
  key: string,
  issues: string[],
  path: string,
): string {
  const v = obj[key];
  if (typeof v !== 'string' || v.length === 0) {
    issues.push(`${path}.${key} must be a non-empty string`);
    return '';
  }
  return v;
}

function requireNumber(
  obj: Record<string, unknown>,
  key: string,
  issues: string[],
  path: string,
): number {
  const v = obj[key];
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    issues.push(`${path}.${key} must be a finite number`);
    return 0;
  }
  return v;
}

const SCALES: WorldScale[] = ['compact', 'standard', 'sprawling'];

/**
 * Validate unknown JSON into a WorldPack.
 * Throws PackValidationError on failure.
 */
export function validatePack(raw: unknown): WorldPack {
  const issues: string[] = [];

  if (!isObject(raw)) {
    throw new PackValidationError(['root must be an object']);
  }

  const idStr = requireString(raw, 'id', issues, 'pack');
  const version = requireNumber(raw, 'version', issues, 'pack');
  const displayName = requireString(raw, 'displayName', issues, 'pack');

  if (!isObject(raw.labels)) {
    issues.push('pack.labels must be an object');
  }
  const labelsRaw = isObject(raw.labels) ? raw.labels : {};
  const daySegments = labelsRaw.daySegments;
  const pressureDials = labelsRaw.pressureDials;
  const resources = labelsRaw.resources;

  if (!isStringArray(daySegments) || daySegments.length !== 4) {
    issues.push('labels.daySegments must be a string[4]');
  }
  if (!isStringArray(pressureDials) || pressureDials.length !== 4) {
    issues.push('labels.pressureDials must be a string[4]');
  }
  if (!isStringArray(resources) || resources.length !== 3) {
    issues.push('labels.resources must be a string[3]');
  }

  const labels: PackLabels = {
    node: requireString(labelsRaw, 'node', issues, 'labels'),
    route: requireString(labelsRaw, 'route', issues, 'labels'),
    venue: requireString(labelsRaw, 'venue', issues, 'labels'),
    faction: requireString(labelsRaw, 'faction', issues, 'labels'),
    actor: requireString(labelsRaw, 'actor', issues, 'labels'),
    agenda: requireString(labelsRaw, 'agenda', issues, 'labels'),
    rumor: requireString(labelsRaw, 'rumor', issues, 'labels'),
    publicWire: requireString(labelsRaw, 'publicWire', issues, 'labels'),
    chronicle: requireString(labelsRaw, 'chronicle', issues, 'labels'),
    daySegments: (isStringArray(daySegments) && daySegments.length === 4
      ? daySegments
      : ['', '', '', '']) as PackLabels['daySegments'],
    pressureDials: (isStringArray(pressureDials) && pressureDials.length === 4
      ? pressureDials
      : ['', '', '', '']) as PackLabels['pressureDials'],
    resources: (isStringArray(resources) && resources.length === 3
      ? resources
      : ['', '', '']) as PackLabels['resources'],
  };

  if (!isObject(raw.scales)) {
    issues.push('pack.scales must be an object');
  }
  const scalesRaw = isObject(raw.scales) ? raw.scales : {};
  const scales = {} as WorldPack['scales'];
  for (const scale of SCALES) {
    const spec = scalesRaw[scale];
    if (!isObject(spec) || typeof spec.nodeCount !== 'number') {
      issues.push(`scales.${scale}.nodeCount must be a number`);
      scales[scale] = { nodeCount: 0 };
    } else {
      scales[scale] = { nodeCount: spec.nodeCount };
    }
  }

  if (!Array.isArray(raw.bakePresetsYears) || !raw.bakePresetsYears.every((y) => typeof y === 'number')) {
    issues.push('bakePresetsYears must be number[]');
  }

  if (!isObject(raw.namePools)) {
    issues.push('namePools must be an object');
  }
  const poolsRaw = isObject(raw.namePools) ? raw.namePools : {};
  const poolKeys: (keyof PackNamePools)[] = [
    'city',
    'node',
    'venue',
    'actorFirst',
    'actorLast',
    'faction',
  ];
  const namePools = {} as PackNamePools;
  for (const key of poolKeys) {
    const arr = poolsRaw[key];
    if (!isStringArray(arr) || arr.length === 0) {
      issues.push(`namePools.${key} must be a non-empty string[]`);
      namePools[key] = [];
    } else {
      namePools[key] = arr;
    }
  }

  const venueArchetypes: VenueArchetype[] = [];
  if (!Array.isArray(raw.venueArchetypes)) {
    issues.push('venueArchetypes must be an array');
  } else {
    raw.venueArchetypes.forEach((item, i) => {
      if (!isObject(item)) {
        issues.push(`venueArchetypes[${i}] must be an object`);
        return;
      }
      venueArchetypes.push({
        id: requireString(item, 'id', issues, `venueArchetypes[${i}]`),
        label: requireString(item, 'label', issues, `venueArchetypes[${i}]`),
        publicAccess: item.publicAccess === true,
        tags: isStringArray(item.tags) ? item.tags : [],
      });
      if (!isStringArray(item.tags)) {
        issues.push(`venueArchetypes[${i}].tags must be string[]`);
      }
    });
  }

  const factionTemplates: FactionTemplate[] = [];
  if (!Array.isArray(raw.factionTemplates)) {
    issues.push('factionTemplates must be an array');
  } else {
    raw.factionTemplates.forEach((item, i) => {
      if (!isObject(item)) {
        issues.push(`factionTemplates[${i}] must be an object`);
        return;
      }
      const res = isObject(item.startingResources) ? item.startingResources : {};
      factionTemplates.push({
        id: requireString(item, 'id', issues, `factionTemplates[${i}]`),
        namePoolKey: requireString(
          item,
          'namePoolKey',
          issues,
          `factionTemplates[${i}]`,
        ) as keyof PackNamePools,
        defaultName: requireString(
          item,
          'defaultName',
          issues,
          `factionTemplates[${i}]`,
        ),
        startingResources: {
          influence: requireNumber(res, 'influence', issues, `factionTemplates[${i}].startingResources`),
          muscle: requireNumber(res, 'muscle', issues, `factionTemplates[${i}].startingResources`),
          capital: requireNumber(res, 'capital', issues, `factionTemplates[${i}].startingResources`),
        },
        agendaTemplateIds: isStringArray(item.agendaTemplateIds)
          ? item.agendaTemplateIds
          : [],
      });
      if (!isStringArray(item.agendaTemplateIds)) {
        issues.push(`factionTemplates[${i}].agendaTemplateIds must be string[]`);
      }
    });
  }

  const agendaTemplates: AgendaTemplate[] = [];
  if (!Array.isArray(raw.agendaTemplates)) {
    issues.push('agendaTemplates must be an array');
  } else {
    raw.agendaTemplates.forEach((item, i) => {
      if (!isObject(item)) {
        issues.push(`agendaTemplates[${i}] must be an object`);
        return;
      }
      agendaTemplates.push({
        id: requireString(item, 'id', issues, `agendaTemplates[${i}]`),
        title: requireString(item, 'title', issues, `agendaTemplates[${i}]`),
        steps: requireNumber(item, 'steps', issues, `agendaTemplates[${i}]`),
        incompatibleWith: isStringArray(item.incompatibleWith)
          ? item.incompatibleWith
          : [],
      });
      if (!isStringArray(item.incompatibleWith)) {
        issues.push(`agendaTemplates[${i}].incompatibleWith must be string[]`);
      }
    });
  }

  if (!isObject(raw.personalityDefaults)) {
    issues.push('personalityDefaults must be an object');
  }
  const pers = isObject(raw.personalityDefaults) ? raw.personalityDefaults : {};
  for (const key of ['ambition', 'loyalty', 'ruthlessness', 'caution'] as const) {
    if (!isNumberPair(pers[key])) {
      issues.push(`personalityDefaults.${key} must be [number, number]`);
    }
  }

  if (!isStringArray(raw.behaviorTags) || raw.behaviorTags.length === 0) {
    issues.push('behaviorTags must be a non-empty string[]');
  }

  if (!isObject(raw.actorCountRange)) {
    issues.push('actorCountRange must be an object');
  }
  const acr = isObject(raw.actorCountRange) ? raw.actorCountRange : {};
  for (const scale of SCALES) {
    if (!isNumberPair(acr[scale])) {
      issues.push(`actorCountRange.${scale} must be [number, number]`);
    }
  }

  if (!isObject(raw.graph)) {
    issues.push('graph must be an object');
  }
  const graphRaw = isObject(raw.graph) ? raw.graph : {};
  const minDegree = requireNumber(graphRaw, 'minDegree', issues, 'graph');
  const maxDegree = requireNumber(graphRaw, 'maxDegree', issues, 'graph');
  if (typeof graphRaw.bidirectionalRoutes !== 'boolean') {
    issues.push('graph.bidirectionalRoutes must be boolean');
  }

  if (!isObject(raw.rumor)) {
    issues.push('rumor must be an object');
  }
  const rumorRaw = isObject(raw.rumor) ? raw.rumor : {};
  const baseDecay = requireNumber(rumorRaw, 'baseDecayPerSegment', issues, 'rumor');
  const distort = requireNumber(
    rumorRaw,
    'distortAcrossFactionChance',
    issues,
    'rumor',
  );

  if (!isObject(raw.voiceProfile)) {
    issues.push('voiceProfile must be an object');
  }
  const voiceRaw = isObject(raw.voiceProfile) ? raw.voiceProfile : {};
  const genre = requireString(voiceRaw, 'genre', issues, 'voiceProfile');
  if (!isStringArray(voiceRaw.rules)) {
    issues.push('voiceProfile.rules must be string[]');
  }

  if (factionTemplates.length < 5 || factionTemplates.length > 6) {
    issues.push('factionTemplates must contain 5–6 entries for v1 packs');
  }

  if (issues.length > 0) {
    throw new PackValidationError(issues);
  }

  return {
    id: asPackId(idStr),
    version,
    displayName,
    labels,
    scales,
    bakePresetsYears: raw.bakePresetsYears as number[],
    namePools,
    venueArchetypes,
    factionTemplates,
    agendaTemplates,
    personalityDefaults: {
      ambition: pers.ambition as [number, number],
      loyalty: pers.loyalty as [number, number],
      ruthlessness: pers.ruthlessness as [number, number],
      caution: pers.caution as [number, number],
    },
    behaviorTags: raw.behaviorTags as string[],
    actorCountRange: {
      compact: acr.compact as [number, number],
      standard: acr.standard as [number, number],
      sprawling: acr.sprawling as [number, number],
    },
    graph: {
      minDegree,
      maxDegree,
      bidirectionalRoutes: graphRaw.bidirectionalRoutes as boolean,
    },
    rumor: {
      baseDecayPerSegment: baseDecay,
      distortAcrossFactionChance: distort,
    },
    voiceProfile: {
      genre,
      rules: voiceRaw.rules as string[],
    },
  };
}
