import { hashWorldState } from '../sim/hashState';
import type { Persona, WorldState } from '../sim/types';
import type { CrucibleDB } from './database';
import { getDb } from './database';
import type { WorldMetaRecord } from './types';

export interface SaveWorldInput {
  state: WorldState;
  hash?: string;
  persona?: Persona | null;
}

/** Persist a full world slot (meta + snapshot + chronicle + settings + optional persona). */
export async function saveWorld(
  input: SaveWorldInput,
  db: CrucibleDB = getDb(),
): Promise<WorldMetaRecord> {
  const { state, persona } = input;
  const hash = input.hash ?? hashWorldState(state);
  const now = Date.now();
  const existing = await db.worlds.get(String(state.id));

  const meta: WorldMetaRecord = {
    id: String(state.id),
    name: state.config.name,
    packId: String(state.config.packId),
    seed: state.config.seed,
    scale: state.config.scale,
    resolutionMode: state.config.resolutionMode,
    bakeYears: state.config.bakeYears,
    hash,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await db.transaction(
    'rw',
    db.worlds,
    db.snapshots,
    db.chronicles,
    db.settings,
    db.personas,
    async () => {
      await db.worlds.put(meta);
      await db.snapshots.put({
        worldId: meta.id,
        state,
        hash,
        updatedAt: now,
      });
      await db.chronicles.put({
        worldId: meta.id,
        events: state.chronicle,
        updatedAt: now,
      });
      await db.settings.put({
        worldId: meta.id,
        resolutionMode: state.config.resolutionMode,
        updatedAt: now,
      });
      if (persona) {
        await db.personas.put({
          worldId: meta.id,
          persona,
          updatedAt: now,
        });
      }
    },
  );

  return meta;
}

export async function listWorlds(
  db: CrucibleDB = getDb(),
): Promise<WorldMetaRecord[]> {
  return db.worlds.orderBy('updatedAt').reverse().toArray();
}

export async function getWorldMeta(
  worldId: string,
  db: CrucibleDB = getDb(),
): Promise<WorldMetaRecord | undefined> {
  return db.worlds.get(worldId);
}

export async function loadWorldState(
  worldId: string,
  db: CrucibleDB = getDb(),
): Promise<{ state: WorldState; hash: string } | undefined> {
  const snap = await db.snapshots.get(worldId);
  if (!snap) return undefined;
  return { state: snap.state, hash: snap.hash };
}

export async function loadPersona(
  worldId: string,
  db: CrucibleDB = getDb(),
): Promise<Persona | undefined> {
  const row = await db.personas.get(worldId);
  return row?.persona;
}

export async function deleteWorld(
  worldId: string,
  db: CrucibleDB = getDb(),
): Promise<void> {
  await db.transaction(
    'rw',
    db.worlds,
    db.snapshots,
    db.chronicles,
    db.settings,
    db.personas,
    async () => {
      await db.worlds.delete(worldId);
      await db.snapshots.delete(worldId);
      await db.chronicles.delete(worldId);
      await db.settings.delete(worldId);
      await db.personas.delete(worldId);
    },
  );
}

export async function updateResolutionMode(
  worldId: string,
  resolutionMode: WorldState['config']['resolutionMode'],
  db: CrucibleDB = getDb(),
): Promise<void> {
  const snap = await db.snapshots.get(worldId);
  if (!snap) throw new Error(`World not found: ${worldId}`);
  const now = Date.now();
  const state: WorldState = {
    ...snap.state,
    config: { ...snap.state.config, resolutionMode },
  };
  const hash = hashWorldState(state);
  await db.transaction(
    'rw',
    db.worlds,
    db.snapshots,
    db.settings,
    async () => {
      const meta = await db.worlds.get(worldId);
      if (meta) {
        await db.worlds.put({
          ...meta,
          resolutionMode,
          hash,
          updatedAt: now,
        });
      }
      await db.snapshots.put({ worldId, state, hash, updatedAt: now });
      await db.settings.put({ worldId, resolutionMode, updatedAt: now });
    },
  );
}
