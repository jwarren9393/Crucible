/** @vitest-environment happy-dom */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { Home } from './Home';

vi.mock('../../db', async () => {
  const actual = await vi.importActual<typeof import('../../db')>('../../db');
  return {
    ...actual,
    listWorlds: vi.fn(async () => []),
    exportBackup: vi.fn(),
    exportBackupJson: vi.fn(() => '{}'),
    importBackup: vi.fn(),
    parseBackupJson: vi.fn(),
    deleteWorld: vi.fn(),
  };
});

describe('Home render stability (desktop /)', () => {
  let container: HTMLDivElement;
  let root: Root;
  let originalMatchMedia: typeof window.matchMedia;

  beforeEach(() => {
    // React 19 act() support under happy-dom
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    originalMatchMedia = window.matchMedia;
    // Desktop viewport (>820px): Companion matchMedia must not fire loops.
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
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    window.matchMedia = originalMatchMedia;
    vi.clearAllTimers();
  });

  it('settles with bounded renders and no runaway timers on empty worlds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });

    let renders = 0;
    function Probe() {
      renders += 1;
      return <Home />;
    }

    await act(async () => {
      root.render(
        <MemoryRouter>
          <Probe />
        </MemoryRouter>,
      );
    });

    // Flush the listWorlds effect + any microtasks.
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    const rendersAfterSettle = renders;

    // Idle window — a leak would keep climbing.
    await act(async () => {
      vi.advanceTimersByTime(2_000);
      await Promise.resolve();
    });

    expect(renders).toBe(rendersAfterSettle);
    expect(renders).toBeLessThanOrEqual(8);
    expect(container.textContent).toContain('No worlds yet');
    expect(container.textContent).toContain('Settings');

    // No pending intervals/timeouts from Home itself.
    expect(vi.getTimerCount()).toBe(0);

    vi.useRealTimers();
  });
});
