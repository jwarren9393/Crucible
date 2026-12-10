import { useEffect, useMemo, useRef, useState } from 'react';
import { searchWorld, type SearchHit } from '../../sim/search';
import type { Persona, WorldState } from '../../sim/types';
import type { PerspectiveMode } from '../../sim/visibility';
import type { DeckEntityRef } from './types';

interface Props {
  open: boolean;
  onClose: () => void;
  state: WorldState;
  persona: Persona | null;
  mode: PerspectiveMode;
  onJump: (ref: DeckEntityRef) => void;
}

export function CommandPalette({
  open,
  onClose,
  state,
  persona,
  mode,
  onJump,
}: Props) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const hits = useMemo(
    () => (open ? searchWorld(state, mode, persona, query, 20) : []),
    [open, state, mode, persona, query],
  );

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  if (!open) return null;

  function select(hit: SearchHit) {
    onJump({ kind: hit.kind, id: hit.id });
    onClose();
  }

  return (
    <div
      className="palette-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="palette-panel"
        role="dialog"
        aria-label={mode === 'loom' ? 'Omniscient Index' : 'Persona Notebook'}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => Math.min(hits.length - 1, i + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => Math.max(0, i - 1));
          } else if (e.key === 'Enter' && hits[active]) {
            e.preventDefault();
            select(hits[active]!);
          }
        }}
      >
        <div className="flex items-center justify-between gap-3 mb-3">
          <p className="eyebrow">
            {mode === 'loom' ? 'Omniscient Index' : 'Persona Notebook'} · Ctrl+K
          </p>
          <button type="button" className="btn-ghost" onClick={onClose}>
            Esc
          </button>
        </div>
        <input
          ref={inputRef}
          className="field"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            mode === 'loom'
              ? 'Jump to any district, faction, actor, rumor…'
              : 'Search last-known people, local places, uncovered rumors…'
          }
        />
        <ul className="palette-results mt-3">
          {hits.length === 0 ? (
            <li className="text-[var(--ink-muted)] text-sm px-2 py-3">
              {query
                ? 'No matches under current perspective.'
                : mode === 'eye_level'
                  ? 'Your notebook is quiet — uncover rumors or look around.'
                  : 'Type to search the live city index.'}
            </li>
          ) : (
            hits.map((hit, i) => (
              <li key={`${hit.kind}:${hit.id}`}>
                <button
                  type="button"
                  className={
                    i === active ? 'palette-row palette-row-active' : 'palette-row'
                  }
                  onMouseEnter={() => setActive(i)}
                  onClick={() => select(hit)}
                >
                  <span className="palette-kind">{hit.kind}</span>
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block truncate">{hit.title}</span>
                    <span className="block truncate text-xs text-[var(--ink-muted)]">
                      {hit.subtitle}
                    </span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
