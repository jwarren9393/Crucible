import { describe, expect, it } from 'vitest';
import {
  CUSTOM_PRESET_ID,
  SAMPLING_PRESETS,
  matchSamplingPresetId,
  samplingFromPreset,
} from './samplingPresets';

describe('samplingPresets', () => {
  it('includes a named range of presets with descriptions', () => {
    expect(SAMPLING_PRESETS.length).toBeGreaterThanOrEqual(8);
    for (const preset of SAMPLING_PRESETS) {
      expect(preset.label.length).toBeGreaterThan(0);
      expect(preset.summary.length).toBeGreaterThan(10);
      expect(preset.description.length).toBeGreaterThan(40);
      expect(preset.sampling.temperature).toBeGreaterThanOrEqual(0);
      expect(preset.sampling.top_p).toBeGreaterThan(0);
      expect(preset.sampling.max_tokens).toBeGreaterThan(0);
    }
  });

  it('matches each preset’s own sampling values', () => {
    for (const preset of SAMPLING_PRESETS) {
      expect(matchSamplingPresetId(samplingFromPreset(preset))).toBe(
        preset.id,
      );
    }
  });

  it('returns custom when values diverge', () => {
    const base = samplingFromPreset(SAMPLING_PRESETS[0]!);
    expect(
      matchSamplingPresetId({ ...base, temperature: 1.11 }),
    ).toBe(CUSTOM_PRESET_ID);
  });
});
