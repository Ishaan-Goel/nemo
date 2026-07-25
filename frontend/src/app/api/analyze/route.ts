import { NextRequest, NextResponse } from "next/server";

const N_VERTICES = 20484;
const RH_OFFSET = 10242;

const ROI_RANGES: Record<string, [number, number]> = {
  V1:       [0,    200],
  V2_V3:    [200,  520],
  V4_FFC:   [520,  770],
  MT_MST:   [770,  1020],
  V_dorsal: [1020, 1250],
  A1:       [1250, 1350],
  A_belt:   [1350, 1400],
  STS:      [1400, 1650],
  Broca44:  [1650, 1780],
  Broca45:  [1780, 1860],
  Wernicke: [1860, 2200],
  Angular:  [2200, 2600],
  STS_lang: [2600, 2950],
  DLPFC:    [2950, 3500],
  FEF_SMA:  [3500, 3680],
  ACC:      [3680, 4100],
  sFront:   [4100, 4500],
};

const DIM_ROIS = {
  visual_complexity:   ["V1", "V2_V3", "V4_FFC", "MT_MST", "V_dorsal"],
  auditory_demand:     ["A1", "A_belt", "STS"],
  language_processing: ["Broca44", "Broca45", "Wernicke", "Angular", "STS_lang"],
  executive_load:      ["DLPFC", "FEF_SMA", "ACC", "sFront"],
};

function hashSeed(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % 0x7fffffff;
}

function makeRng(seed: number) {
  let s = seed;
  function next(): number {
    s = (s + 0x6d2b79f5) | 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    uniform(lo: number, hi: number): number {
      return lo + next() * (hi - lo);
    },
    uniformN(lo: number, hi: number, n: number): number[] {
      return Array.from({ length: n }, () => lo + next() * (hi - lo));
    },
  };
}

function clamp(v: number, lo = 0, hi = 1): number {
  return Math.max(lo, Math.min(hi, v));
}
function r1(v: number) { return Math.round(v * 10) / 10; }
function r2(v: number) { return Math.round(v * 100) / 100; }
function r3(v: number) { return Math.round(v * 1000) / 1000; }
function r4(v: number) { return Math.round(v * 10000) / 10000; }

function generateDemoData(filename: string, nSegments = 22) {
  const rng = makeRng(hashSeed(filename));

  const framesList: number[][] = [];
  const perSegVis: number[] = [];
  const perSegAud: number[] = [];
  const perSegLang: number[] = [];
  const perSegExec: number[] = [];
  const roiTs: Record<string, number[]> = {};
  for (const roi of Object.keys(ROI_RANGES)) roiTs[roi] = [];

  for (let i = 0; i < nSegments; i++) {
    const t = i / Math.max(nSegments - 1, 1);
    const act = new Float32Array(N_VERTICES).fill(0.08);

    // Visual: sinusoidal peak early
    const vis = 0.35 + 0.55 * Math.abs(Math.sin(t * Math.PI * 1.3));
    for (const roi of DIM_ROIS.visual_complexity) {
      const [st, en] = ROI_RANGES[roi];
      const noise = rng.uniformN(0.80, 1.20, en - st);
      for (let v = 0; v < noise.length; v++) {
        act[st + v] = clamp(vis * noise[v]);
        const rh = st + v + RH_OFFSET;
        if (rh < N_VERTICES) act[rh] = clamp(vis * rng.uniform(0.75, 1.15));
      }
    }

    // Auditory: sustained with rhythmic fluctuation
    const aud = 0.30 + 0.40 * (0.5 + 0.5 * Math.sin(t * Math.PI * 4.5));
    for (const roi of DIM_ROIS.auditory_demand) {
      const [st, en] = ROI_RANGES[roi];
      const noise = rng.uniformN(0.85, 1.15, en - st);
      for (let v = 0; v < noise.length; v++) {
        act[st + v] = clamp(aud * noise[v]);
        const rh = st + v + RH_OFFSET;
        if (rh < N_VERTICES) act[rh] = clamp(aud * rng.uniform(0.80, 1.10));
      }
    }

    // Language: Gaussian peak at t ≈ 0.5
    const lang = 0.75 * Math.exp(-((t - 0.50) ** 2) / 0.045);
    for (const roi of DIM_ROIS.language_processing) {
      const [st, en] = ROI_RANGES[roi];
      const noise = rng.uniformN(0.70, 1.10, en - st);
      for (let v = 0; v < noise.length; v++) {
        act[st + v] = clamp(lang * noise[v]);
        const rh = st + v + RH_OFFSET;
        if (rh < N_VERTICES) act[rh] = clamp(lang * rng.uniform(0.65, 1.05));
      }
    }

    // Executive: rises late
    const exec_ = 0.10 + 0.65 * t ** 1.4;
    for (const roi of DIM_ROIS.executive_load) {
      const [st, en] = ROI_RANGES[roi];
      const noise = rng.uniformN(0.60, 1.10, en - st);
      for (let v = 0; v < noise.length; v++) {
        act[st + v] = clamp(exec_ * noise[v]);
        const rh = st + v + RH_OFFSET;
        if (rh < N_VERTICES) act[rh] = clamp(exec_ * rng.uniform(0.55, 1.05));
      }
    }

    // Low-level background scatter
    for (let v = 0; v < N_VERTICES; v++) {
      if (act[v] < 0.12) act[v] = rng.uniform(0.05, 0.18);
    }

    framesList.push(Array.from(act).map(v => r3(v)));

    perSegVis.push(vis);
    perSegAud.push(aud);
    perSegLang.push(lang);
    perSegExec.push(exec_);

    for (const [roi, [st, en]] of Object.entries(ROI_RANGES)) {
      let sum = 0;
      for (let v = st; v < en; v++) sum += act[v];
      roiTs[roi].push(sum / (en - st));
    }
  }

  // Aggregate cognitive metrics
  const vc  = perSegVis.reduce((a, b) => a + b, 0) / nSegments;
  const ad  = perSegAud.reduce((a, b) => a + b, 0) / nSegments;
  const lp  = perSegLang.reduce((a, b) => a + b, 0) / nSegments;
  const el  = perSegExec.reduce((a, b) => a + b, 0) / nSegments;
  const ol  = (vc + ad + lp) / 3;

  const peakLats: Record<string, number> = {};
  const sustained: Record<string, number> = {};
  for (const [roi, ts] of Object.entries(roiTs)) {
    peakLats[roi] = ts.indexOf(Math.max(...ts));
    sustained[roi] = ts.reduce((a, b) => a + b, 0) / ts.length;
  }

  function lat(...rois: string[]): number {
    const vals = rois.filter(r => r in peakLats).map(r => peakLats[r]);
    return vals.length ? Math.min(...vals) : nSegments;
  }
  function sust(...rois: string[]): number {
    const vals = rois.filter(r => r in sustained).map(r => sustained[r]);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  }

  const executivePenalty = Math.max(0, el - 0.70) * 2.2;
  const attentionRetention = clamp(vc * 0.40 + ad * 0.30 + lp * 0.30 - executivePenalty) * 100;

  const brocaSust     = sust("Broca44", "Broca45");
  const wernickeSust  = sust("Wernicke", "STS_lang", "Angular");
  const memoryEncoding = clamp((brocaSust + wernickeSust) * 2.5) * 100;
  const recallScore    = clamp(lp * 0.55 + (memoryEncoding / 100) * 0.45) * 100;

  const brandImpactScore = clamp(
    0.40 * (attentionRetention / 100) +
    0.35 * (recallScore / 100) +
    0.15 * (1.0 - executivePenalty) +
    0.10 * Math.min(1, (vc + ad + lp) / 3)
  ) * 100;

  let multimodalSynergy: number;
  if (vc > 0.02 && ad > 0.02 && lp > 0.02) {
    const geo = Math.pow(vc * ad * lp, 1 / 3);
    multimodalSynergy = clamp(geo * (geo / Math.max(vc, ad, lp)) * 4.5) * 100;
  } else {
    multimodalSynergy = Math.max(vc, ad, lp) * 0.25 * 100;
  }

  const emotionalSignal       = clamp(sust("Angular", "Wernicke") * 3.0) * 100;
  const corticalDepth         = ([vc, ad, lp, el].filter(v => v > 0.35).length / 4) * 100;
  const languageLateralization = clamp(lp * 0.5 + sust("Broca44", "Broca45") * 3.0) * 100;
  const visualHierarchyIntact = lat("V1", "V2_V3") < lat("MT_MST", "V_dorsal");

  const regionPeaks: Record<string, number> = {
    "Primary Visual (V1)": lat("V1"),
    "Auditory (A1)":       lat("A1"),
    "Motion (MT+)":        lat("MT_MST"),
    "Language (Broca)":    lat("Broca44", "Broca45"),
    "Language (Wernicke)": lat("Wernicke"),
    "Executive (DLPFC)":   lat("DLPFC"),
    "Attention (ACC)":     lat("ACC"),
    "Emotion (Angular)":   lat("Angular"),
  };
  const processingOrder = Object.keys(regionPeaks).sort((a, b) => regionPeaks[a] - regionPeaks[b]);
  const peakTimes: Record<string, number> = {};
  for (const [k, v] of Object.entries(regionPeaks)) peakTimes[k] = r1(v);

  const dominantResponse = (["visual", "auditory", "language", "executive"] as const)
    .reduce((best, k) => ({ visual: vc, auditory: ad, language: lp, executive: el }[k] > { visual: vc, auditory: ad, language: lp, executive: el }[best] ? k : best), "visual" as "visual" | "auditory" | "language" | "executive");

  const timeline = perSegVis.map((_, idx) => ({
    t: idx,
    load: perSegVis[idx] * 0.4 + perSegAud[idx] * 0.3 + perSegLang[idx] * 0.3,
    dims: {
      visual_complexity:   perSegVis[idx],
      auditory_demand:     perSegAud[idx],
      language_processing: perSegLang[idx],
      executive_load:      perSegExec[idx],
    },
  }));

  const peakLoad = Math.max(...timeline.map(p => p.load));
  const threshold = peakLoad * 0.68;
  const attentionDrops = timeline.filter(p => p.load < threshold).map(p => p.t);

  const riskFlags: string[] = [];
  if (el > 0.75) riskFlags.push(`Cognitive overload (DLPFC load ${(el * 100).toFixed(0)}%) — prefrontal engagement at decision-making level. The ad may exhaust viewers before the message lands.`);
  if (ad > 0.65 && vc < 0.45) riskFlags.push("Audio is dominating the sensory hierarchy. Auditory demand exceeds visual stimulation, risking attentional capture by the soundtrack.");
  if (vc < 0.28) riskFlags.push("Low occipital engagement — visual cortex (V1/V4) shows minimal BOLD response. Opening frames may be failing to trigger the initial orienting reflex.");
  if (lp < 0.22) riskFlags.push("Broca's area and Wernicke's area showing weak activation. Brand messaging is not registering as linguistically salient.");
  if (!visualHierarchyIntact) riskFlags.push("V1 (primary visual) is peaking after MT+ (motion cortex) — atypical propagation order suggesting the ad opens with motion before a visual anchor.");
  if (multimodalSynergy < 30) riskFlags.push("Low multimodal integration score. Visual, auditory, and language streams engaging in isolation rather than reinforcing each other.");
  if (attentionDrops.length > nSegments * 0.40) riskFlags.push(`Attention drops in ${attentionDrops.length} of ${nSegments} segments. More than 40% of runtime shows below-threshold cortical engagement.`);

  const recommendations: { title: string; detail: string; priority: "high" | "medium" | "low" }[] = [];
  if (el > 0.70) recommendations.push({ title: "Reduce cognitive load in first 5 seconds", detail: "TRIBE v2 shows elevated DLPFC activation early. Simplify the opening — one visual anchor, one message. The prefrontal cortex should start low and build.", priority: "high" });
  if (lp < 0.40) recommendations.push({ title: "Strengthen language-network encoding", detail: "Inferior frontal gyrus (Broca's area) and superior temporal cortex show below-median activation. Place core verbal message at the temporal midpoint.", priority: lp < 0.25 ? "high" : "medium" });
  if (multimodalSynergy < 50) recommendations.push({ title: "Synchronize audio-visual-language events", detail: "TPOJ shows low multimodal gain. Maximum synergy occurs when visual cuts, audio cues, and spoken words co-occur within 1–2 second windows. Align brand reveal with a sonic signature and on-screen text.", priority: "medium" });
  if (emotionalSignal < 40) recommendations.push({ title: "Add emotionally salient moments", detail: "Angular gyrus (TPJ) activation is low — a predictor of emotional relevance. Human faces, social situations, and tension-resolution structures are the strongest TPJ drivers.", priority: "medium" });
  if (!visualHierarchyIntact) recommendations.push({ title: "Establish visual anchor before motion", detail: "MT+ peaking before V1 suggests motion precedes object recognition. Open with a static brand frame for 1–2 seconds before introducing dynamic cuts.", priority: "low" });

  const segmentScores = timeline.map(pt => ({
    t: pt.t,
    attention: peakLoad > 0 ? clamp(pt.load / peakLoad) : 0,
    flag: attentionDrops.includes(pt.t),
    visual: pt.dims.visual_complexity,
    auditory: pt.dims.auditory_demand,
    language: pt.dims.language_processing,
    executive: pt.dims.executive_load,
  }));

  const report = {
    brand_impact_score: r1(clamp(brandImpactScore, 0, 100)),
    recall_score:       r1(clamp(recallScore, 0, 100)),
    attention_retention: r1(clamp(attentionRetention, 0, 100)),
    multimodal_synergy: r1(clamp(multimodalSynergy, 0, 100)),
    emotional_signal:   r1(clamp(emotionalSignal, 0, 100)),
    memory_encoding:    r1(clamp(memoryEncoding, 0, 100)),
    cortical_depth:     r1(clamp(corticalDepth, 0, 100)),
    language_lateralization: r1(clamp(languageLateralization, 0, 100)),
    visual_hierarchy_intact: visualHierarchyIntact,
    dominant_response: dominantResponse,
    attention_drops: attentionDrops,
    risk_flags: riskFlags,
    recommendations,
    cognitive_profile: {
      visual_complexity:   r3(vc),
      auditory_demand:     r3(ad),
      language_processing: r3(lp),
      executive_load:      r3(el),
      overall_load:        r3(ol),
    },
    temporal: {
      peak_latencies: Object.fromEntries(Object.entries(peakLats).map(([k, v]) => [k, r1(v)])),
      sustained_components: Object.fromEntries(Object.entries(sustained).map(([k, v]) => [k, r4(v)])),
    },
    segment_scores: segmentScores,
    peak_times: peakTimes,
    processing_order: processingOrder,
    visual_detail: {
      V1_sustained:       r3(sust("V1")),
      MT_sustained:       r3(sust("MT_MST")),
      FFC_sustained:      r3(sust("V4_FFC")),
      V_dorsal_sustained: r3(sust("V_dorsal")),
      V1_peak_tr:         r1(lat("V1", "V2_V3")),
      MT_peak_tr:         r1(lat("MT_MST")),
      fusiform_peak_tr:   r1(lat("V4_FFC")),
      hierarchy_intact:   visualHierarchyIntact,
      motion_dominance:   r2(sust("MT_MST") / Math.max(0.001, sust("V1"))),
    },
    auditory_detail: {
      A1_sustained:    r3(sust("A1")),
      belt_sustained:  r3(sust("A_belt")),
      STS_sustained:   r3(sust("STS")),
      A1_peak_tr:      r1(lat("A1")),
      STS_peak_tr:     r1(lat("STS")),
      auditory_spread: r2(sust("STS") / Math.max(0.001, sust("A1"))),
    },
    language_detail: {
      broca44_sustained:  r3(sust("Broca44")),
      broca45_sustained:  r3(sust("Broca45")),
      wernicke_sustained: r3(sust("Wernicke")),
      angular_sustained:  r3(sust("Angular")),
      STS_lang_sustained: r3(sust("STS_lang")),
      broca_peak_tr:      r1(lat("Broca44", "Broca45")),
      wernicke_peak_tr:   r1(lat("Wernicke")),
      angular_peak_tr:    r1(lat("Angular")),
      left_dominance_pct: r1(languageLateralization),
      phonological_loop:  r2(brocaSust * 10),
      semantic_index:     r2(wernickeSust * 10),
    },
    executive_detail: {
      DLPFC_sustained:   r3(sust("DLPFC")),
      ACC_sustained:     r3(sust("ACC")),
      FEF_sustained:     r3(sust("FEF_SMA")),
      sFront_sustained:  r3(sust("sFront")),
      DLPFC_peak_tr:     r1(lat("DLPFC")),
      ACC_peak_tr:       r1(lat("ACC")),
      overload_index:    r2(Math.max(0, el - 0.60) * 5),
      decision_readiness: r1(Math.max(0, 1.0 - el) * 100),
    },
  };

  return { frames: framesList, report };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const filename = String(body.filename ?? "video.mp4");
    const { frames, report } = generateDemoData(filename);
    return NextResponse.json({ frames, report });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
