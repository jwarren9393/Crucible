/** @vitest-environment happy-dom */
import 'fake-indexeddb/auto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import modernMetro from '../../packs/modern-metro.json';
import { runGenesis } from '../../sim/genesis/genesis';
import { asPackId } from '../../sim/ids';
import { loadPack } from '../../sim/pack/loadPack';
import { placePersona, publicVenuesInNode } from '../../sim/persona';
import type { Persona, WorldConfig, WorldState } from '../../sim/types';
import { SimClient } from '../simClient';
import { WorldHub } from './WorldHub';

const pack = loadPack(modernMetro);
const config: WorldConfig = {
  packId: asPackId('modern-metro'),
  seed: 101,
  name: 'Cockpit Harbor',
  scale: 'compact',
  pressures: {
    institutionalCorruption: 50,
    factionVolatility: 60,
    violenceCeiling: 45,
    rumorVelocity: 55,
  },
  resolutionMode: 'hybrid',
  bakeYears: 0,
};

const baseState: WorldState = runGenesis(pack, config);
const firstNodeId = Object.keys(baseState.nodes)[0]!;
const publicVenue = publicVenuesInNode(baseState, firstNodeId)[0]!;
const placed = placePersona(baseState, {
  name: 'Vesper',
  appearance: 'Weathered trenchcoat',
  privateNotes: 'Courier',
  startingNodeId: baseState.nodes[firstNodeId]!.id,
  startingVenueId: publicVenue.id,
});
const seededState: WorldState = placed.state;
const seededPersona: Persona = placed.persona;

vi.mock('../../db', async () => {
  const actual = await vi.importActual<typeof import('../../db')>('../../db');
  return {
    ...actual,
    getWorldMeta: vi.fn(async (id: string) => ({
      id,
      name: 'Cockpit Harbor',
      packId: 'modern-metro',
      seed: 101,
      day: 0,
      segment: 0,
      hash: 'test-hash',
      updatedAt: Date.now(),
    })),
    loadWorldState: vi.fn(async () => ({
      state: structuredClone(seededState),
      hash: 'test-hash',
    })),
    loadPersona: vi.fn(async () => structuredClone(seededPersona)),
    saveWorld: vi.fn(async ({ state, hash }) => ({
      id: String(state.id),
      name: state.config.name,
      packId: String(state.config.packId),
      seed: state.config.seed,
      day: state.time.day,
      segment: state.time.segment,
      hash,
      updatedAt: Date.now(),
    })),
  };
});

describe('WorldHub split-pane cockpit', () => {
  let container: HTMLDivElement;
  let root: Root;
  let originalMatchMedia: typeof window.matchMedia;
  let createDefaultSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    createDefaultSpy = vi
      .spyOn(SimClient, 'createDefault')
      .mockImplementation(() => SimClient.createInline());
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    window.matchMedia = originalMatchMedia;
    createDefaultSpy.mockRestore();
    vi.clearAllTimers();
  });

  it('renders Here & Now and tabbed workspace, and auto-focuses The Loom', async () => {
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={[`/world/${String(seededState.id)}`]}>
          <Routes>
            <Route path="/world/:worldId" element={<WorldHub />} />
          </Routes>
        </MemoryRouter>,
      );
    });

    // Wait for async hydration from mocked Dexie + inline SimClient.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });

    const text = container.textContent ?? '';
    expect(text).toContain('Cockpit Harbor');
    expect(text).toContain('Here & Now');
    expect(text).toContain('In This Room');

    const tabs = Array.from(container.querySelectorAll('[role="tab"]'));
    expect(tabs.map((t) => t.textContent?.trim())).toEqual([
      'Atlas',
      'Chronicle & Wire',
      'Factions & People',
    ]);

    // Switch to Factions & People tab
    const rosterTab = tabs.find((t) =>
      t.textContent?.includes('Factions & People'),
    ) as HTMLButtonElement;
    await act(async () => {
      rosterTab.click();
    });
    expect(container.textContent).toContain('Known Blocs');
    expect(container.textContent).toContain('Known Faces');

    // Switch to The Loom perspective -> auto-focuses The Loom tab
    const loomToggle = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'The Loom',
    ) as HTMLButtonElement;
    await act(async () => {
      loomToggle.click();
    });

    const loomTab = Array.from(container.querySelectorAll('[role="tab"]')).find(
      (t) => t.textContent?.trim() === 'The Loom',
    );
    expect(loomTab).toBeTruthy();
    expect(loomTab?.getAttribute('aria-selected')).toBe('true');
    expect(container.textContent).toContain('Whisper / Plant a Seed');
  });
});
