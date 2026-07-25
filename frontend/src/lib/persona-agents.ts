// Deterministic persona agent comment generator.
// No LLM — derives contextual comments from cognitive load scores + persona traits.

export interface PersonaAgent {
  name: string;
  title: string;
  generation: string;
  industry: string;
  gender: string;
}

type CognitiveKey = "visual_complexity" | "auditory_demand" | "language_processing" | "executive_load";

interface CognitiveProfile {
  visual_complexity: number;
  auditory_demand: number;
  language_processing: number;
  executive_load: number;
}

// Comment banks keyed by what's happening in the brain
const COMMENTS: Record<string, string[]> = {
  high_visual: [
    "The visuals are hitting hard right now.",
    "Really strong creative in this section.",
    "Can't look away — very kinetic.",
    "Visually overwhelming but in a good way.",
  ],
  low_visual: [
    "The creative feels flat here.",
    "Nothing visually grabbing me.",
    "The pacing is too slow — losing me.",
    "Could use a stronger visual hook.",
  ],
  high_audio: [
    "The music is doing a lot of work here.",
    "Sound design is distracting from the message.",
    "Audio is loud but in a good way.",
    "The voiceover is compelling.",
  ],
  high_language: [
    "The messaging just landed for me.",
    "That line is going to stick.",
    "Clear and punchy — nice.",
    "Brand message is coming through.",
  ],
  low_language: [
    "What's this ad even saying?",
    "Messaging is buried — I'd miss it on a scroll.",
    "Unclear value prop at this point.",
  ],
  high_executive: [
    "Too much happening at once — I'm losing the thread.",
    "Cognitive overload. Needs to breathe more.",
    "This is asking a lot of the viewer.",
    "Slow down — too dense.",
  ],
  attention_drop: [
    "I mentally checked out here.",
    "This is where I'd scroll past.",
    "Lost the plot for a second.",
    "Pacing killed the momentum.",
  ],
  strong_overall: [
    "This one's got something.",
    "I'd actually share this.",
    "Strong. Feels authentic.",
    "Yeah, this works for me.",
  ],
  weak_overall: [
    "Not sure who this is for.",
    "Feels generic — nothing stands out.",
    "I've seen this before.",
    "Wouldn't stop my scroll.",
  ],
};

function pick(arr: string[], seed: number): string {
  return arr[Math.abs(seed) % arr.length];
}

function deriveKey(profile: CognitiveProfile, seed: number): string {
  const { visual_complexity: vc, auditory_demand: ad, language_processing: lp, executive_load: el } = profile;
  const overall = (vc + lp) / 2 - el * 0.4;

  if (el > 0.72) return "high_executive";
  if (seed % 7 === 0 && overall < 0.35) return "attention_drop";
  if (vc > 0.65) return "high_visual";
  if (vc < 0.30) return "low_visual";
  if (lp > 0.60) return "high_language";
  if (lp < 0.25) return "low_language";
  if (ad > 0.60) return "high_audio";
  if (overall > 0.55) return "strong_overall";
  return "weak_overall";
}

export function generateAgentComment(
  persona: PersonaAgent,
  profile: CognitiveProfile,
  frameIndex: number
): string {
  const seed = frameIndex * 31 + persona.name.charCodeAt(0);
  const key = deriveKey(profile, seed);
  return pick(COMMENTS[key], seed + frameIndex);
}

export function pickPersonas(allPersonas: any[], n: number, seed: number): PersonaAgent[] {
  // Deterministic shuffle using seed
  const shuffled = [...allPersonas].sort((a, b) => {
    const ha = (a.user_metadata?.personaId ?? 0) * seed % 997;
    const hb = (b.user_metadata?.personaId ?? 0) * seed % 997;
    return ha - hb;
  });
  return shuffled.slice(0, n).map((p) => {
    const m = p.user_metadata ?? p;
    return {
      name: p.name ?? m.name ?? "Unknown",
      title: m.title ?? "Professional",
      generation: m.demographics?.generation ?? "Millennial",
      industry: m.professional?.primaryIndustry ?? "Technology",
      gender: m.demographics?.gender ?? "Unknown",
    };
  });
}

// Sentiment: simple score from cognitive profile
export function sentimentLabel(profile: CognitiveProfile): "full" | "partial" | "ignore" {
  const score = (profile.visual_complexity + profile.language_processing) / 2 - profile.executive_load * 0.5;
  if (score > 0.5) return "full";
  if (score > 0.25) return "partial";
  return "ignore";
}
