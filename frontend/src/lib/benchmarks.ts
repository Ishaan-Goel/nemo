// Category benchmark fingerprints for the Neural Fingerprint radar.
// Axis order matches NeuralFingerprintSection: Visual, Auditory, Language,
// Executive, Emotion, Memory, Synergy, Attention.

import type { BrandReport } from "./reports";

export const FINGERPRINT_AXES = [
  { key: "visual",    axis: "Visual",    full: "Visual Cortex",       color: "#0088ff" },
  { key: "auditory",  axis: "Auditory",  full: "Auditory Cortex",     color: "#cc00ff" },
  { key: "language",  axis: "Language",  full: "Language Network",    color: "#ff7700" },
  { key: "executive", axis: "Executive", full: "Executive PFC",       color: "#ff2222" },
  { key: "emotion",   axis: "Emotion",   full: "Emotional Signal",    color: "#ffaa00" },
  { key: "memory",    axis: "Memory",    full: "Memory Encoding",     color: "#ff44aa" },
  { key: "synergy",   axis: "Synergy",   full: "AV Synergy",          color: "#44ffcc" },
  { key: "attention", axis: "Attention", full: "Attention Retention", color: "#44ff88" },
] as const;

export type FingerprintVector = Record<(typeof FINGERPRINT_AXES)[number]["key"], number>;

export function fingerprintFromReport(report: BrandReport): FingerprintVector {
  const cp = report.cognitive_profile;
  return {
    visual:    Math.round((cp.visual_complexity ?? 0) * 100),
    auditory:  Math.round((cp.auditory_demand ?? 0) * 100),
    language:  Math.round((cp.language_processing ?? 0) * 100),
    executive: Math.round((cp.executive_load ?? 0) * 100),
    emotion:   Math.round(report.emotional_signal ?? 0),
    memory:    Math.round(report.memory_encoding ?? 0),
    synergy:   Math.round(report.multimodal_synergy ?? 0),
    attention: Math.round(report.attention_retention ?? 0),
  };
}

export interface Benchmark {
  id: string;
  label: string;
  blurb: string;
  vector: FingerprintVector;
}

// Averages hand-tuned to reflect what actually wins in each vertical.
export const BENCHMARKS: Benchmark[] = [
  {
    id: "generic",
    label: "High-performing (generic)",
    blurb: "Cross-category average of top-quartile brand videos.",
    vector: { visual: 48, auditory: 42, language: 38, executive: 35, emotion: 44, memory: 40, synergy: 50, attention: 55 },
  },
  {
    id: "cpg",
    label: "CPG / Food & Beverage",
    blurb: "Appetite appeal — high visual & emotional load, light on language.",
    vector: { visual: 62, auditory: 38, language: 28, executive: 26, emotion: 58, memory: 44, synergy: 55, attention: 60 },
  },
  {
    id: "auto",
    label: "Automotive",
    blurb: "Motion-forward, aspirational — strong visual/synergy, elevated attention.",
    vector: { visual: 66, auditory: 48, language: 32, executive: 38, emotion: 50, memory: 42, synergy: 60, attention: 58 },
  },
  {
    id: "saas",
    label: "SaaS / Tech",
    blurb: "Message-led — language and executive dominate, visual restrained.",
    vector: { visual: 40, auditory: 36, language: 56, executive: 50, emotion: 32, memory: 52, synergy: 44, attention: 48 },
  },
  {
    id: "finance",
    label: "Finance / Insurance",
    blurb: "Trust and clarity — high language & memory, low arousal.",
    vector: { visual: 38, auditory: 34, language: 58, executive: 44, emotion: 36, memory: 56, synergy: 42, attention: 52 },
  },
  {
    id: "beauty",
    label: "Beauty / Fashion",
    blurb: "Sensory and aspirational — peak visual & emotion, low executive load.",
    vector: { visual: 68, auditory: 40, language: 26, executive: 24, emotion: 62, memory: 38, synergy: 54, attention: 62 },
  },
  {
    id: "pharma",
    label: "Pharma / Health",
    blurb: "Information-dense — language & memory carry it, emotion measured.",
    vector: { visual: 42, auditory: 44, language: 60, executive: 48, emotion: 40, memory: 58, synergy: 46, attention: 50 },
  },
  {
    id: "entertainment",
    label: "Entertainment / Gaming",
    blurb: "Maximal arousal — everything runs hot, especially synergy & attention.",
    vector: { visual: 64, auditory: 58, language: 40, executive: 42, emotion: 60, memory: 46, synergy: 64, attention: 66 },
  },
];

export function getBenchmark(id: string | undefined): Benchmark {
  return BENCHMARKS.find((b) => b.id === id) ?? BENCHMARKS[0];
}
