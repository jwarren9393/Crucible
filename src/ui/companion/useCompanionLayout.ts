import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'crucible_companion_force';
const MQ = '(max-width: 820px)';

function readForced(): boolean | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === '1') return true;
    if (raw === '0') return false;
  } catch {
    /* ignore */
  }
  return null;
}

function writeForced(value: boolean | null) {
  try {
    if (value === null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, value ? '1' : '0');
  } catch {
    /* ignore */
  }
}

function matchNarrow(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia(MQ).matches;
}

/**
 * Companion Mode: auto on narrow viewports, with a manual header toggle
 * so desktop users can preview the thumb-friendly layout anytime.
 *
 * Listeners are bound once; state only updates when the media query flips.
 */
export function useCompanionLayout() {
  const [narrow, setNarrow] = useState(matchNarrow);
  const [forced, setForcedState] = useState<boolean | null>(readForced);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia(MQ);
    const onChange = () => {
      setNarrow((prev) => (prev === mql.matches ? prev : mql.matches));
    };
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  const companion = forced ?? narrow;

  const setCompanionForced = useCallback((next: boolean) => {
    setForcedState(next);
    writeForced(next);
  }, []);

  const clearCompanionForced = useCallback(() => {
    setForcedState(null);
    writeForced(null);
  }, []);

  const toggleCompanion = useCallback(() => {
    setForcedState((prev) => {
      const currentlyOn = prev ?? matchNarrow();
      const next = !currentlyOn;
      writeForced(next);
      return next;
    });
  }, []);

  return {
    companion,
    narrow,
    forced,
    toggleCompanion,
    setCompanionForced,
    clearCompanionForced,
  };
}
