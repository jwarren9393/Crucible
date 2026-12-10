import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import modernMetro from '../packs/modern-metro.json';
import {
  closeTestDb,
  getKv,
  openTestDb,
  saveWorld,
  SECRET_KV_KEYS,
  setKv,
  type CrucibleDB,
} from '../db';
import { asPackId } from '../sim/ids';
import { runGenesis } from '../sim/genesis/genesis';
import { hashWorldState } from '../sim/hashState';
import { loadPack } from '../sim/pack/loadPack';
import { placePersona } from '../sim/persona';
import type { WorldConfig } from '../sim/types';
import {
  decodeRemote,
  encodeRemote,
  SYNC_ENVELOPE_FORMAT,
} from './envelope';
import {
  applySyncPayload,
  readSyncPayload,
  sanitizeSyncPayload,
  scrubSecrets,
  SYNC_FORMAT_ID,
  type CrucibleSyncV1,
} from './snapshot';

const pack = loadPack(modernMetro);

function makeConfig(seed: number, name: string): WorldConfig {
  return {
    packId: asPackId('modern-metro'),
    seed,
    name,
    scale: 'compact',
    pressures: {
      institutionalCorruption: 40,
      factionVolatility: 50,
      violenceCeiling: 35,
      rumorVelocity: 45,
    },
    resolutionMode: 'hybrid',
    bakeYears: 0,
  };
}

function seedWorld(db: CrucibleDB, seed: number, name: string) {
  const genesis = runGenesis(pack, makeConfig(seed, name));
  const nodeId = Object.keys(genesis.nodes)[0]!;
  const venue = Object.values(genesis.venues).find(
    (v) => v.publicAccess && String(v.nodeId) === nodeId,
  )!;
  const { state, persona } = placePersona(genesis, {
    name: `Persona ${name}`,
    appearance: '',
    privateNotes: '',
    startingNodeId: venue.nodeId,
    startingVenueId: venue.id,
  });
  return saveWorld({ state, hash: hashWorldState(state), persona }, db).then(
    () => state,
  );
}

describe('crucible_sync_v1', () => {
  let db: CrucibleDB;

  afterEach(async () => {
    if (db) await closeTestDb(db);
  });

  it('serializes worlds and strips SECRET_KV_KEYS from payloads', async () => {
    db = openTestDb('crucible_sync_strip');
    await seedWorld(db, 42, 'Sync Harbor');

    await setKv('nanogpt_api_key', 'SECRET_KEY_SHOULD_NOT_LEAVE', db);
    await setKv('sync_token', 'TOKEN_SHOULD_NOT_LEAVE', db);
    await setKv('sync_passphrase', 'PASS_SHOULD_NOT_LEAVE', db);
    await setKv('nanogpt_model', 'chatgpt-4o-latest', db);

    const payload = await readSyncPayload(db);
    expect(payload.format).toBe(SYNC_FORMAT_ID);
    expect(payload.worlds).toHaveLength(1);
    expect(payload.settings.some((s) => s.key === 'nanogpt_model')).toBe(true);

    const blob = JSON.stringify(payload);
    for (const key of SECRET_KV_KEYS) {
      expect(blob).not.toContain(key);
    }
    expect(blob).not.toContain('SECRET_KEY_SHOULD_NOT_LEAVE');
    expect(blob).not.toContain('TOKEN_SHOULD_NOT_LEAVE');
    expect(blob).not.toContain('PASS_SHOULD_NOT_LEAVE');
  });

  it('scrubSecrets removes accidental secret rows', () => {
    const dirty: CrucibleSyncV1 = {
      format: SYNC_FORMAT_ID,
      exportedAt: 1,
      worlds: [],
      settings: [
        { key: 'nanogpt_model', value: 'x' },
        { key: 'nanogpt_api_key', value: 'leak' },
        { key: 'sync_token', value: 'leak' },
        { key: 'sync_passphrase', value: 'leak' },
      ],
    };
    const clean = scrubSecrets(dirty);
    expect(clean.settings.map((s) => s.key)).toEqual(['nanogpt_model']);
  });

  it('sanitizeSyncPayload drops secrets from untrusted JSON', () => {
    const raw = {
      format: SYNC_FORMAT_ID,
      exportedAt: 10,
      worlds: [],
      settings: [
        { key: 'nanogpt_sampling', value: { temperature: 0.5 } },
        { key: 'sync_token', value: 'nope' },
      ],
    };
    const clean = sanitizeSyncPayload(raw);
    expect(clean.settings).toHaveLength(1);
    expect(clean.settings[0]?.key).toBe('nanogpt_sampling');
  });

  it('AES-256-GCM encrypt/decrypt round-trips', async () => {
    const plain: CrucibleSyncV1 = {
      format: SYNC_FORMAT_ID,
      exportedAt: 123,
      worlds: [],
      settings: [{ key: 'nanogpt_model', value: 'roundtrip-model' }],
    };
    const encoded = await encodeRemote(plain, 'correct horse battery', 2_000);
    const parsed = JSON.parse(encoded) as { format: string };
    expect(parsed.format).toBe(SYNC_ENVELOPE_FORMAT);

    const decoded = await decodeRemote(encoded, 'correct horse battery');
    expect(decoded.format).toBe(SYNC_FORMAT_ID);
    expect(decoded.settings[0]?.value).toBe('roundtrip-model');
  });

  it('applySyncPayload overwrites worlds without touching secrets', async () => {
    db = openTestDb('crucible_sync_apply');
    const local = await seedWorld(db, 7, 'Local Bay');
    await setKv('nanogpt_api_key', 'LOCAL_SECRET', db);
    await setKv('sync_token', 'LOCAL_TOKEN', db);

    const cloudDb = openTestDb('crucible_sync_cloud_src');
    const cloud = await seedWorld(cloudDb, 99, 'Cloud Pier');
    const cloudPayload = await readSyncPayload(cloudDb);
    await closeTestDb(cloudDb);

    const cloudOnly: CrucibleSyncV1 = {
      ...cloudPayload,
      worlds: cloudPayload.worlds.filter((w) => w.meta.id === String(cloud.id)),
      settings: [{ key: 'nanogpt_model', value: 'from-cloud' }],
    };

    await applySyncPayload(cloudOnly, db);

    const worlds = await db.worlds.toArray();
    expect(worlds).toHaveLength(1);
    expect(worlds[0]?.id).toBe(String(cloud.id));
    expect(worlds[0]?.id).not.toBe(String(local.id));

    expect(await getKv('nanogpt_api_key', db)).toBe('LOCAL_SECRET');
    expect(await getKv('sync_token', db)).toBe('LOCAL_TOKEN');
    expect(await getKv('nanogpt_model', db)).toBe('from-cloud');
  });
});
