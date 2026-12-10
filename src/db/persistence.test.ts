import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import modernMetro from '../packs/modern-metro.json';
import { runGenesis } from '../sim/genesis/genesis';
import { hashWorldState } from '../sim/hashState';
import { asPackId } from '../sim/ids';
import { loadPack } from '../sim/pack/loadPack';
import { placePersona } from '../sim/persona';
import type { WorldConfig } from '../sim/types';
import {
  closeTestDb,
  exportBackup,
  exportBackupJson,
  importBackup,
  openTestDb,
  parseBackupJson,
  setKv,
  getKv,
  saveWorld,
  loadWorldState,
  loadPersona,
  listWorlds,
  deleteWorld,
  type CrucibleDB,
} from './index';
import { isSecretKvKey } from './types';

const pack = loadPack(modernMetro);

const config: WorldConfig = {
  packId: asPackId('modern-metro'),
  seed: 11,
  name: 'Test Harbor',
  scale: 'compact',
  pressures: {
    institutionalCorruption: 40,
    factionVolatility: 50,
    violenceCeiling: 35,
    rumorVelocity: 45,
  },
  resolutionMode: 'dice',
  bakeYears: 1,
};

describe('Dexie persistence', () => {
  let db: CrucibleDB;

  afterEach(async () => {
    if (db) await closeTestDb(db);
  });

  it('save/load round-trips WorldState + persona with stable hash', async () => {
    db = openTestDb('crucible_persist_roundtrip');
    const genesis = runGenesis(pack, config);
    const nodeId = Object.keys(genesis.nodes)[0]!;
    const venue = Object.values(genesis.venues).find(
      (v) => v.publicAccess && String(v.nodeId) === nodeId,
    )!;
    const { state, persona } = placePersona(genesis, {
      name: 'Rook',
      appearance: 'Quiet coat',
      privateNotes: 'owes no one',
      attributes: {
        nerve: 5,
        streetwise: 6,
        leverage: 4,
        presence: 5,
        grit: 5,
      },
      startingNodeId: venue.nodeId,
      startingVenueId: venue.id,
    });
    const hash = hashWorldState(state);
    const meta = await saveWorld({ state, hash, persona }, db);

    expect(meta.id).toBe(String(state.id));
    expect(meta.hash).toBe(hash);

    const loaded = await loadWorldState(meta.id, db);
    expect(loaded?.hash).toBe(hash);
    expect(loaded?.state).toEqual(state);
    expect(hashWorldState(loaded!.state)).toBe(hash);

    const loadedPersona = await loadPersona(meta.id, db);
    expect(loadedPersona).toEqual(persona);
    expect(await listWorlds(db)).toHaveLength(1);
  });

  it('backup export/import excludes secrets and restores worlds', async () => {
    db = openTestDb('crucible_backup_roundtrip');
    const state = runGenesis(pack, { ...config, seed: 22, name: 'Export Bay' });
    await saveWorld({ state, hash: hashWorldState(state) }, db);
    await setKv('nanogpt_api_key', 'SECRET_SHOULD_NOT_EXPORT', db);
    await setKv('theme_pref', 'noir', db);

    expect(isSecretKvKey('nanogpt_api_key')).toBe(true);
    expect(await getKv('nanogpt_api_key', db)).toBe('SECRET_SHOULD_NOT_EXPORT');

    const backup = await exportBackup(db);
    const json = exportBackupJson(backup);
    expect(json).not.toContain('SECRET_SHOULD_NOT_EXPORT');
    expect(json).not.toContain('nanogpt_api_key');
    expect(backup.worlds).toHaveLength(1);

    const db2 = openTestDb('crucible_backup_import');
    try {
      const parsed = parseBackupJson(json);
      const result = await importBackup(parsed, db2);
      expect(result.importedWorldIds).toHaveLength(1);
      // Import path never writes kv; secrets stay out of backups
      expect(await getKv('nanogpt_api_key', db2)).toBeUndefined();

      const restored = await loadWorldState(result.importedWorldIds[0]!, db2);
      expect(restored?.state.config.name).toBe('Export Bay');
      expect(restored?.hash).toBe(hashWorldState(restored!.state));

      expect(() => parseBackupJson('{"format":"nope"}')).toThrow(/Unsupported/);
    } finally {
      await closeTestDb(db2);
    }
  });

  it('deleteWorld removes all related tables', async () => {
    db = openTestDb('crucible_delete_world');
    const state = runGenesis(pack, { ...config, seed: 33 });
    const meta = await saveWorld(
      { state, hash: hashWorldState(state) },
      db,
    );
    await deleteWorld(meta.id, db);
    expect(await listWorlds(db)).toHaveLength(0);
    expect(await loadWorldState(meta.id, db)).toBeUndefined();
  });
});
