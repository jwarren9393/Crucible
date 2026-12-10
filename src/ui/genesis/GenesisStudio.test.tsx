/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { SimClient } from '../simClient';
import { GenesisStudio } from './GenesisStudio';
import {
  ATTR_BUDGET,
  ATTR_DEFAULT,
  ATTR_KEYS,
  ATTR_MAX,
  defaultPersonaForm,
} from './StepPersona';

vi.mock('../../db/worlds', () => ({
  saveWorld: vi.fn(async () => ({ id: 'world_test' })),
}));

describe('GenesisStudio & StepPersona', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    vi.spyOn(SimClient, 'createDefault').mockImplementation(() =>
      SimClient.createInline(),
    );
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('starts persona attributes at 3 with unspent budget and expanded traits', () => {
    const form = defaultPersonaForm(null);
    expect(ATTR_KEYS).toContain('looks');
    expect(ATTR_KEYS).toContain('intelligence');
    for (const k of ATTR_KEYS) {
      expect(form.attributes[k]).toBe(ATTR_DEFAULT);
    }
    const sum = ATTR_KEYS.reduce((acc, k) => acc + form.attributes[k], 0);
    expect(sum).toBe(21);
    expect(sum).toBeLessThan(ATTR_BUDGET);
  });

  it('allows free forward navigation to Step 5 Persona and Max All (10) cheat', async () => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <GenesisStudio />
        </MemoryRouter>,
      );
    });

    // Step 1 pressure sliders must not be wrapped in <label>
    const step1Ranges = Array.from(
      container.querySelectorAll('input[type="range"]'),
    );
    expect(step1Ranges.length).toBe(4);
    for (const slider of step1Ranges) {
      expect(slider.closest('label')).toBeNull();
    }

    // Jump straight from Step 1 -> Step 5 Persona via stepper
    const stepButtons = Array.from(
      container.querySelectorAll('nav[aria-label="Genesis steps"] button'),
    );
    const personaTab = stepButtons.find((b) =>
      b.textContent?.includes('Persona'),
    );
    expect(personaTab).toBeTruthy();

    await act(async () => {
      personaTab!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    // Wait for async runGenesis() inside goToStep(5)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(container.textContent).toContain('Blank-Slate Persona');
    expect(container.textContent).toContain(`21 / ${ATTR_BUDGET}`);
    expect(container.textContent).toContain('Looks');
    expect(container.textContent).toContain('Intelligence');

    // Step 5 attribute sliders must not be wrapped in <label>
    const personaRanges = Array.from(
      container.querySelectorAll('input[type="range"]'),
    );
    expect(personaRanges.length).toBe(ATTR_KEYS.length);
    for (const slider of personaRanges) {
      expect(slider.closest('label')).toBeNull();
    }

    // Click Max All (10) cheat button
    const maxBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Max All (10)'),
    );
    expect(maxBtn).toBeTruthy();

    await act(async () => {
      maxBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(container.textContent).toContain(
      `${ATTR_KEYS.length * ATTR_MAX} / ${ATTR_BUDGET} · Cheat`,
    );
    for (const slider of personaRanges) {
      expect((slider as HTMLInputElement).value).toBe(String(ATTR_MAX));
    }

    // Click Reset (3) button
    const resetBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.includes(`Reset (${ATTR_DEFAULT})`),
    );
    expect(resetBtn).toBeTruthy();
    await act(async () => {
      resetBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(container.textContent).toContain(`21 / ${ATTR_BUDGET}`);
  });
});
