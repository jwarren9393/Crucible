import { useState } from 'react';
import type { WhisperKind } from '../../sim/actions';
import type { WorldPack } from '../../sim/pack/packTypes';
import type { Persona, WorldState } from '../../sim/types';
import type { PerspectiveMode } from '../../sim/visibility';
import type { SceneLaunch } from '../scene/SceneWorkspace';
import { CityDigest } from './CityDigest';
import { PocketDossiers } from './PocketDossiers';
import { PocketScene } from './PocketScene';
import { QuickLoomNotes } from './QuickLoomNotes';

export type CompanionTab = 'digest' | 'dossiers' | 'loom' | 'scene';

interface Props {
  worldId: string;
  state: WorldState;
  pack: WorldPack;
  persona: Persona | null;
  mode: PerspectiveMode;
  busy: boolean;
  onWhisper: (input: {
    kind: WhisperKind;
    summary: string;
    nodeId: string;
    factionId?: string;
  }) => void;
  onEnterScene: (launch: SceneLaunch) => void;
}

const TABS: Array<{ id: CompanionTab; label: string }> = [
  { id: 'digest', label: 'Digest' },
  { id: 'dossiers', label: 'Dossiers' },
  { id: 'loom', label: 'Notes' },
  { id: 'scene', label: 'Scene' },
];

export function CompanionShell({
  worldId,
  state,
  pack,
  persona,
  mode,
  busy,
  onWhisper,
  onEnterScene,
}: Props) {
  const [tab, setTab] = useState<CompanionTab>('digest');

  return (
    <div className="companion-shell">
      <nav className="companion-tabs" aria-label="Companion views">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={tab === t.id ? 'companion-tab active' : 'companion-tab'}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <div className="companion-body">
        {tab === 'digest' ? (
          <CityDigest state={state} mode={mode} persona={persona} />
        ) : null}
        {tab === 'dossiers' ? (
          <PocketDossiers
            state={state}
            pack={pack}
            persona={persona}
            mode={mode}
          />
        ) : null}
        {tab === 'loom' ? (
          <QuickLoomNotes
            worldId={worldId}
            state={state}
            pack={pack}
            busy={busy}
            onWhisper={onWhisper}
          />
        ) : null}
        {tab === 'scene' ? (
          persona ? (
            <PocketScene
              state={state}
              persona={persona}
              onEnterScene={onEnterScene}
            />
          ) : (
            <p className="p-4 text-sm text-[var(--ink-muted)]">
              Persona required for Pocket Scene.
            </p>
          )
        ) : null}
      </div>
    </div>
  );
}
