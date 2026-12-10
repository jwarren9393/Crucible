import { Link } from 'react-router-dom';
import { Settings } from 'lucide-react';
import type { WorldPack } from '../../sim/pack/packTypes';
import type { WorldState } from '../../sim/types';
import type { DeckSaveStatus, PerspectiveMode } from './types';

interface Props {
  worldName: string;
  state: WorldState;
  pack: WorldPack;
  mode: PerspectiveMode;
  onModeChange: (mode: PerspectiveMode) => void;
  saveStatus: DeckSaveStatus;
  onSave: () => void;
  onOpenPalette: () => void;
  onOpenSettings?: () => void;
  companion?: boolean;
  onToggleCompanion?: () => void;
}

export function TopBar({
  worldName,
  state,
  pack,
  mode,
  onModeChange,
  saveStatus,
  onSave,
  onOpenPalette,
  onOpenSettings,
  companion = false,
  onToggleCompanion,
}: Props) {
  const segmentLabel =
    pack.labels.daySegments[state.time.segment] ?? `Segment ${state.time.segment}`;

  return (
    <header className="deck-topbar">
      <div className="min-w-0">
        <p className="eyebrow">{companion ? 'Companion Mode' : 'Command Deck'}</p>
        <h1 className="font-display text-2xl sm:text-3xl text-[var(--accent)] truncate">
          {worldName}
        </h1>
      </div>

      <div className="deck-topbar-center">
        <div className="deck-time" aria-live="polite">
          <span className="text-[var(--ink-muted)] text-xs uppercase tracking-[0.16em]">
            Day {state.time.day}
          </span>
          <span className="font-display text-lg">{segmentLabel}</span>
        </div>

        <div className="perspective-toggle" role="group" aria-label="Perspective">
          <button
            type="button"
            className={mode === 'eye_level' ? 'chip chip-active' : 'chip'}
            onClick={() => onModeChange('eye_level')}
          >
            Eye Level
          </button>
          <button
            type="button"
            className={mode === 'loom' ? 'chip chip-active' : 'chip'}
            onClick={() => onModeChange('loom')}
          >
            The Loom
          </button>
        </div>
      </div>

      <div className="deck-topbar-actions">
        {onToggleCompanion ? (
          <button
            type="button"
            className={companion ? 'chip chip-active' : 'chip'}
            onClick={onToggleCompanion}
            title="Toggle Companion layout"
          >
            Companion
          </button>
        ) : null}
        <button type="button" className="btn-ghost" onClick={onOpenPalette}>
          Ctrl+K
        </button>
        {onOpenSettings ? (
          <button
            type="button"
            className="btn-ghost"
            onClick={onOpenSettings}
            aria-label="Settings"
            title="Settings"
          >
            <Settings size={16} />
          </button>
        ) : null}
        <div className="save-status" title={saveStatus.hash}>
          {saveStatus.saving
            ? 'Saving…'
            : saveStatus.dirty
              ? 'Unsaved'
              : 'Saved'}
        </div>
        <button
          type="button"
          className="btn-secondary"
          disabled={saveStatus.saving || !saveStatus.dirty}
          onClick={onSave}
        >
          Quick save
        </button>
        <Link to="/" className="btn-ghost">
          Worlds
        </Link>
      </div>
    </header>
  );
}
