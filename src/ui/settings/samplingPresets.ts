import type { NanoGptSampling } from '../../services/nanogptService';

export const CUSTOM_PRESET_ID = 'custom';

export interface SamplingPreset {
  id: string;
  label: string;
  /** One-line blurb for the dropdown. */
  summary: string;
  /** Full explanation shown under the selector. */
  description: string;
  sampling: Required<
    Pick<NanoGptSampling, 'temperature' | 'top_p' | 'max_tokens'>
  > &
    Pick<NanoGptSampling, 'frequency_penalty' | 'presence_penalty'>;
}

/**
 * Curated voice-box presets for scene prose / NPC dialogue.
 * Numbers are starting points — pick a vibe, then nudge if you want.
 */
export const SAMPLING_PRESETS: SamplingPreset[] = [
  {
    id: 'crucible-default',
    label: 'Crucible Default',
    summary: 'Balanced city fiction — the stock Crucible feel.',
    description:
      'The app’s original defaults. Temperature is warm enough for lived-in dialogue and sensory detail without going off the rails. Top P stays wide so the model can reach for natural phrasing. Max tokens (~900) fits a typical scene beat or exchange. Use this when you want reliable, versatile scene writing and don’t want to think about knobs.',
    sampling: {
      temperature: 0.85,
      top_p: 0.95,
      max_tokens: 900,
      frequency_penalty: 0,
      presence_penalty: 0,
    },
  },
  {
    id: 'grounded-chronicle',
    label: 'Grounded Chronicle',
    summary: 'Steady, factual voice for digests and news.',
    description:
      'Lower temperature keeps the model on the rails: clearer cause-and-effect, fewer flourishes, less invented digression. Slightly tighter Top P reduces wild word choices. Good for Chronicler digests, rumor write-ups, or any beat where you want the prose to sound like a reliable narrator summarizing what the sim already knows — not a poet inventing weather for fun.',
    sampling: {
      temperature: 0.45,
      top_p: 0.85,
      max_tokens: 700,
      frequency_penalty: 0.1,
      presence_penalty: 0,
    },
  },
  {
    id: 'focused-dialogue',
    label: 'Focused Dialogue',
    summary: 'Coherent NPC talk with light personality.',
    description:
      'Mid-low creativity tuned for conversation. Characters stay in voice and finish thoughts; slang and subtext still show up, but tangents and purple metaphors are rarer. A light frequency penalty discourages repeating the same filler phrases. Ideal when a scene is mostly back-and-forth and you care more about clarity than lush description.',
    sampling: {
      temperature: 0.65,
      top_p: 0.9,
      max_tokens: 800,
      frequency_penalty: 0.2,
      presence_penalty: 0.1,
    },
  },
  {
    id: 'literary-prose',
    label: 'Literary Prose',
    summary: 'Richer sentences, more sensory detail.',
    description:
      'Warmer temperature and a generous token budget encourage longer, more textured paragraphs — atmosphere, gesture, interiority. Presence penalty nudges the model toward new images instead of recycling the same three metaphors. Use when you want the voice box to paint the room and the mood, not just deliver plot lines.',
    sampling: {
      temperature: 0.95,
      top_p: 0.95,
      max_tokens: 1400,
      frequency_penalty: 0.15,
      presence_penalty: 0.35,
    },
  },
  {
    id: 'noir-atmosphere',
    label: 'Noir Atmosphere',
    summary: 'Moody, concrete, a little hard-boiled.',
    description:
      'Moderate-high temperature for attitude and shadow, with Top P reined in so imagery stays sharp instead of surreal soup. Frequency penalty cuts down on cliché stacking (“rain-slick streets” on loop). Strong for Modern Metro nights, tense meetings, and scenes where tone matters as much as information.',
    sampling: {
      temperature: 0.9,
      top_p: 0.88,
      max_tokens: 1000,
      frequency_penalty: 0.35,
      presence_penalty: 0.25,
    },
  },
  {
    id: 'balanced-drama',
    label: 'Balanced Drama',
    summary: 'Emotional scenes without melodrama spirals.',
    description:
      'A middle path between Focused Dialogue and Literary Prose. Enough heat for stakes and feeling; enough restraint that arguments don’t explode into soap-opera monologues. Slight presence penalty keeps emotional beats from repeating the same beat three ways. A solid everyday preset for relationship scenes and confrontations.',
    sampling: {
      temperature: 0.8,
      top_p: 0.92,
      max_tokens: 1100,
      frequency_penalty: 0.1,
      presence_penalty: 0.2,
    },
  },
  {
    id: 'punchy-short',
    label: 'Punchy & Short',
    summary: 'Tight replies; fewer walls of text.',
    description:
      'Lower max tokens and a bit of frequency penalty push toward shorter, sharper beats — useful when scenes feel bloated or you want snappy NPC replies. Temperature stays moderate so lines still sound human. If generations cut off mid-sentence, bump max tokens or switch to Long Scene.',
    sampling: {
      temperature: 0.75,
      top_p: 0.9,
      max_tokens: 450,
      frequency_penalty: 0.25,
      presence_penalty: 0.15,
    },
  },
  {
    id: 'long-scene',
    label: 'Long Scene',
    summary: 'Room for extended exchanges and set pieces.',
    description:
      'Same creative warmth as Crucible Default, but with a much larger token ceiling so the model can sustain a longer scene without stopping early. Does not by itself make prose “better” — it only allows more length. Pair with Literary Prose or Noir if you also want denser style.',
    sampling: {
      temperature: 0.85,
      top_p: 0.95,
      max_tokens: 2200,
      frequency_penalty: 0.05,
      presence_penalty: 0.1,
    },
  },
  {
    id: 'wild-improv',
    label: 'Wild Improvisation',
    summary: 'Surprising, sideways, high-variance prose.',
    description:
      'High temperature + open Top P deliberately invites unexpected turns, odd metaphors, and bold NPC choices. Presence penalty helps it keep inventing rather than looping. Great for playful Loom experiments; less great when you need faithful, grounded recounting of sim state. Expect occasional mess — that’s the point.',
    sampling: {
      temperature: 1.25,
      top_p: 0.98,
      max_tokens: 1200,
      frequency_penalty: 0.2,
      presence_penalty: 0.55,
    },
  },
  {
    id: 'precise-extract',
    label: 'Precise / Low Drift',
    summary: 'Stay literal; minimize creative wander.',
    description:
      'Very low temperature and tighter Top P for when you want the model to stick closely to briefing facts and instructions — useful if a chatty model keeps inventing lore or ignoring constraints. Shorter max tokens reduce rambling. Not the most evocative voice; think “careful clerk,” not “novelist.”',
    sampling: {
      temperature: 0.25,
      top_p: 0.8,
      max_tokens: 600,
      frequency_penalty: 0,
      presence_penalty: 0,
    },
  },
];

export function findSamplingPreset(id: string): SamplingPreset | undefined {
  return SAMPLING_PRESETS.find((p) => p.id === id);
}

/** Match a sampling object to a preset (within small float tolerance). */
export function matchSamplingPresetId(
  sampling: NanoGptSampling,
): string {
  const temp = sampling.temperature ?? 0.85;
  const topP = sampling.top_p ?? 0.95;
  const maxTokens = sampling.max_tokens ?? 900;
  const freq = sampling.frequency_penalty ?? 0;
  const pres = sampling.presence_penalty ?? 0;

  const near = (a: number, b: number, eps = 0.001) => Math.abs(a - b) <= eps;

  for (const preset of SAMPLING_PRESETS) {
    const s = preset.sampling;
    if (
      near(temp, s.temperature) &&
      near(topP, s.top_p) &&
      maxTokens === s.max_tokens &&
      near(freq, s.frequency_penalty ?? 0) &&
      near(pres, s.presence_penalty ?? 0)
    ) {
      return preset.id;
    }
  }
  return CUSTOM_PRESET_ID;
}

export function samplingFromPreset(preset: SamplingPreset): NanoGptSampling {
  return { ...preset.sampling };
}
