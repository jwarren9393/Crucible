import { useEffect, useState } from 'react';
import { ArrowLeft, Cloud, KeyRound, X } from 'lucide-react';
import type { SceneResolutionMode } from '../../sim/types';
import {
  ApiSettingsSection,
  loadNanoGptUiSettings,
  type NanoGptUiSettings,
} from './ApiSettingsSection';
import { SyncSettingsSection } from './SyncSettingsSection';

export type { NanoGptUiSettings };
export { loadNanoGptUiSettings };

type SettingsSection = 'hub' | 'api' | 'sync';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Optional per-world resolution mode toggle. */
  resolutionMode?: SceneResolutionMode;
  onResolutionModeChange?: (mode: SceneResolutionMode) => void;
  /** Open directly into a nested section (defaults to hub). */
  initialSection?: SettingsSection;
}

const SECTION_TITLES: Record<SettingsSection, string> = {
  hub: 'Settings',
  api: 'API & parameters',
  sync: 'Cloud sync',
};

export function SettingsPanel({
  open,
  onClose,
  resolutionMode,
  onResolutionModeChange,
  initialSection = 'hub',
}: Props) {
  const [section, setSection] = useState<SettingsSection>(initialSection);

  useEffect(() => {
    if (!open) return;
    setSection(initialSection);
  }, [open, initialSection]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (section !== 'hub') setSection('hub');
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, section]);

  if (!open) return null;

  const title = SECTION_TITLES[section];

  return (
    <div className="settings-overlay" role="presentation">
      <button
        type="button"
        className="settings-backdrop"
        aria-label="Close settings"
        onClick={onClose}
      />
      <div
        className="settings-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="settings-panel-header">
          <div className="flex items-center gap-2 min-w-0">
            {section !== 'hub' ? (
              <button
                type="button"
                className="btn-ghost shrink-0"
                onClick={() => setSection('hub')}
                aria-label="Back to settings"
              >
                <ArrowLeft size={16} />
              </button>
            ) : null}
            <div className="min-w-0">
              <p className="eyebrow">
                {section === 'hub' ? 'Crucible' : 'Settings'}
              </p>
              <h2 className="font-display text-xl sm:text-2xl text-[var(--accent)] truncate">
                {title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            className="btn-ghost shrink-0"
            onClick={onClose}
            aria-label="Close settings"
          >
            <X size={16} /> Close
          </button>
        </div>

        <div className="settings-panel-body">
          {section === 'hub' ? (
            <div className="space-y-4">
              <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
                Choose a category. More sections can land here later without
                crowding the home screen.
              </p>
              <div className="grid gap-3">
                <button
                  type="button"
                  className="settings-tile"
                  onClick={() => setSection('api')}
                >
                  <span className="settings-tile-icon" aria-hidden>
                    <KeyRound size={20} />
                  </span>
                  <span className="min-w-0 text-left">
                    <span className="block font-display text-lg text-[var(--ink)]">
                      API &amp; parameters
                    </span>
                    <span className="block text-sm text-[var(--ink-muted)] mt-1">
                      NanoGPT key, model catalog, sampling, credits
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  className="settings-tile"
                  onClick={() => setSection('sync')}
                >
                  <span className="settings-tile-icon" aria-hidden>
                    <Cloud size={20} />
                  </span>
                  <span className="min-w-0 text-left">
                    <span className="block font-display text-lg text-[var(--ink)]">
                      Cloud sync
                    </span>
                    <span className="block text-sm text-[var(--ink-muted)] mt-1">
                      Manual R2 push / pull and encryption
                    </span>
                  </span>
                </button>
              </div>
            </div>
          ) : null}

          {section === 'api' ? (
            <ApiSettingsSection
              resolutionMode={resolutionMode}
              onResolutionModeChange={onResolutionModeChange}
            />
          ) : null}

          {section === 'sync' ? <SyncSettingsSection /> : null}
        </div>
      </div>
    </div>
  );
}
