"""Deterministic brand impact scoring — TRIBE v2 edition.

All metrics computed algorithmically from CortexLab outputs.
Based on findings from d'Ascoli et al. 2026 (TRIBE v2 paper).
"""

from __future__ import annotations

from dataclasses import dataclass, field
import math


@dataclass
class BrandReport:
    # ── Composite scores ────────────────────────────────────────────────
    brand_impact_score: float           # 0–100
    recall_score: float                 # 0–100
    attention_retention: float          # 0–100
    # ── New neuroscience-grounded metrics ───────────────────────────────
    multimodal_synergy: float           # 0–100  — gain from combined A+V+T processing
    emotional_signal: float             # 0–100  — TPJ/Angular engagement (emotional salience)
    memory_encoding: float              # 0–100  — Broca+Wernicke sustained = long-term encoding
    cortical_depth: float               # 0–100  — how many processing layers engaged
    language_lateralization: float      # 0–100  — left-hemisphere language dominance
    visual_hierarchy_intact: bool       # V1 peaks before MT (good temporal structure)
    dominant_response: str
    # ── Timeline ────────────────────────────────────────────────────────
    attention_drops: list[float]
    risk_flags: list[str]
    recommendations: list[dict]         # [{title, detail, priority}]
    cognitive_profile: dict
    temporal: dict
    segment_scores: list[dict]
    # ── Peak latency narrative ───────────────────────────────────────────
    peak_times: dict                    # region → TR when it peaked
    processing_order: list[str]         # ordered list of regions by peak time
    # ── Per-dimension deep data ─────────────────────────────────────────
    visual_detail: dict
    auditory_detail: dict
    language_detail: dict
    executive_detail: dict


def compute_brand_report(
    cognitive: dict,
    temporal: dict,
    n_timepoints: int,
) -> BrandReport:
    vc = cognitive["visual_complexity"]
    ad = cognitive["auditory_demand"]
    lp = cognitive["language_processing"]
    el = cognitive["executive_load"]
    ol = cognitive["overall_load"]
    timeline = cognitive.get("timeline", [])
    peak_lats = temporal.get("peak_latencies", {})
    sustained  = temporal.get("sustained_components", {})

    # ── Helpers ─────────────────────────────────────────────────────────
    def lat(*rois: str) -> float:
        vals = [peak_lats[r] for r in rois if r in peak_lats]
        return float(min(vals)) if vals else float(n_timepoints)

    def sust(*rois: str) -> float:
        vals = [sustained[r] for r in rois if r in sustained]
        return float(sum(vals) / len(vals)) if vals else 0.0

    # ── Attention retention ──────────────────────────────────────────────
    executive_penalty = max(0.0, el - 0.70) * 2.2
    raw_attention = (vc * 0.40 + ad * 0.30 + lp * 0.30) - executive_penalty
    attention_retention = float(max(0.0, min(1.0, raw_attention))) * 100

    # ── Recall / memory encoding ─────────────────────────────────────────
    # TRIBE v2 paper: sustained language cortex = long-term encoding.
    # Broca (44/45) for phonological loop; Wernicke/STS for semantic
    broca_sust   = sust("Broca44", "Broca45")
    wernicke_sust = sust("Wernicke", "STS_lang", "Angular")
    memory_encoding = float(min(1.0, (broca_sust + wernicke_sust) * 2.5))
    recall_score = float(min(1.0, lp * 0.55 + memory_encoding * 0.45)) * 100

    # ── Brand impact composite ───────────────────────────────────────────
    brand_impact_score = float(
        0.40 * (attention_retention / 100)
        + 0.35 * (recall_score / 100)
        + 0.15 * (1.0 - executive_penalty)
        + 0.10 * min(1.0, (vc + ad + lp) / 3)
    ) * 100
    brand_impact_score = max(0.0, min(100.0, brand_impact_score))

    # ── Multimodal synergy ────────────────────────────────────────────────
    # Paper: "largest gains are around the temporal-parietal-occipital junction"
    # when all three modalities contribute. Geometric mean × balance factor.
    active_vals = [v for v in [vc, ad, lp] if v > 0.02]
    if len(active_vals) == 3:
        geo_mean = (vc * ad * lp) ** (1.0 / 3.0)
        max_dim  = max(vc, ad, lp)
        synergy_boost = geo_mean / max_dim
        multimodal_synergy = float(min(1.0, geo_mean * synergy_boost * 4.5)) * 100
    elif len(active_vals) == 2:
        geo2 = math.sqrt(active_vals[0] * active_vals[1])
        multimodal_synergy = float(min(1.0, geo2 * 1.8)) * 100 * 0.65  # partial synergy
    else:
        multimodal_synergy = float(max(vc, ad, lp) * 0.25) * 100  # single modality = low

    # ── Emotional signal (TPJ/Angular gyrus) ─────────────────────────────
    # Paper: "TPJ and middle temporal gyrus activate for emotional content"
    angular_sust = sust("Angular", "Wernicke")
    emotional_signal = float(min(1.0, angular_sust * 3.0)) * 100

    # ── Cortical depth ────────────────────────────────────────────────────
    # How many processing hierarchies are meaningfully engaged
    n_active = sum(1 for v in [vc, ad, lp, el] if v > 0.35)
    cortical_depth = (n_active / 4) * 100

    # ── Language lateralization ───────────────────────────────────────────
    # Paper: "correct prediction of higher lateralization to the left hemisphere"
    # We use Broca44 and Broca45 as left-hemisphere anchors (Destrieux LH only)
    broca_sust_strong = sust("Broca44", "Broca45")
    language_lateralization = float(min(1.0, (lp * 0.5 + broca_sust_strong * 3.0))) * 100

    # ── Visual hierarchy ──────────────────────────────────────────────────
    # V1 should peak before MT/V5 (striate → extrastriate signal propagation)
    v1_lat  = lat("V1", "V2_V3")
    mt_lat  = lat("MT_MST", "V_dorsal")
    visual_hierarchy_intact = v1_lat < mt_lat

    # ── Processing order ─────────────────────────────────────────────────
    region_peaks = {
        "Primary Visual (V1)":     lat("V1"),
        "Auditory (A1)":           lat("A1"),
        "Motion (MT+)":            lat("MT_MST"),
        "Language (Broca)":        lat("Broca44", "Broca45"),
        "Language (Wernicke)":     lat("Wernicke"),
        "Executive (DLPFC)":       lat("DLPFC"),
        "Attention (ACC)":         lat("ACC"),
        "Emotion (Angular)":       lat("Angular"),
    }
    processing_order = sorted(region_peaks, key=lambda k: region_peaks[k])
    peak_times = {k: round(v, 1) for k, v in region_peaks.items()}

    # ── Dominant response ────────────────────────────────────────────────
    dims = {"visual": vc, "auditory": ad, "language": lp, "executive": el}
    dominant_response = max(dims, key=lambda k: dims[k])

    # ── Attention drops ──────────────────────────────────────────────────
    attention_drops: list[float] = []
    if timeline:
        loads = [pt["load"] for pt in timeline]
        peak = max(loads) if loads else 1.0
        threshold = peak * 0.68
        attention_drops = [pt["t"] for pt in timeline if pt["load"] < threshold]

    # ── Risk flags ───────────────────────────────────────────────────────
    risk_flags: list[str] = []
    if el > 0.75:
        risk_flags.append(
            f"Cognitive overload (DLPFC load {el:.0%}) — prefrontal engagement is "
            "at the level of effortful decision-making, not effortless attention. "
            "The ad may exhaust viewers before the message lands."
        )
    if ad > 0.65 and vc < 0.45:
        risk_flags.append(
            "Audio is dominating the sensory hierarchy. "
            "Auditory demand exceeds visual stimulation, risking attentional capture "
            "by the soundtrack at the expense of visual brand elements."
        )
    if vc < 0.28:
        risk_flags.append(
            "Low occipital engagement — the visual cortex (V1/V4) shows minimal BOLD response. "
            "Opening frames may be failing to trigger the initial orienting reflex."
        )
    if lp < 0.22:
        risk_flags.append(
            "Broca's area and Wernicke's area are showing weak activation. "
            "Brand messaging (spoken, written, or implied) is not registering as linguistically salient."
        )
    if not visual_hierarchy_intact:
        risk_flags.append(
            "V1 (primary visual) is peaking after MT+ (motion cortex) — "
            "an atypical propagation order suggesting the ad may open with "
            "motion-heavy content before establishing a clear visual anchor."
        )
    if multimodal_synergy < 30:
        risk_flags.append(
            "Low multimodal integration score. The visual, auditory, and language "
            "streams are engaging in isolation rather than reinforcing each other. "
            "Align soundtrack, copy, and visuals to the same moment for maximum impact."
        )
    if len(attention_drops) > n_timepoints * 0.40:
        risk_flags.append(
            f"Attention drops in {len(attention_drops)} out of {n_timepoints} seconds. "
            "More than 40% of the runtime shows below-threshold cortical engagement."
        )

    # ── Recommendations ──────────────────────────────────────────────────
    recommendations: list[dict] = []
    if el > 0.70:
        recommendations.append({
            "title": "Reduce cognitive load in first 5 seconds",
            "detail": (
                "TRIBE v2 shows elevated DLPFC activation early in the video. "
                "Simplify the opening — one visual anchor, one message, no competing text. "
                "The prefrontal cortex should start low and build, not spike immediately."
            ),
            "priority": "high",
        })
    if lp < 0.40:
        recommendations.append({
            "title": "Strengthen language-network encoding",
            "detail": (
                "Inferior frontal gyrus (Broca's area) and superior temporal cortex show "
                "below-median activation. Consider placing the core verbal message "
                "at the temporal midpoint of the video, where language cortex "
                "typically shows peak BOLD response in naturalistic paradigms."
            ),
            "priority": "high" if lp < 0.25 else "medium",
        })
    if multimodal_synergy < 50:
        recommendations.append({
            "title": "Synchronize audio-visual-language events",
            "detail": (
                "The temporal-parietal-occipital junction (TPOJ) shows low multimodal "
                "gain. Per TRIBE v2, maximum synergy occurs when visual cuts, "
                "audio cues, and spoken words co-occur within the same 1–2 second window. "
                "Try aligning the brand reveal with a sonic signature and on-screen text."
            ),
            "priority": "medium",
        })
    if emotional_signal < 40:
        recommendations.append({
            "title": "Add emotionally salient moments",
            "detail": (
                "Angular gyrus (temporo-parietal junction) activation is low — "
                "a predictor of emotional relevance and narrative engagement. "
                "Human faces, social situations, and tension-resolution structures "
                "are the strongest drivers of TPJ/Angular gyrus responses."
            ),
            "priority": "medium",
        })
    if not visual_hierarchy_intact:
        recommendations.append({
            "title": "Establish visual anchor before motion",
            "detail": (
                "MT+ (area V5) is peaking before primary visual cortex V1, "
                "suggesting motion precedes object recognition. "
                "Open with a static or slow-motion brand frame for 1–2 seconds "
                "before introducing dynamic cuts — this respects the natural "
                "striate → extrastriate propagation hierarchy."
            ),
            "priority": "low",
        })
    if vc < 0.30:
        recommendations.append({
            "title": "Increase visual stimulation density",
            "detail": (
                "Occipital cortex (V1/V2/V3) shows low-amplitude BOLD responses. "
                "Increase scene complexity, color contrast, or cut frequency. "
                "Faces, text overlays, and high-contrast product shots reliably "
                "drive V1 and ventral stream engagement."
            ),
            "priority": "low",
        })

    # ── Per-dimension deep detail ────────────────────────────────────────
    visual_peak_tr   = lat("V1", "V2_V3")
    mt_peak_tr       = lat("MT_MST")
    ffc_peak_tr      = lat("V4_FFC")
    visual_detail = {
        "V1_sustained":       round(sust("V1"), 3),
        "MT_sustained":       round(sust("MT_MST"), 3),
        "FFC_sustained":      round(sust("V4_FFC"), 3),
        "V_dorsal_sustained": round(sust("V_dorsal"), 3),
        "V1_peak_tr":         round(visual_peak_tr, 1),
        "MT_peak_tr":         round(mt_peak_tr, 1),
        "fusiform_peak_tr":   round(ffc_peak_tr, 1),
        "hierarchy_intact":   visual_hierarchy_intact,
        "motion_dominance":   round(sust("MT_MST") / max(0.001, sust("V1")), 2),
    }

    auditory_detail = {
        "A1_sustained":      round(sust("A1"), 3),
        "belt_sustained":    round(sust("A_belt"), 3),
        "STS_sustained":     round(sust("STS"), 3),
        "A1_peak_tr":        round(lat("A1"), 1),
        "STS_peak_tr":       round(lat("STS"), 1),
        "auditory_spread":   round(sust("STS") / max(0.001, sust("A1")), 2),
    }

    language_detail = {
        "broca44_sustained":   round(sust("Broca44"), 3),
        "broca45_sustained":   round(sust("Broca45"), 3),
        "wernicke_sustained":  round(sust("Wernicke"), 3),
        "angular_sustained":   round(sust("Angular"), 3),
        "STS_lang_sustained":  round(sust("STS_lang"), 3),
        "broca_peak_tr":       round(lat("Broca44", "Broca45"), 1),
        "wernicke_peak_tr":    round(lat("Wernicke"), 1),
        "angular_peak_tr":     round(lat("Angular"), 1),
        "left_dominance_pct":  round(language_lateralization, 1),
        "phonological_loop":   round(broca_sust * 10, 2),
        "semantic_index":      round(wernicke_sust * 10, 2),
    }

    executive_detail = {
        "DLPFC_sustained":    round(sust("DLPFC"), 3),
        "ACC_sustained":      round(sust("ACC"), 3),
        "FEF_sustained":      round(sust("FEF_SMA"), 3),
        "sFront_sustained":   round(sust("sFront"), 3),
        "DLPFC_peak_tr":      round(lat("DLPFC"), 1),
        "ACC_peak_tr":        round(lat("ACC"), 1),
        "overload_index":     round(max(0.0, el - 0.60) * 5, 2),
        "decision_readiness": round(max(0.0, 1.0 - el) * 100, 1),
    }

    # ── Per-TR segment scores ─────────────────────────────────────────────
    if timeline:
        peak_load = max((pt["load"] for pt in timeline), default=1.0)
        segment_scores = []
        for pt in timeline:
            dims_t = pt.get("dims", {})
            segment_scores.append({
                "t":             pt["t"],
                "attention":     float(min(1.0, pt["load"] / peak_load)) if peak_load > 0 else 0.0,
                "flag":          pt["t"] in attention_drops,
                "visual":        float(dims_t.get("visual_complexity", 0)),
                "auditory":      float(dims_t.get("auditory_demand", 0)),
                "language":      float(dims_t.get("language_processing", 0)),
                "executive":     float(dims_t.get("executive_load", 0)),
            })
    else:
        segment_scores = [
            {"t": float(i), "attention": float(ol),
             "flag": False, "visual": vc, "auditory": ad, "language": lp, "executive": el}
            for i in range(n_timepoints)
        ]

    return BrandReport(
        brand_impact_score=round(brand_impact_score, 1),
        recall_score=round(recall_score, 1),
        attention_retention=round(attention_retention, 1),
        multimodal_synergy=round(multimodal_synergy, 1),
        emotional_signal=round(emotional_signal, 1),
        memory_encoding=round(memory_encoding * 100, 1),
        cortical_depth=round(cortical_depth, 1),
        language_lateralization=round(language_lateralization, 1),
        visual_hierarchy_intact=visual_hierarchy_intact,
        dominant_response=dominant_response,
        attention_drops=attention_drops,
        risk_flags=risk_flags,
        recommendations=recommendations,
        cognitive_profile={
            "visual_complexity":   round(vc, 3),
            "auditory_demand":     round(ad, 3),
            "language_processing": round(lp, 3),
            "executive_load":      round(el, 3),
            "overall_load":        round(ol, 3),
        },
        temporal={
            "peak_latencies":     {k: round(v, 1) for k, v in peak_lats.items()},
            "sustained_components": {k: round(v, 4) for k, v in sustained.items()},
        },
        segment_scores=segment_scores,
        peak_times=peak_times,
        processing_order=processing_order,
        visual_detail=visual_detail,
        auditory_detail=auditory_detail,
        language_detail=language_detail,
        executive_detail=executive_detail,
    )
