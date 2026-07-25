"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo, Suspense } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import { LineChart, Line, XAxis, YAxis, Tooltip, ReferenceArea, ResponsiveContainer } from "recharts";
import { Upload, AlertTriangle, CheckCircle, ArrowLeft, Download, Share2, History, GitCompare, Trash2, X } from "lucide-react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  generateAgentComment,
  pickPersonas,
  sentimentLabel,
  type PersonaAgent,
} from "@/lib/persona-agents";
import type { BrandReport, SegmentScore } from "@/lib/reports";
import { saveReport, listReports, deleteReport, encodeReportForShare, type StoredReport } from "@/lib/reports";
import { BENCHMARKS, getBenchmark, fingerprintFromReport, FINGERPRINT_AXES } from "@/lib/benchmarks";

const BrainVisualization = dynamic(
  () => import("@/components/brain-3d").then((m) => m.BrainVisualization),
  { ssr: false }
);

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8001";

// ── types shared with lib/reports so History + Compare can reuse them ────────────

type Phase = "idle" | "uploading" | "running" | "done" | "error";

// ── small helpers ─────────────────────────────────────────────────────────────
function PlainChip({ text }: { text: string }) {
  return (
    <span style={{
      display: "inline-block", fontSize: 8, letterSpacing: 0.3, padding: "2px 6px",
      background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
      color: "rgba(255,255,255,0.35)", marginLeft: 6, verticalAlign: "middle", borderRadius: 2,
    }}>
      {text}
    </span>
  );
}

function StatusBadge({ value, thresholds }: { value: number; thresholds: [number, number] }) {
  const [lo, hi] = thresholds;
  const color = value >= hi ? "#44ff88" : value >= lo ? "#ffaa00" : "#ff4444";
  const label = value >= hi ? "STRONG" : value >= lo ? "MODERATE" : "WEAK";
  return (
    <span style={{
      fontSize: 7, padding: "2px 6px", background: `${color}18`,
      border: `1px solid ${color}44`, color, letterSpacing: 1, borderRadius: 2, marginLeft: 8,
    }}>
      {label}
    </span>
  );
}

function SustainedBar({ label, plain, value, color, peakTr }: {
  label: string; plain: string; value: number; color: string; peakTr?: number;
}) {
  const pct = Math.min(100, Math.round(value * 500));
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 5 }}>
        <span style={{ fontSize: 11, color: "#fff", fontWeight: "bold" }}>{label}</span>
        <PlainChip text={plain} />
        {peakTr !== undefined && (
          <span style={{ marginLeft: "auto", fontSize: 9, color: "rgba(255,255,255,0.3)" }}>
            peaks {peakTr.toFixed(0)}s
          </span>
        )}
      </div>
      <div style={{ height: 3, background: "rgba(255,255,255,0.07)" }}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 1.2, ease: "easeOut" }}
          style={{ height: "100%", background: color, boxShadow: `0 0 6px ${color}66` }}
        />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 3 }}>
        <span style={{ fontSize: 8, color: "rgba(255,255,255,0.28)" }}>{(value * 100).toFixed(2)}% mean BOLD</span>
        <span style={{ fontSize: 8, color }}>
          {pct < 20 ? "Minimal" : pct < 45 ? "Moderate" : pct < 70 ? "Strong" : "Dominant"}
        </span>
      </div>
    </div>
  );
}

function SectionHeader({ label }: { label: string }) {
  return (
    <div style={{
      fontSize: 9, letterSpacing: 3, color: "rgba(255,255,255,0.3)",
      marginBottom: 20, display: "flex", alignItems: "center", gap: 10,
    }}>
      <div style={{ width: 18, height: 1, background: "rgba(255,255,255,0.15)" }} />
      {label}
    </div>
  );
}

// ── brain timeline scrubber ───────────────────────────────────────────────────
const DIM_COLORS = {
  visual:    "#0088ff",
  auditory:  "#cc00ff",
  language:  "#ff7700",
  executive: "#ff2222",
} as const;
type DimKey = keyof typeof DIM_COLORS;

function dominantDim(s: SegmentScore): DimKey {
  const vals: [DimKey, number][] = [
    ["visual", s.visual], ["auditory", s.auditory],
    ["language", s.language], ["executive", s.executive],
  ];
  return vals.reduce((a, b) => b[1] > a[1] ? b : a)[0];
}

function BrainTimeline({
  allFrames, segmentScores, selectedSeg, onSelect, width,
}: {
  allFrames: number[][];
  segmentScores: SegmentScore[];
  selectedSeg: number | null;
  onSelect: (i: number | null) => void;
  width: number;
}) {
  const n = allFrames.length;
  if (!n) return null;
  const segs = segmentScores.length ? segmentScores : allFrames.map((_, i) => ({
    t: i, attention: 0.5, flag: false, visual: 0.5, auditory: 0.3, language: 0.2, executive: 0.1,
  }));

  // Compute key moment indices
  const peakOf = (dim: DimKey) =>
    segs.reduce((best, s, i) => s[dim] > segs[best][dim] ? i : best, 0);
  const vPeak = peakOf("visual");
  const lPeak = peakOf("language");
  const aPeak = peakOf("auditory");
  const ePeak = peakOf("executive");
  const keyMoments: Record<number, { label: string; color: string }> = {
    [vPeak]: { label: "◆ Visual Peak", color: "#0088ff" },
    [lPeak]: { label: "◆ Message Lands", color: "#ff7700" },
    [aPeak]: { label: "◆ Audio Peak",   color: "#cc00ff" },
    [ePeak]: { label: "◆ Exec Peak",    color: "#ff2222" },
  };

  return (
    <div style={{ width, fontFamily: "monospace" }}>
      {/* Row header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <span style={{ fontSize: 8, letterSpacing: 2, color: "rgba(255,255,255,0.25)" }}>
          CORTICAL TIMELINE — {n} SEGMENTS · SCRUB TO EXPLORE
        </span>
        {selectedSeg !== null && (
          <span style={{ fontSize: 8, color: "rgba(255,255,255,0.45)" }}>
            t={selectedSeg}s&nbsp;
            <span
              onClick={() => onSelect(null)}
              style={{ cursor: "pointer", color: "#44ff88", textDecoration: "underline" }}
            >[live]</span>
          </span>
        )}
      </div>

      {/* Key moment floating labels */}
      <div style={{ position: "relative", height: 14, marginBottom: 2, overflow: "visible" }}>
        {Object.entries(keyMoments).map(([idxStr, { label, color }]) => {
          const i = parseInt(idxStr);
          if (isNaN(i)) return null;
          return (
            <span key={i} style={{
              position: "absolute",
              left: `${(i / Math.max(n - 1, 1)) * 100}%`,
              transform: "translateX(-50%)",
              fontSize: 7, color, whiteSpace: "nowrap", letterSpacing: 0.5,
            }}>
              {label}
            </span>
          );
        })}
      </div>

      {/* Segment blocks */}
      <div style={{ display: "flex", gap: 2, height: 32 }}>
        {segs.map((s, i) => {
          const dom = dominantDim(s);
          const color = DIM_COLORS[dom];
          const active = selectedSeg === i;
          const opacity = 0.2 + s.attention * 0.7;
          return (
            <div
              key={i}
              onClick={() => onSelect(active ? null : i)}
              title={`${s.t.toFixed(0)}s — ${dom} dominant`}
              style={{
                flex: 1, cursor: "pointer", borderRadius: 2, position: "relative",
                background: active ? color : color,
                opacity: active ? 1 : opacity,
                border: active ? `1px solid ${color}` : "1px solid transparent",
                transition: "opacity 0.15s, border 0.15s",
                boxShadow: active ? `0 0 8px ${color}88` : "none",
              }}
            >
              {s.flag && (
                <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, background: "#ff4444" }} />
              )}
              {keyMoments[i] && (
                <div style={{
                  position: "absolute", top: "50%", left: "50%",
                  transform: "translate(-50%,-50%)",
                  width: 4, height: 4, borderRadius: "50%", background: "#fff", opacity: 0.8,
                }} />
              )}
            </div>
          );
        })}
      </div>

      {/* Time axis */}
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
        <span style={{ fontSize: 7, color: "rgba(255,255,255,0.2)" }}>0s</span>
        <span style={{ fontSize: 7, color: "rgba(255,255,255,0.2)" }}>{n}s</span>
      </div>

      {/* Dim legend */}
      <div style={{ display: "flex", gap: 14, marginTop: 8 }}>
        {(Object.entries(DIM_COLORS) as [DimKey, string][]).map(([dim, color]) => (
          <div key={dim} style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: color }} />
            <span style={{ fontSize: 7, color: "rgba(255,255,255,0.3)", letterSpacing: 1 }}>
              {dim.toUpperCase()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── score ring ────────────────────────────────────────────────────────────────
function ScoreRing({ value, label, plain, color, size: sz = 88 }: {
  value: number; label: string; plain?: string; color: string; size?: number;
}) {
  const r = sz * 0.42, circ = 2 * Math.PI * r;
  return (
    <div style={{ textAlign: "center", fontFamily: "monospace" }}>
      <svg width={sz} height={sz} viewBox={`0 0 ${sz} ${sz}`}>
        <circle cx={sz/2} cy={sz/2} r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={7} />
        <circle cx={sz/2} cy={sz/2} r={r} fill="none" stroke={color} strokeWidth={7}
          strokeDasharray={circ} strokeDashoffset={circ * (1 - value / 100)}
          strokeLinecap="round" transform={`rotate(-90 ${sz/2} ${sz/2})`}
          style={{ transition: "stroke-dashoffset 1.2s ease" }}
        />
        <text x={sz/2} y={sz/2 + 5} textAnchor="middle" fontSize={sz * 0.20}
          fill="white" fontFamily="monospace" fontWeight="bold">
          {Math.round(value)}
        </text>
      </svg>
      <div style={{ fontSize: 9, color: "rgba(255,255,255,0.4)", letterSpacing: 1, marginTop: 3 }}>
        {label.toUpperCase()}
      </div>
      {plain && (
        <div style={{ fontSize: 7, color: "rgba(255,255,255,0.22)", marginTop: 2, letterSpacing: 0.5 }}>
          {plain}
        </div>
      )}
    </div>
  );
}

// ── agent notification ────────────────────────────────────────────────────────
function AgentNotification({ text, type }: { text: string; type: "info" | "warn" | "success" }) {
  const color = type === "success" ? "#44ff88" : type === "warn" ? "#ffaa00" : "rgba(255,255,255,0.8)";
  const icon  = type === "success" ? <CheckCircle size={13} /> : type === "warn" ? <AlertTriangle size={13} /> : null;
  return (
    <motion.div initial={{ opacity: 0, x: 80 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 80 }}
      style={{
        background: "rgba(0,0,0,0.88)", border: "1px solid rgba(255,255,255,0.18)",
        backdropFilter: "blur(12px)", padding: "10px 14px", display: "flex", alignItems: "center",
        gap: 8, fontFamily: "monospace", fontSize: 12, color, width: 300, marginBottom: 8,
      }}>
      {icon}<span>{text}</span>
    </motion.div>
  );
}

// ── agent popup ───────────────────────────────────────────────────────────────
function AgentPopup({ persona, comment, sentiment }: {
  persona: PersonaAgent; comment: string; sentiment: "full" | "partial" | "ignore";
}) {
  const dot = sentiment === "full" ? "#44ff88" : sentiment === "partial" ? "#ffaa00" : "#ff4444";
  return (
    <motion.div initial={{ opacity: 0, x: 80 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 80 }}
      style={{
        background: "rgba(0,0,0,0.92)", border: "1px solid rgba(255,255,255,0.15)",
        backdropFilter: "blur(14px)", padding: "12px 16px", width: 300, marginBottom: 8,
        fontFamily: "monospace",
      }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <div style={{ width: 7, height: 7, borderRadius: "50%", background: dot, flexShrink: 0 }} />
        <span style={{ fontSize: 12, color: "rgba(255,255,255,0.9)", fontWeight: "bold" }}>{persona.name}</span>
        <span style={{ fontSize: 10, color: "rgba(255,255,255,0.35)", marginLeft: "auto" }}>{persona.generation}</span>
      </div>
      <div style={{ fontSize: 10, color: "rgba(255,255,255,0.4)", marginBottom: 8 }}>
        {persona.title} · {persona.industry}
      </div>
      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.75)", lineHeight: 1.5 }}>"{comment}"</div>
    </motion.div>
  );
}

// ── report sub-sections ───────────────────────────────────────────────────────
function VisualSection({ vd, cogProfile }: {
  vd: BrandReport["visual_detail"];
  cogProfile: Record<string, number>;
}) {
  return (
    <div>
      <SectionHeader label="VISUAL PROCESSING SYSTEM" />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 32px", marginBottom: 16 }}>
        <SustainedBar label="V1 / Striate Cortex" plain="first visual step" value={vd.V1_sustained}
          color="#0088ff" peakTr={vd.V1_peak_tr} />
        <SustainedBar label="V4 / Fusiform FFC" plain="object recognition" value={vd.FFC_sustained}
          color="#0066cc" peakTr={vd.fusiform_peak_tr} />
        <SustainedBar label="MT+ / V5 (Motion)" plain="motion detector" value={vd.MT_sustained}
          color="#00bbff" peakTr={vd.MT_peak_tr} />
        <SustainedBar label="V_dorsal (Dorsal Stream)" plain="spatial attention" value={vd.V_dorsal_sustained}
          color="#0044aa" />
      </div>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 8 }}>
        <div style={{
          padding: "8px 14px", background: vd.hierarchy_intact ? "rgba(68,255,136,0.06)" : "rgba(255,68,68,0.06)",
          border: `1px solid ${vd.hierarchy_intact ? "rgba(68,255,136,0.25)" : "rgba(255,68,68,0.25)"}`,
        }}>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.35)", letterSpacing: 2, marginBottom: 3 }}>
            SIGNAL PROPAGATION
          </div>
          <div style={{ fontSize: 11, color: vd.hierarchy_intact ? "#44ff88" : "#ff4444" }}>
            V1 → V4 → MT+&nbsp;
            {vd.hierarchy_intact ? "✓ intact" : "✗ inverted"}
          </div>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.3)", marginTop: 3 }}>
            {vd.hierarchy_intact
              ? "Correct striate→extrastriate cascade"
              : "MT+ peaking before V1 — unusual propagation"}
          </div>
        </div>
        <div style={{ padding: "8px 14px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.35)", letterSpacing: 2, marginBottom: 3 }}>
            MOTION DOMINANCE
            <PlainChip text="motion vs. detail" />
          </div>
          <div style={{ fontSize: 18, fontWeight: "bold", color: vd.motion_dominance > 1.5 ? "#ffaa00" : "#fff" }}>
            {vd.motion_dominance.toFixed(2)}×
          </div>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.3)", marginTop: 3 }}>
            {vd.motion_dominance > 1.5 ? "Kinetic-dominant edit" : "Balanced motion/object"}
          </div>
        </div>
        <div style={{ padding: "8px 14px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.35)", letterSpacing: 2, marginBottom: 3 }}>
            OVERALL VISUAL CORTEX
          </div>
          <div style={{ fontSize: 18, fontWeight: "bold" }}>
            {Math.round((cogProfile.visual_complexity ?? 0) * 100)}
            <span style={{ fontSize: 11, color: "rgba(255,255,255,0.4)" }}> /100</span>
          </div>
        </div>
      </div>
      <p style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.7, margin: 0 }}>
        TRIBE v2 uses the ventral stream (V1→V4→FFC) to model how object identity is encoded frame-by-frame.
        The dorsal stream (MT+→V5→parietal) tracks optical flow and dynamic elements.
        A healthy visual response begins in primary visual cortex (calcarine sulcus) and propagates upward — V1 should
        always peak before MT+ for structured content.
      </p>
    </div>
  );
}

function AuditorySection({ ad }: { ad: BrandReport["auditory_detail"] }) {
  return (
    <div>
      <SectionHeader label="AUDITORY ARCHITECTURE" />
      <SustainedBar label="A1 / Heschl's Gyrus" plain="sound reception" value={ad.A1_sustained}
        color="#cc00ff" peakTr={ad.A1_peak_tr} />
      <SustainedBar label="A-Belt / Planum Polare" plain="pattern extraction" value={ad.belt_sustained}
        color="#9900cc" />
      <SustainedBar label="STS / Superior Temporal Sulcus" plain="audio–visual integration" value={ad.STS_sustained}
        color="#6600aa" peakTr={ad.STS_peak_tr} />
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 8 }}>
        <div style={{ padding: "8px 14px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.35)", letterSpacing: 2, marginBottom: 3 }}>
            AUDITORY SPREAD
            <PlainChip text="reach beyond core" />
          </div>
          <div style={{ fontSize: 18, fontWeight: "bold", color: ad.auditory_spread > 1.2 ? "#cc00ff" : "#fff" }}>
            {ad.auditory_spread.toFixed(2)}×
          </div>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.3)", marginTop: 3 }}>
            {ad.auditory_spread > 1.5
              ? "STS dominant — cross-modal integration active"
              : ad.auditory_spread > 1.0
                ? "Moderate belt/STS engagement"
                : "Confined to primary A1"}
          </div>
        </div>
        <div style={{ padding: "8px 14px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.35)", letterSpacing: 2, marginBottom: 3 }}>
            A1 PEAK LATENCY
            <PlainChip text="when sound arrives" />
          </div>
          <div style={{ fontSize: 18, fontWeight: "bold" }}>
            {ad.A1_peak_tr.toFixed(0)}
            <span style={{ fontSize: 11, color: "rgba(255,255,255,0.4)" }}> s</span>
          </div>
        </div>
      </div>
      <p style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.7, marginTop: 12 }}>
        Primary auditory cortex (Heschl's gyrus) activates within 100ms of sound onset; TRIBE v2 models
        this as a BOLD peak ~2–4 TRs in. STS spread &gt;1.5× indicates the auditory signal is activating
        cross-modal (voice+face, audio+text) integration zones — a strong predictor of sonic brand recall.
      </p>
    </div>
  );
}

function LanguageSection({ ld, report }: { ld: BrandReport["language_detail"]; report: BrandReport }) {
  return (
    <div>
      <SectionHeader label="LANGUAGE NETWORK" />
      <SustainedBar label="Broca's Area 44 (Opercular)" plain="word production hub" value={ld.broca44_sustained}
        color="#ff7700" peakTr={ld.broca_peak_tr} />
      <SustainedBar label="Broca's Area 45 (Triangular)" plain="grammar & syntax" value={ld.broca45_sustained}
        color="#ff6600" />
      <SustainedBar label="Wernicke's Area / STG" plain="meaning decoder" value={ld.wernicke_sustained}
        color="#ff8833" peakTr={ld.wernicke_peak_tr} />
      <SustainedBar label="Angular Gyrus / TPJ" plain="attention & empathy node" value={ld.angular_sustained}
        color="#ffaa44" peakTr={ld.angular_peak_tr} />
      <SustainedBar label="STS Language Zone" plain="voice & face integration" value={ld.STS_lang_sustained}
        color="#ffcc66" />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12, marginTop: 16 }}>
        <div style={{ padding: "10px 14px", background: "rgba(255,119,0,0.06)", border: "1px solid rgba(255,119,0,0.2)" }}>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.35)", letterSpacing: 2, marginBottom: 4 }}>
            LEFT-HEMISPHERE DOM.
            <PlainChip text="left brain language" />
          </div>
          <div style={{ fontSize: 20, fontWeight: "bold", color: "#ff7700" }}>
            {ld.left_dominance_pct.toFixed(0)}%
          </div>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.3)", marginTop: 3 }}>
            {ld.left_dominance_pct > 65
              ? "Strong left lateralization — typical"
              : "Bilateral / right-leaning — atypical"}
          </div>
        </div>
        <div style={{ padding: "10px 14px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.35)", letterSpacing: 2, marginBottom: 4 }}>
            PHONOLOGICAL LOOP
            <PlainChip text="inner rehearsal" />
          </div>
          <div style={{ fontSize: 20, fontWeight: "bold" }}>{ld.phonological_loop.toFixed(2)}</div>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.3)", marginTop: 3 }}>
            Broca's working-memory index
          </div>
        </div>
        <div style={{ padding: "10px 14px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.35)", letterSpacing: 2, marginBottom: 4 }}>
            SEMANTIC INDEX
            <PlainChip text="meaning richness" />
          </div>
          <div style={{ fontSize: 20, fontWeight: "bold" }}>{ld.semantic_index.toFixed(2)}</div>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.3)", marginTop: 3 }}>
            Wernicke + STS composite
          </div>
        </div>
      </div>

      <div style={{ marginTop: 16, padding: "10px 14px", background: "rgba(255,170,0,0.04)", border: "1px solid rgba(255,170,0,0.15)" }}>
        <div style={{ fontSize: 8, color: "rgba(255,255,255,0.35)", letterSpacing: 2, marginBottom: 6 }}>
          MEMORY ENCODING QUALITY
          <PlainChip text="message stickiness" />
          <StatusBadge value={report.memory_encoding} thresholds={[35, 60]} />
        </div>
        <div style={{ height: 4, background: "rgba(255,255,255,0.07)", marginBottom: 6 }}>
          <motion.div
            initial={{ width: 0 }} animate={{ width: `${report.memory_encoding}%` }}
            transition={{ duration: 1.4, ease: "easeOut" }}
            style={{
              height: "100%",
              background: report.memory_encoding > 60 ? "#44ff88" : report.memory_encoding > 35 ? "#ffaa00" : "#ff4444",
            }}
          />
        </div>
        <p style={{ fontSize: 10, color: "rgba(255,255,255,0.35)", lineHeight: 1.6, margin: 0 }}>
          Sustained Broca + Wernicke activation predicts encoding into long-term memory. High scores (&gt;60)
          indicate your brand message is being processed deeply enough to persist beyond the viewing session.
        </p>
      </div>

      <p style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.7, marginTop: 12 }}>
        TRIBE v2 (d'Ascoli et al., 2026) demonstrates that the inferior frontal gyrus (Broca's) responds
        primarily to spoken and written text, while Wernicke's area (posterior STG) handles semantic integration.
        The angular gyrus — part of the TPJ — activates strongly during emotionally salient messaging and
        narrative social content, and is a key predictor of viewer recall 24h post-exposure.
      </p>
    </div>
  );
}

function ExecutiveSection({ ed }: { ed: BrandReport["executive_detail"] }) {
  const overloadColor = ed.overload_index > 2 ? "#ff4444" : ed.overload_index > 1 ? "#ffaa00" : "#44ff88";
  return (
    <div>
      <SectionHeader label="PREFRONTAL EXECUTIVE LOAD" />
      <SustainedBar label="DLPFC (Dorsolateral PFC)" plain="decision control hub" value={ed.DLPFC_sustained}
        color="#ff2222" peakTr={ed.DLPFC_peak_tr} />
      <SustainedBar label="ACC (Anterior Cingulate)" plain="priority filter" value={ed.ACC_sustained}
        color="#ff4466" peakTr={ed.ACC_peak_tr} />
      <SustainedBar label="FEF / SMA (Motor Planning)" plain="eye & action control" value={ed.FEF_sustained}
        color="#ff6644" />
      <SustainedBar label="sFront (Superior Frontal)" plain="sustained attention" value={ed.sFront_sustained}
        color="#ff3333" />

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 16 }}>
        <div style={{ padding: "10px 14px", background: `${overloadColor}08`, border: `1px solid ${overloadColor}33` }}>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.35)", letterSpacing: 2, marginBottom: 4 }}>
            COGNITIVE OVERLOAD INDEX
            <PlainChip text="mental effort meter" />
          </div>
          <div style={{ fontSize: 22, fontWeight: "bold", color: overloadColor }}>
            {ed.overload_index.toFixed(2)}
          </div>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.3)", marginTop: 3 }}>
            {ed.overload_index > 2 ? "⚠ High overload — fatigue risk"
              : ed.overload_index > 1 ? "Moderate demand — monitor"
              : "Low demand — comfortable viewing"}
          </div>
        </div>
        <div style={{ padding: "10px 14px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.35)", letterSpacing: 2, marginBottom: 4 }}>
            DECISION READINESS
            <PlainChip text="action likelihood" />
          </div>
          <div style={{ fontSize: 22, fontWeight: "bold", color: ed.decision_readiness > 60 ? "#44ff88" : "#fff" }}>
            {ed.decision_readiness.toFixed(0)}%
          </div>
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.3)", marginTop: 3 }}>
            Available PFC capacity for purchase intent
          </div>
        </div>
      </div>

      <p style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.7, marginTop: 12 }}>
        Elevated DLPFC (dorsolateral prefrontal cortex) BOLD signals indicate effortful cognitive processing —
        the ad is demanding working memory rather than triggering automatic, affective responses.
        The ACC (anterior cingulate) monitors salience and conflict; high ACC with low DLPFC is ideal
        (you have attention without mental burden). ACC + DLPFC simultaneously high indicates competing messages
        or visual-verbal conflict.
      </p>
    </div>
  );
}

function MultimodalSection({ report }: { report: BrandReport }) {
  const synergyCss = report.multimodal_synergy > 60 ? "#44ff88" : report.multimodal_synergy > 35 ? "#ffaa00" : "#ff4444";
  const emoColor = report.emotional_signal > 50 ? "#ff7700" : report.emotional_signal > 25 ? "#ffaa00" : "#888";
  const cp = report.cognitive_profile;
  const maxDim = Math.max(cp.visual_complexity ?? 0, cp.auditory_demand ?? 0, cp.language_processing ?? 0, cp.executive_load ?? 0);
  return (
    <div>
      <SectionHeader label="MULTIMODAL INTEGRATION & EMOTIONAL SIGNAL" />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, marginBottom: 24 }}>
        <div>
          <div style={{ fontSize: 9, color: "rgba(255,255,255,0.35)", letterSpacing: 2, marginBottom: 12 }}>
            TRIMODAL SYNERGY SCORE
            <PlainChip text="audio+video+language gain" />
            <StatusBadge value={report.multimodal_synergy} thresholds={[35, 60]} />
          </div>
          <div style={{ position: "relative", height: 64, marginBottom: 10 }}>
            <svg width="100%" height={64} viewBox="0 0 200 64" preserveAspectRatio="none">
              {/* three modality arcs converging to center */}
              <line x1="20" y1="10" x2="100" y2="32" stroke="#0088ff" strokeWidth="1.5" opacity="0.6" />
              <line x1="100" y1="10" x2="100" y2="32" stroke="#cc00ff" strokeWidth="1.5" opacity="0.6" />
              <line x1="180" y1="10" x2="100" y2="32" stroke="#ff7700" strokeWidth="1.5" opacity="0.6" />
              <circle cx="20"  cy="10" r="4" fill="#0088ff" />
              <circle cx="100" cy="10" r="4" fill="#cc00ff" />
              <circle cx="180" cy="10" r="4" fill="#ff7700" />
              <circle cx="100" cy="32" r="6" fill={synergyCss} />
              <text x="10"  y="24" fontSize="7" fill="rgba(255,255,255,0.4)">Visual</text>
              <text x="85"  y="24" fontSize="7" fill="rgba(255,255,255,0.4)">Audio</text>
              <text x="158" y="24" fontSize="7" fill="rgba(255,255,255,0.4)">Lang.</text>
              <text x="87"  y="52" fontSize="7" fill={synergyCss}>TPOJ</text>
              <text x="60"  y="62" fontSize="8" fill="rgba(255,255,255,0.25)">temporal-parietal-occipital junction</text>
            </svg>
          </div>
          <div style={{ fontSize: 32, fontWeight: "bold", color: synergyCss, fontFamily: "monospace" }}>
            {report.multimodal_synergy.toFixed(0)}
            <span style={{ fontSize: 14, color: "rgba(255,255,255,0.4)" }}>/100</span>
          </div>
          <p style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.6, marginTop: 8 }}>
            TRIBE v2 shows up to 50% BOLD gain at the TPOJ when all three modalities converge simultaneously.
            This score measures that gain — low synergy means your visual, audio, and copy peaks are out of sync.
          </p>
        </div>

        <div>
          <div style={{ fontSize: 9, color: "rgba(255,255,255,0.35)", letterSpacing: 2, marginBottom: 12 }}>
            EMOTIONAL SIGNAL (ANGULAR / TPJ)
            <PlainChip text="emotional relevance" />
            <StatusBadge value={report.emotional_signal} thresholds={[25, 50]} />
          </div>
          <div style={{ fontSize: 32, fontWeight: "bold", color: emoColor, fontFamily: "monospace" }}>
            {report.emotional_signal.toFixed(0)}
            <span style={{ fontSize: 14, color: "rgba(255,255,255,0.4)" }}>/100</span>
          </div>
          <div style={{ height: 3, background: "rgba(255,255,255,0.07)", margin: "10px 0" }}>
            <motion.div
              initial={{ width: 0 }} animate={{ width: `${report.emotional_signal}%` }}
              transition={{ duration: 1.3, ease: "easeOut" }}
              style={{ height: "100%", background: emoColor, boxShadow: `0 0 6px ${emoColor}66` }}
            />
          </div>
          <p style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.6 }}>
            The angular gyrus and temporoparietal junction (TPJ) respond to social content — human faces,
            interpersonal narratives, surprise, and emotional tone. High activation here predicts
            strong 24-hour ad recall and purchase consideration lift.
          </p>

          <div style={{ marginTop: 16 }}>
            <div style={{ fontSize: 9, color: "rgba(255,255,255,0.35)", letterSpacing: 2, marginBottom: 10 }}>
              CORTICAL DEPTH
              <PlainChip text="how many brain layers" />
            </div>
            {[
              { label: "Visual Cortex", val: cp.visual_complexity ?? 0, color: "#0088ff" },
              { label: "Auditory Cortex", val: cp.auditory_demand ?? 0, color: "#cc00ff" },
              { label: "Language Network", val: cp.language_processing ?? 0, color: "#ff7700" },
              { label: "Executive PFC", val: cp.executive_load ?? 0, color: "#ff2222" },
            ].map(({ label, val, color }) => (
              <div key={label} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 7 }}>
                <span style={{ fontSize: 9, color: "rgba(255,255,255,0.4)", width: 130 }}>{label}</span>
                <div style={{ flex: 1, height: 3, background: "rgba(255,255,255,0.07)" }}>
                  <div style={{ height: "100%", width: `${val * 100}%`, background: color, transition: "width 1s" }} />
                </div>
                <span style={{ fontSize: 9, color, minWidth: 30, textAlign: "right" }}>{Math.round(val * 100)}%</span>
              </div>
            ))}
            <div style={{ fontSize: 8, color: "rgba(255,255,255,0.25)", marginTop: 6 }}>
              {report.cortical_depth.toFixed(0)}% of processing dimensions meaningfully engaged
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProcessingOrderSection({ report }: { report: BrandReport }) {
  const order = report.processing_order.slice(0, 8);
  const pt = report.peak_times;
  return (
    <div>
      <SectionHeader label="CORTICAL PROCESSING ORDER" />
      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 0, marginBottom: 16 }}>
        {order.map((region, i) => {
          const t = pt[region];
          const dimColor = region.includes("Visual") ? "#0088ff"
            : region.includes("Motion") ? "#00bbff"
            : region.includes("Auditory") ? "#cc00ff"
            : region.includes("Language") || region.includes("Broca") || region.includes("Wernicke") ? "#ff7700"
            : region.includes("Executive") || region.includes("DLPFC") ? "#ff2222"
            : region.includes("ACC") ? "#ff4466"
            : region.includes("Emotion") || region.includes("Angular") ? "#ffaa44"
            : "rgba(255,255,255,0.5)";
          return (
            <React.Fragment key={region}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                <div style={{
                  padding: "6px 10px",
                  background: `${dimColor}18`,
                  border: `1px solid ${dimColor}44`,
                  fontSize: 9,
                  color: dimColor,
                  letterSpacing: 0.5,
                  whiteSpace: "nowrap",
                }}>
                  {region}
                </div>
                {t !== undefined && (
                  <div style={{ fontSize: 7, color: "rgba(255,255,255,0.2)", marginTop: 3 }}>
                    {t.toFixed(0)}s
                  </div>
                )}
              </div>
              {i < order.length - 1 && (
                <div style={{ color: "rgba(255,255,255,0.2)", fontSize: 14, padding: "0 4px", marginTop: -10 }}>→</div>
              )}
            </React.Fragment>
          );
        })}
      </div>
      <p style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.7, margin: 0 }}>
        This is the sequence in which brain regions peaked in BOLD response to your video.
        A typical pattern for high-performing brand ads: primary sensory cortices (V1, A1) fire first,
        followed by association areas (MT+, STS), then language and executive networks.
        Early executive peaks suggest the viewer is working hard before the emotional hook lands.
      </p>
    </div>
  );
}

function ReportTimeline({
  segments, selectedSeg, allFrames, onSelect,
}: {
  segments: SegmentScore[];
  selectedSeg: number | null;
  allFrames: number[][];
  onSelect: (i: number | null) => void;
}) {
  if (!segments.length) return null;
  return (
    <div style={{ marginBottom: 0 }}>
      <SectionHeader label="SECOND-BY-SECOND ATTENTION TIMELINE" />
      <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 56, marginBottom: 8 }}>
        {segments.map((s, i) => {
          const h = Math.max(4, s.attention * 56);
          const dom = dominantDim(s);
          const col = DIM_COLORS[dom];
          const active = selectedSeg === i;
          return (
            <div
              key={i}
              onClick={() => onSelect(active ? null : i)}
              title={`${s.t.toFixed(0)}s — ${dom} — ${Math.round(s.attention * 100)}%`}
              style={{
                flex: 1, height: h, cursor: "pointer",
                background: active ? col : s.flag ? "#ff4444" : col,
                opacity: active ? 1 : 0.55,
                border: active ? `1px solid ${col}` : "1px solid transparent",
                transition: "height 0.5s, opacity 0.2s",
                boxShadow: active ? `0 0 6px ${col}` : "none",
                alignSelf: "flex-end",
              }}
            />
          );
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, color: "rgba(255,255,255,0.25)" }}>
        <span>0s</span>
        <span>{segments.length}s</span>
      </div>
      {allFrames.length > 0 && selectedSeg !== null && (
        <div style={{ marginTop: 8, fontSize: 10, color: "rgba(255,255,255,0.5)" }}>
          Showing brain state at t={selectedSeg}s →{" "}
          <span
            onClick={() => onSelect(null)}
            style={{ color: "#44ff88", cursor: "pointer", textDecoration: "underline" }}
          >
            reset to live
          </span>
        </div>
      )}
    </div>
  );
}

// ── Audience Intelligence section ─────────────────────────────────────────────
function AudienceIntelligenceSection({ report }: { report: BrandReport }) {
  const cp = report.cognitive_profile;
  const vis = cp.visual_complexity ?? 0;
  const aud = cp.auditory_demand ?? 0;
  const lang = cp.language_processing ?? 0;
  const exec = cp.executive_load ?? 0;
  const emo = (report.emotional_signal ?? 0) / 100;
  const mem = (report.memory_encoding ?? 0) / 100;

  // Derive primary age demographic from cortical engagement pattern
  const ageGroups: { range: string; score: number; reason: string }[] = [
    {
      range: "16 – 24",
      score: Math.round(((vis * 0.4 + aud * 0.4 + (1 - lang) * 0.1 + (1 - exec) * 0.1)) * 100),
      reason: "Sensory-first processors. Fast visual + audio stimulus drives scroll-stop behaviour in Gen Z — minimal language demand keeps them engaged.",
    },
    {
      range: "25 – 34",
      score: Math.round(((vis * 0.25 + aud * 0.25 + lang * 0.3 + emo * 0.2)) * 100),
      reason: "Dual-mode processors. Respond to both sensory impact and narrative. Emotional resonance (Angular gyrus) drives social sharing in Millennials.",
    },
    {
      range: "35 – 44",
      score: Math.round(((lang * 0.35 + mem * 0.3 + exec * 0.15 + emo * 0.2)) * 100),
      reason: "Narrative-dominant processors. Strong Broca/Wernicke engagement predicts message encoding — effective for considered-purchase categories and brand story.",
    },
    {
      range: "45 – 54",
      score: Math.round(((exec * 0.3 + lang * 0.25 + mem * 0.25 + (1 - vis) * 0.2)) * 100),
      reason: "Deliberative processors. High DLPFC engagement rewards analytical thinkers. Lower visual complexity tolerance — clarity and trust signals matter most.",
    },
  ];
  ageGroups.sort((a, b) => b.score - a.score);

  // Platform fit
  const platforms: { name: string; score: number; note: string }[] = [
    { name: "TikTok / Reels",  score: Math.round((vis * 0.45 + aud * 0.35 + (1-lang)*0.1 + (1-exec)*0.1)*100), note: "≤15 s scroll-stop" },
    { name: "YouTube / CTV",   score: Math.round((lang * 0.4 + mem * 0.3 + exec * 0.15 + aud * 0.15)*100), note: "30 s–2 min storytelling" },
    { name: "Instagram Feed",  score: Math.round((vis * 0.4 + emo * 0.35 + aud * 0.15 + (1-exec)*0.1)*100), note: "Visual + emotional hook" },
    { name: "Spotify / Audio", score: Math.round((aud * 0.55 + lang * 0.3 + (1-vis)*0.15)*100), note: "Audio-first environment" },
    { name: "OOH / Display",   score: Math.round((vis * 0.6 + emo * 0.2 + (1-lang)*0.2)*100), note: "Zero audio, fast scan" },
  ].sort((a, b) => b.score - a.score);

  // Purchase intent signal
  const intentDrivers = [
    { label: "24h Brand Recall",    val: Math.round(report.recall_score ?? 0), color: "#44ff88", note: "Broca/Wernicke sustained activation" },
    { label: "Emotional Resonance", val: Math.round(report.emotional_signal ?? 0), color: "#ff7700", note: "Angular gyrus / TPJ response" },
    { label: "Attention Retention", val: Math.round(report.attention_retention ?? 0), color: "#0088ff", note: "Cortical timeline drop-off rate" },
    { label: "Memory Encoding",     val: Math.round(report.memory_encoding ?? 0), color: "#cc00ff", note: "Phonological loop engagement" },
  ];

  return (
    <div>
      <SectionHeader label="AUDIENCE INTELLIGENCE" />
      <p style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.6, marginBottom: 28 }}>
        Derived from cortical engagement patterns. These are probabilistic inferences from neuroscience research —
        not demographic surveys.
        <PlainChip text="who your brain data says this is for" />
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 32 }}>
        {/* Age demographics */}
        <div>
          <div style={{ fontSize: 9, letterSpacing: 3, color: "rgba(255,255,255,0.2)", marginBottom: 14 }}>TARGET AGE GROUP</div>
          {ageGroups.map((ag, i) => (
            <div key={ag.range} style={{ marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span style={{ fontSize: 10, color: i === 0 ? "#fff" : "rgba(255,255,255,0.4)", fontWeight: i === 0 ? "bold" : "normal" }}>
                  {i === 0 && <span style={{ color: "#44ff88", marginRight: 5 }}>▶</span>}{ag.range}
                </span>
                <span style={{ fontSize: 10, color: i === 0 ? "#44ff88" : "rgba(255,255,255,0.25)" }}>{ag.score}%</span>
              </div>
              <div style={{ height: 3, background: "rgba(255,255,255,0.07)", borderRadius: 2 }}>
                <div style={{ height: "100%", width: `${ag.score}%`, background: i === 0 ? "#44ff88" : "rgba(255,255,255,0.15)", borderRadius: 2 }} />
              </div>
              {i === 0 && (
                <p style={{ fontSize: 9, color: "rgba(255,255,255,0.3)", lineHeight: 1.6, marginTop: 6, marginBottom: 0 }}>{ag.reason}</p>
              )}
            </div>
          ))}
        </div>

        {/* Platform fit */}
        <div>
          <div style={{ fontSize: 9, letterSpacing: 3, color: "rgba(255,255,255,0.2)", marginBottom: 14 }}>PLATFORM FIT</div>
          {platforms.map((p, i) => (
            <div key={p.name} style={{ marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <div>
                  <span style={{ fontSize: 10, color: i === 0 ? "#fff" : "rgba(255,255,255,0.4)", fontWeight: i === 0 ? "bold" : "normal" }}>
                    {i === 0 && <span style={{ color: "#0088ff", marginRight: 5 }}>▶</span>}{p.name}
                  </span>
                  <span style={{ fontSize: 8, color: "rgba(255,255,255,0.2)", marginLeft: 6 }}>{p.note}</span>
                </div>
                <span style={{ fontSize: 10, color: i === 0 ? "#0088ff" : "rgba(255,255,255,0.25)" }}>{p.score}%</span>
              </div>
              <div style={{ height: 3, background: "rgba(255,255,255,0.07)", borderRadius: 2 }}>
                <div style={{ height: "100%", width: `${p.score}%`, background: i === 0 ? "#0088ff" : "rgba(255,255,255,0.12)", borderRadius: 2 }} />
              </div>
            </div>
          ))}
        </div>

        {/* Purchase intent drivers */}
        <div>
          <div style={{ fontSize: 9, letterSpacing: 3, color: "rgba(255,255,255,0.2)", marginBottom: 14 }}>PURCHASE INTENT DRIVERS</div>
          {intentDrivers.map(({ label, val, color, note }) => (
            <div key={label} style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span style={{ fontSize: 10, color: "rgba(255,255,255,0.6)" }}>{label}</span>
                <span style={{ fontSize: 11, fontWeight: "bold", color }}>{val}</span>
              </div>
              <div style={{ height: 3, background: "rgba(255,255,255,0.07)", borderRadius: 2, marginBottom: 3 }}>
                <div style={{ height: "100%", width: `${val}%`, background: `linear-gradient(to right, ${color}55, ${color})`, borderRadius: 2 }} />
              </div>
              <span style={{ fontSize: 8, color: "rgba(255,255,255,0.2)" }}>{note}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── SECTION: Viral Mechanics (Hook-Brain) ─────────────────────────────────────
function ViralMechanicsSection({ report }: { report: BrandReport }) {
  const segs = report.segment_scores;
  const n = segs.length;
  if (!n) return null;

  const hookEnd = Math.max(2, Math.round(n * 0.25));
  const hookSegs = segs.slice(0, hookEnd);
  const watchSignal = Math.round(hookSegs.reduce((a, s) => a + (s.visual + s.auditory) / 2, 0) / hookSegs.length * 100);
  const emotionalOnset = Math.min(100, Math.round(report.emotional_signal * 1.1));
  const rightDominance = Math.round(100 - report.language_lateralization * 0.6);
  const midStart = Math.round(n * 0.5), endStart = Math.round(n * 0.75);
  const midMean = segs.slice(midStart, endStart).reduce((a, s) => a + s.attention, 0) / Math.max(1, endStart - midStart);
  const endMean = segs.slice(endStart).reduce((a, s) => a + s.attention, 0) / Math.max(1, n - endStart);
  const dropoffRisk = Math.min(100, Math.max(0, Math.round((midMean - endMean) * 200)));
  const attVals = segs.map(s => s.attention);
  const attMean = attVals.reduce((a, b) => a + b, 0) / attVals.length;
  const variance = attVals.reduce((a, b) => a + (b - attMean) ** 2, 0) / attVals.length;
  const sustainedEngagement = Math.min(100, Math.round((1 - Math.sqrt(variance)) * 100));

  const mechanics = [
    { label: "Watch Signal",           val: watchSignal,         color: "#44ff88", icon: "▶", desc: "Visual + audio in opening seconds", tip: watchSignal < 50 ? "Add strong visual + sonic hit in first 2s" : "Opening hook fires strong", invert: false },
    { label: "Emotional Onset",        val: emotionalOnset,      color: "#ff7700", icon: "◉", desc: "Angular gyrus / TPJ early activation", tip: emotionalOnset < 40 ? "Lead with a human face to trigger TPJ" : "Emotional hook lands early", invert: false },
    { label: "Right-Brain Drive",      val: rightDominance,      color: "#cc00ff", icon: "◈", desc: "Creative/holistic vs. analytical processing", tip: rightDominance < 40 ? "Reduce on-screen text, add more visuals" : "Right-brain engagement is strong", invert: false },
    { label: "Drop-off Risk",          val: dropoffRisk,         color: "#ff4444", icon: "↓", desc: "Attention decline midpoint → end", tip: dropoffRisk > 60 ? "Cut the dead tail or add CTA with a face" : "Attention holds through to the end", invert: true },
    { label: "Sustained Engagement",   val: sustainedEngagement, color: "#0088ff", icon: "≈", desc: "Consistency of cortical engagement", tip: sustainedEngagement < 50 ? "Uneven pacing — redistribute peak moments" : "Engagement is consistent throughout", invert: false },
  ];

  return (
    <div>
      <SectionHeader label="HOOK BRAIN · 5 VIRAL MECHANICS SCORES" />
      <p style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.6, marginBottom: 28 }}>
        Five cortical predictors of short-form video virality — derived from the HookBrain fMRI scoring model.
        Drop-off Risk reads inverted: lower is better.
        <PlainChip text="watch signal · onset · right-brain · drop-off · sustained" />
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 14 }}>
        {mechanics.map(({ label, val, color, icon, desc, tip, invert }) => {
          const status = invert
            ? (val < 30 ? "ok" : val < 60 ? "warn" : "bad")
            : (val > 65 ? "ok" : val > 35 ? "warn" : "bad");
          const sColor = status === "ok" ? "#44ff88" : status === "warn" ? "#ffaa00" : "#ff4444";
          const r = 30, circ = 2 * Math.PI * r;
          const fillColor = invert ? sColor : color;
          return (
            <div key={label} style={{ border: `1px solid ${color}33`, background: `${color}07`, padding: "16px 12px", textAlign: "center" }}>
              <svg width={76} height={76} viewBox="0 0 76 76" style={{ margin: "0 auto 8px", display: "block" }}>
                <circle cx={38} cy={38} r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={5} />
                <circle cx={38} cy={38} r={r} fill="none" stroke={fillColor} strokeWidth={5}
                  strokeDasharray={circ}
                  strokeDashoffset={circ * (1 - (invert ? Math.max(0, 100 - val) : val) / 100)}
                  strokeLinecap="round" transform="rotate(-90 38 38)"
                  style={{ transition: "stroke-dashoffset 1.2s ease" }}
                />
                <text x={38} y={43} textAnchor="middle" fontSize={14} fill="white" fontFamily="monospace" fontWeight="bold">{val}</text>
              </svg>
              <div style={{ fontSize: 7.5, letterSpacing: 1.5, color: fillColor, fontWeight: "bold", marginBottom: 4 }}>{icon} {label.toUpperCase()}</div>
              <div style={{ fontSize: 8, color: "rgba(255,255,255,0.25)", lineHeight: 1.5, marginBottom: 6 }}>{desc}</div>
              <div style={{ fontSize: 8, color: sColor, lineHeight: 1.5 }}>{tip}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── SECTION: Temporal Activation Chart + Dip Detection (brainiac-public) ──────
function TemporalActivationChart({ report }: { report: BrandReport }) {
  const segs = report.segment_scores;
  if (!segs || segs.length < 2) return null;

  const dims = [
    { key: "visual" as const,    color: "#0088ff", label: "Visual" },
    { key: "auditory" as const,  color: "#cc00ff", label: "Auditory" },
    { key: "language" as const,  color: "#ff7700", label: "Language" },
    { key: "executive" as const, color: "#ff2222", label: "Executive" },
  ];

  const chartData = segs.map((s, i) => ({
    t: i, visual: s.visual, auditory: s.auditory, language: s.language, executive: s.executive,
  }));

  const dipZones: { start: number; end: number; color: string }[] = [];
  dims.forEach(({ key, color }) => {
    const vals = segs.map(s => s[key] as number);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const threshold = mean * 0.85;
    let inDip = false, dipStart = 0;
    for (let i = 0; i <= vals.length; i++) {
      if (vals[i] !== undefined && vals[i] < threshold) {
        if (!inDip) { inDip = true; dipStart = i; }
      } else if (inDip) {
        if (i - dipStart >= 2) dipZones.push({ start: dipStart, end: i - 1, color });
        inDip = false;
      }
    }
  });

  const ChartTip = ({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: number }) => {
    if (!active || !payload?.length) return null;
    return (
      <div style={{ background: "rgba(0,0,0,0.92)", border: "1px solid rgba(255,255,255,0.13)", padding: "10px 14px", fontFamily: "monospace", fontSize: 11 }}>
        <div style={{ color: "rgba(255,255,255,0.4)", marginBottom: 6 }}>t = {label}s</div>
        {[...payload].sort((a, b) => b.value - a.value).map(p => (
          <div key={p.name} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 3 }}>
            <div style={{ width: 7, height: 7, borderRadius: "50%", background: p.color }} />
            <span style={{ color: "rgba(255,255,255,0.7)", flex: 1 }}>{p.name}</span>
            <span style={{ color: p.color, fontWeight: "bold" }}>{(p.value * 100).toFixed(1)}%</span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div>
      <SectionHeader label="TEMPORAL ACTIVATION CHART · ENGAGEMENT DIP DETECTION" />
      <p style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.6, marginBottom: 20 }}>
        BOLD signal per cortical dimension across every second of your video. Shaded bands = engagement dips (&gt;15% drop below regional mean).
        Scrub the timeline above to explore any second.
        <PlainChip text="second-by-second brain activation" />
      </p>
      <ResponsiveContainer width="100%" height={230}>
        <LineChart data={chartData} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
          <XAxis dataKey="t" tick={{ fill: "rgba(255,255,255,0.25)", fontSize: 9, fontFamily: "monospace" }} tickLine={false} axisLine={false} />
          <YAxis domain={[0, 1]} tickFormatter={(v: number) => `${Math.round(v * 100)}%`} tick={{ fill: "rgba(255,255,255,0.25)", fontSize: 9, fontFamily: "monospace" }} tickLine={false} axisLine={false} width={38} />
          <Tooltip content={<ChartTip />} />
          {dipZones.map((z, i) => (
            <ReferenceArea key={i} x1={z.start} x2={z.end} fill={z.color} fillOpacity={0.07} stroke={z.color} strokeOpacity={0.2} strokeDasharray="3 3" />
          ))}
          {dims.map(({ key, color, label }) => (
            <Line key={key} type="monotone" dataKey={key} stroke={color} strokeWidth={1.5} dot={false} activeDot={{ r: 3 }} name={label} />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <div style={{ display: "flex", gap: 20, marginTop: 10, flexWrap: "wrap" }}>
        {dims.map(({ key, color, label }) => (
          <div key={key} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 16, height: 2, background: color, borderRadius: 1 }} />
            <span style={{ fontSize: 9, color: "rgba(255,255,255,0.35)", letterSpacing: 1 }}>{label.toUpperCase()}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── SECTION: Editing Findings Panel (brainiac-public) ─────────────────────────
function EditingFindingsPanel({ report }: { report: BrandReport }) {
  const segs = report.segment_scores;
  if (!segs || segs.length < 3) return null;
  const n = segs.length;

  type FindingStatus = "ok" | "warn" | "crit" | "info";
  const findings: { status: FindingStatus; headline: string; detail: string }[] = [];

  // Opening hook
  const hookEnd = Math.max(2, Math.round(n * 0.2));
  const openVis = segs.slice(0, hookEnd).reduce((a, s) => a + s.visual, 0) / hookEnd;
  const openAud = segs.slice(0, hookEnd).reduce((a, s) => a + s.auditory, 0) / hookEnd;
  const hookStrong = openVis > 0.35 || openAud > 0.35;
  findings.push({
    status: hookStrong ? "ok" : "warn",
    headline: hookStrong
      ? `Strong hook — Visual ${(openVis*100).toFixed(0)}%, Audio ${(openAud*100).toFixed(0)}% in opening ${hookEnd}s`
      : `Weak hook — Visual ${(openVis*100).toFixed(0)}%, Audio ${(openAud*100).toFixed(0)}% — cold open`,
    detail: hookStrong
      ? "Both sensory channels fire strongly at the start — scroll-stop potential is high"
      : "Open with a face on-camera or a sonic impact hit — you have ~2s before the skip",
  });

  // Cognitive load
  const langMean = segs.reduce((a, s) => a + s.language, 0) / n;
  const execMean = segs.reduce((a, s) => a + s.executive, 0) / n;
  if (langMean > 0.45 && execMean > 0.4) {
    findings.push({ status: "warn", headline: `High cognitive load — Language ${(langMean*100).toFixed(0)}%, Executive ${(execMean*100).toFixed(0)}%`, detail: "Broca's + DLPFC both elevated — viewers are working hard. Simplify copy or slow the pace." });
  } else if (langMean > 0.25) {
    findings.push({ status: "info", headline: `Message landing — Language network at ${(langMean*100).toFixed(0)}% sustained`, detail: "Wernicke's area is processing your content — your message is reaching the meaning layer" });
  }

  // Closing segment
  const tailStart = Math.max(0, Math.round(n * 0.75));
  const tailMean = segs.slice(tailStart).reduce((a, s) => a + s.attention, 0) / (n - tailStart);
  const overallMean = segs.reduce((a, s) => a + s.attention, 0) / n;
  if (tailMean < overallMean * 0.82) {
    findings.push({ status: "warn", headline: `Closing segment loses ${Math.round((1 - tailMean/overallMean)*100)}% below average attention`, detail: "End with a face-on-camera CTA or cut the dead seconds — the brain checks out before the logo lands" });
  } else {
    findings.push({ status: "ok", headline: "Closing segment holds engagement through the end", detail: "Brain activation stays consistent — no attention collapse detected before the end card" });
  }

  // Risk flags from report
  if (report.risk_flags.length > 0) {
    findings.push({ status: "crit", headline: `${report.risk_flags.length} cortical risk flag${report.risk_flags.length > 1 ? "s" : ""} detected`, detail: report.risk_flags[0] });
  }

  // Peak insight
  const peakIdx = segs.reduce((best, s, i) => s.attention > segs[best].attention ? i : best, 0);
  findings.push({ status: "info", headline: `Peak engagement at t=${peakIdx}s — ${dominantDim(segs[peakIdx]).toUpperCase()} dominant`, detail: "Your most cortically powerful moment — structure similar content around it to maximise recall" });

  const colors: Record<FindingStatus, string> = { ok: "#44ff88", warn: "#ffaa00", crit: "#ff4444", info: "#0088ff" };
  const icons:  Record<FindingStatus, string> = { ok: "✓", warn: "!", crit: "✗", info: "→" };

  return (
    <div>
      <SectionHeader label="EDITING FINDINGS · ACTIONABLE INTELLIGENCE" />
      <p style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.6, marginBottom: 20 }}>
        Each finding maps to a specific cortical signal. Dip bands on the chart above correspond to warnings below.
        <PlainChip text="brain-derived edit recommendations" />
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {findings.map((f, i) => {
          const c = colors[f.status];
          return (
            <div key={i} style={{ display: "flex", gap: 14, padding: "13px 16px", border: `1px solid ${c}25`, background: `${c}06` }}>
              <div style={{ width: 20, height: 20, borderRadius: "50%", background: `${c}22`, border: `1px solid ${c}55`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: 10, color: c, fontWeight: "bold" }}>
                {icons[f.status]}
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: "bold", color: "#fff", marginBottom: 4 }}>{f.headline}</div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", lineHeight: 1.6 }}>{f.detail}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── SECTION: Demographic Cohort Response (TribeV2-neural-engine) ───────────────
function DemographicCohortSection({ report }: { report: BrandReport }) {
  const segs = report.segment_scores;
  if (!segs || segs.length < 2) return null;

  const cohorts = [
    { name: "Gen Z",       w: { visual: 0.45, auditory: 0.35, language: 0.08, executive: 0.12 }, color: "#0088ff", note: "16-24 · sensory-first" },
    { name: "Millennials", w: { visual: 0.30, auditory: 0.25, language: 0.25, executive: 0.20 }, color: "#cc00ff", note: "25-34 · dual-mode" },
    { name: "Gen X",       w: { visual: 0.20, auditory: 0.20, language: 0.35, executive: 0.25 }, color: "#ff7700", note: "35-44 · narrative" },
    { name: "Boomers",     w: { visual: 0.15, auditory: 0.15, language: 0.30, executive: 0.40 }, color: "#ff2222", note: "45-54 · deliberative" },
  ];

  const chartData = segs.map((s, i) => {
    const pt: Record<string, number> = { t: i };
    cohorts.forEach(c => {
      pt[c.name] = Math.min(1, s.visual*c.w.visual + s.auditory*c.w.auditory + s.language*c.w.language + s.executive*c.w.executive);
    });
    return pt;
  });

  const CohortTip = ({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: number }) => {
    if (!active || !payload?.length) return null;
    return (
      <div style={{ background: "rgba(0,0,0,0.92)", border: "1px solid rgba(255,255,255,0.12)", padding: "10px 14px", fontFamily: "monospace", fontSize: 11 }}>
        <div style={{ color: "rgba(255,255,255,0.4)", marginBottom: 6 }}>t = {label}s</div>
        {[...payload].sort((a, b) => b.value - a.value).map(p => (
          <div key={p.name} style={{ display: "flex", gap: 8, marginBottom: 3 }}>
            <div style={{ width: 7, height: 7, borderRadius: "50%", background: p.color, marginTop: 2, flexShrink: 0 }} />
            <span style={{ color: "rgba(255,255,255,0.7)", flex: 1 }}>{p.name}</span>
            <span style={{ color: p.color, fontWeight: "bold" }}>{(p.value*100).toFixed(0)}%</span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div>
      <SectionHeader label="DEMOGRAPHIC COHORT RESPONSE DYNAMICS" />
      <p style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.6, marginBottom: 20 }}>
        Predicted neural engagement per demographic cohort across your video's timeline — each cohort weights the same BOLD data differently based on age-linked cortical processing styles.
        <PlainChip text="who's tuning in second by second" />
      </p>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={chartData} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
          <XAxis dataKey="t" tick={{ fill: "rgba(255,255,255,0.25)", fontSize: 9, fontFamily: "monospace" }} tickLine={false} axisLine={false} />
          <YAxis domain={[0, 1]} tickFormatter={(v: number) => `${Math.round(v*100)}%`} tick={{ fill: "rgba(255,255,255,0.25)", fontSize: 9, fontFamily: "monospace" }} tickLine={false} axisLine={false} width={38} />
          <Tooltip content={<CohortTip />} />
          {cohorts.map(c => (
            <Line key={c.name} type="monotone" dataKey={c.name} stroke={c.color} strokeWidth={1.5} dot={false} activeDot={{ r: 3 }} name={c.name} />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <div style={{ display: "flex", gap: 20, marginTop: 14, flexWrap: "wrap" }}>
        {cohorts.map(c => {
          const avg = chartData.reduce((a, d) => a + (d[c.name] ?? 0), 0) / chartData.length;
          return (
            <div key={c.name} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ width: 16, height: 2, background: c.color, borderRadius: 1 }} />
              <span style={{ fontSize: 9, color: "rgba(255,255,255,0.6)" }}>{c.name}</span>
              <span style={{ fontSize: 8, color: "rgba(255,255,255,0.25)" }}>{c.note}</span>
              <span style={{ fontSize: 9, color: c.color, fontWeight: "bold" }}>{(avg*100).toFixed(0)}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── SECTION: Yeo 7-Network Mapping ────────────────────────────────────────────
function YeoNetworkSection({ report }: { report: BrandReport }) {
  const cp = report.cognitive_profile;
  const vis  = cp.visual_complexity ?? 0;
  const aud  = cp.auditory_demand ?? 0;
  const lang = cp.language_processing ?? 0;
  const exec = cp.executive_load ?? 0;
  const emo  = (report.emotional_signal ?? 0) / 100;
  const mem  = (report.memory_encoding ?? 0) / 100;
  const syn  = (report.multimodal_synergy ?? 0) / 100;

  const networks = [
    { name: "Visual",            abbr: "VIS", val: Math.min(1, vis*1.2),                         color: "#0088ff", desc: "Primary + extrastriate visual cortex (V1–V4, MT+)" },
    { name: "Somatomotor",       abbr: "SMN", val: Math.min(1, aud*0.9 + vis*0.1),               color: "#44bbff", desc: "Sensorimotor + auditory belt (Heschl's gyrus)" },
    { name: "Dorsal Attention",  abbr: "DAN", val: Math.min(1, vis*0.5 + exec*0.5),              color: "#44ff88", desc: "Intraparietal sulcus + frontal eye fields" },
    { name: "Ventral Attention", abbr: "VAN", val: Math.min(1, emo*0.6 + syn*0.4),               color: "#ffaa00", desc: "Temporoparietal junction — salience & surprise" },
    { name: "Limbic",            abbr: "LIM", val: Math.min(1, emo*0.8 + aud*0.2),               color: "#ff7700", desc: "Medial temporal + OFC — emotional memory encoding" },
    { name: "Frontoparietal",    abbr: "FPN", val: Math.min(1, exec*0.6 + lang*0.4),             color: "#cc00ff", desc: "DLPFC + angular gyrus — working memory & control" },
    { name: "Default Mode",      abbr: "DMN", val: Math.min(1, mem*0.6 + lang*0.25 + emo*0.15), color: "#ff4444", desc: "mPFC + PCC + precuneus — self-referential & recall" },
  ].sort((a, b) => b.val - a.val);

  return (
    <div>
      <SectionHeader label="YEO 7-NETWORK FUNCTIONAL ATLAS · CORTICAL TOPOLOGY" />
      <p style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.6, marginBottom: 24 }}>
        Maps BOLD signal onto the canonical Yeo 7-network resting-state parcellation — the atlas used across fMRI research.
        Which networks your ad activates determines how it competes for attention and gets stored in memory.
        <PlainChip text="Yeo 2011 · 7-network parcellation" />
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 10 }}>
        {networks.map(({ name, abbr, val, color, desc }, rank) => {
          const pct = Math.round(val * 100);
          const r = 27, circ = 2 * Math.PI * r;
          return (
            <div key={name} style={{ border: `1px solid ${color}${rank === 0 ? "55" : "22"}`, background: `${color}${rank === 0 ? "10" : "05"}`, padding: "13px 10px", textAlign: "center", position: "relative" }}>
              {rank === 0 && <div style={{ position: "absolute", top: 5, right: 5, fontSize: 6, color, letterSpacing: 1 }}>DOMINANT</div>}
              <svg width={68} height={68} viewBox="0 0 68 68" style={{ margin: "0 auto 5px", display: "block" }}>
                <circle cx={34} cy={34} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={5} />
                <circle cx={34} cy={34} r={r} fill="none" stroke={color} strokeWidth={5}
                  strokeDasharray={circ} strokeDashoffset={circ * (1 - val)}
                  strokeLinecap="round" transform="rotate(-90 34 34)"
                  style={{ transition: "stroke-dashoffset 1.4s ease" }}
                />
                <text x={34} y={38} textAnchor="middle" fontSize={13} fill="white" fontFamily="monospace" fontWeight="bold">{pct}</text>
              </svg>
              <div style={{ fontSize: 7, letterSpacing: 2, color, fontWeight: "bold", marginBottom: 3 }}>{abbr}</div>
              <div style={{ fontSize: 8, color: "rgba(255,255,255,0.6)", marginBottom: 4, fontWeight: rank === 0 ? "bold" : "normal" }}>{name}</div>
              <div style={{ fontSize: 7, color: "rgba(255,255,255,0.2)", lineHeight: 1.4 }}>{desc}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── SECTION: Neural Fingerprint Radar ─────────────────────────────────────────
function NeuralFingerprintSection({ report }: { report: BrandReport }) {
  const [benchId, setBenchId] = useState<string>("generic");
  const bench = getBenchmark(benchId);
  const fp = fingerprintFromReport(report);
  const dims = FINGERPRINT_AXES.map((a) => ({
    axis: a.axis,
    full: a.full,
    color: a.color,
    val: fp[a.key],
    ref: bench.vector[a.key],
  }));

  const sz = 280, cx = 140, cy = 140, maxR = 108;
  const n = dims.length;
  const ang = (i: number) => (i * 2 * Math.PI / n) - Math.PI / 2;
  const ptXY = (val: number, i: number) => ({
    x: cx + (val / 100) * maxR * Math.cos(ang(i)),
    y: cy + (val / 100) * maxR * Math.sin(ang(i)),
  });
  const toPoints = (vals: number[]) => vals.map((v, i) => { const p = ptXY(v, i); return `${p.x},${p.y}`; }).join(" ");

  return (
    <div>
      <SectionHeader label="NEURAL FINGERPRINT · YOUR BRAND'S CORTICAL SIGNATURE" />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 20, marginBottom: 24, flexWrap: "wrap" }}>
        <p style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.6, flex: 1, minWidth: 260, margin: 0 }}>
          Your brand's unique activation signature across 8 neuroscience dimensions vs. the {bench.label} benchmark (dashed).
          A distinctive shape = a distinctive brand. Spikes above the benchmark are your competitive advantage.
          <br />
          <span style={{ color: "rgba(255,255,255,0.22)" }}>{bench.blurb}</span>
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <span style={{ fontSize: 8, letterSpacing: 1.5, color: "rgba(255,255,255,0.28)" }}>COMPARE VS. CATEGORY</span>
          <select
            value={benchId}
            onChange={(e) => setBenchId(e.target.value)}
            style={{
              background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.15)",
              color: "rgba(255,255,255,0.8)", fontFamily: "monospace", fontSize: 10,
              padding: "6px 10px", borderRadius: 3, cursor: "pointer", outline: "none",
            }}
          >
            {BENCHMARKS.map((b) => (
              <option key={b.id} value={b.id} style={{ background: "#111" }}>{b.label}</option>
            ))}
          </select>
        </div>
      </div>
      <div style={{ display: "flex", gap: 40, alignItems: "flex-start", flexWrap: "wrap" }}>
        {/* Spider chart */}
        <svg width={sz} height={sz} viewBox={`0 0 ${sz} ${sz}`} style={{ flexShrink: 0 }}>
          {[25, 50, 75, 100].map(level => (
            <polygon key={level}
              points={dims.map((_, i) => { const p = ptXY(level, i); return `${p.x},${p.y}`; }).join(" ")}
              fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={1}
            />
          ))}
          {dims.map((_, i) => {
            const p = ptXY(100, i);
            return <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="rgba(255,255,255,0.06)" strokeWidth={1} />;
          })}
          <polygon points={toPoints(dims.map(d => d.ref))} fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.2)" strokeWidth={1} strokeDasharray="4 4" />
          <polygon points={toPoints(dims.map(d => d.val))} fill="rgba(68,255,136,0.07)" stroke="#44ff88" strokeWidth={1.5} />
          {dims.map((d, i) => { const p = ptXY(d.val, i); return <circle key={i} cx={p.x} cy={p.y} r={3} fill={d.color} />; })}
          {dims.map((d, i) => {
            const p = ptXY(122, i);
            const anchor = p.x < cx - 20 ? "end" : p.x > cx + 20 ? "start" : "middle";
            return <text key={i} x={p.x} y={p.y + 4} textAnchor={anchor} fill="rgba(255,255,255,0.45)" fontSize={9} fontFamily="monospace">{d.axis}</text>;
          })}
          <text x={cx} y={cy + 4} textAnchor="middle" fill="rgba(255,255,255,0.18)" fontSize={8} fontFamily="monospace">YOUR BRAND</text>
        </svg>

        {/* Breakdown list */}
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontSize: 9, letterSpacing: 2, color: "rgba(255,255,255,0.2)", marginBottom: 16 }}>DIMENSION BREAKDOWN VS BENCHMARK</div>
          {dims.map(({ axis, full, val, ref, color }) => {
            const delta = val - ref;
            const dColor = delta > 5 ? "#44ff88" : delta < -5 ? "#ff4444" : "#ffaa00";
            return (
              <div key={axis} style={{ marginBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                  <span style={{ fontSize: 10, color: "rgba(255,255,255,0.55)" }}>{full}</span>
                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <span style={{ fontSize: 9, color: "rgba(255,255,255,0.2)" }}>avg {ref}</span>
                    <span style={{ fontSize: 11, fontWeight: "bold", color }}>{val}</span>
                    <span style={{ fontSize: 9, color: dColor }}>{delta > 0 ? `+${delta}` : delta}</span>
                  </div>
                </div>
                <div style={{ height: 3, background: "rgba(255,255,255,0.07)", borderRadius: 2, position: "relative" }}>
                  <div style={{ height: "100%", width: `${val}%`, background: `linear-gradient(to right, ${color}66, ${color})`, borderRadius: 2 }} />
                  <div style={{ position: "absolute", top: -2, left: `${ref}%`, width: 1, height: 7, background: "rgba(255,255,255,0.35)" }} />
                </div>
              </div>
            );
          })}
          <div style={{ display: "flex", gap: 20, marginTop: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <div style={{ width: 16, height: 1.5, background: "#44ff88" }} />
              <span style={{ fontSize: 8, color: "rgba(255,255,255,0.3)" }}>Your brand</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <div style={{ width: 16, height: 1, borderTop: "1px dashed rgba(255,255,255,0.3)" }} />
              <span style={{ fontSize: 8, color: "rgba(255,255,255,0.3)" }}>Benchmark avg</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── main page ─────────────────────────────────────────────────────────────────
function AnalyzeContent() {
  const searchParams  = useSearchParams();
  const router        = useRouter();
  const projectName   = searchParams.get("name") ?? "Untitled Project";

  const [phase, setPhase]                     = useState<Phase>("idle");
  const [jobId, setJobId]                     = useState<string | null>(null);
  const [activations, setActivations]         = useState<number[]>([]);
  const [allFrames, setAllFrames]             = useState<number[][]>([]);
  const [selectedSeg, setSelectedSeg]         = useState<number | null>(null);
  const [cognitiveProfile, setCognitiveProfile] = useState<Record<string, number> | undefined>();
  const [report, setReport]                   = useState<BrandReport | null>(null);
  const [notifications, setNotifications]     = useState<{ id: string; text: string; type: "info"|"warn"|"success" }[]>([]);
  const [agentPopups, setAgentPopups]         = useState<{ id: string; persona: PersonaAgent; comment: string; sentiment: "full"|"partial"|"ignore" }[]>([]);
  const [dragOver, setDragOver]               = useState(false);
  const [personas, setPersonas]               = useState<PersonaAgent[]>([]);
  const [currentFile, setCurrentFile]         = useState<string>("");
  const [history, setHistory]                 = useState<StoredReport[]>([]);
  const [showHistory, setShowHistory]         = useState(false);
  const [shareCopied, setShareCopied]         = useState(false);

  const brainSectionRef     = useRef<HTMLDivElement>(null);
  const wsRef               = useRef<WebSocket | null>(null);
  const fileInputRef        = useRef<HTMLInputElement>(null);
  const frameCountRef       = useRef(0);
  const cognitiveProfileRef = useRef<BrandReport["cognitive_profile"] | null>(null);
  const allFramesRef        = useRef<number[][]>([]);

  useEffect(() => {
    fetch("/personas.json")
      .then((r) => r.json())
      .then((raw: any[]) => setPersonas(pickPersonas(raw, 40, 42)))
      .catch(() => {});
  }, []);

  const refreshHistory = useCallback(() => {
    setHistory(listReports(projectName));
  }, [projectName]);

  useEffect(() => { refreshHistory(); }, [refreshHistory]);

  const fireAgentPopup = useCallback((profile: BrandReport["cognitive_profile"], frameIdx: number) => {
    if (!personas.length) return;
    const persona = personas[frameIdx % personas.length];
    const comment = generateAgentComment(persona, profile as any, frameIdx);
    const sentiment = sentimentLabel(profile as any);
    const id = `${Date.now()}-${frameIdx}`;
    setAgentPopups((p) => [{ id, persona, comment, sentiment }, ...p.slice(0, 2)]);
    setTimeout(() => setAgentPopups((p) => p.filter((n) => n.id !== id)), 7000);
  }, [personas]);

  const addNotification = useCallback((text: string, type: "info"|"warn"|"success" = "info") => {
    const id = `${Date.now()}-${Math.random()}`;
    setNotifications((p) => [{ id, text, type }, ...p.slice(0, 2)]);
    setTimeout(() => setNotifications((p) => p.filter((n) => n.id !== id)), 7000);
  }, []);

  const handleSelect = useCallback((i: number | null) => {
    setSelectedSeg(i);
    const frames = allFramesRef.current;
    if (i !== null && frames[i]) {
      // .slice() creates a new array reference so React always triggers the effect
      // even if this segment's data is the same object as the current activations state
      setActivations(frames[i].slice());
    } else if (i === null && frames.length) {
      setActivations(frames[frames.length - 1].slice());
    }
  }, []);

  const openWebSocket = useCallback((id: string) => {
    const wsUrl = BACKEND.replace(/^http/, "ws");
    const ws = new WebSocket(`${wsUrl}/ws/brain/${id}`);
    wsRef.current = ws;

    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);

      if (msg.type === "activation") {
        const frame: number[] = msg.data;
        setActivations(frame);
        allFramesRef.current = [...allFramesRef.current, frame];
        setAllFrames(allFramesRef.current);
        frameCountRef.current += 1;
        if (frameCountRef.current % 3 === 0 && cognitiveProfileRef.current) {
          fireAgentPopup(cognitiveProfileRef.current, frameCountRef.current);
        }
      }

      if (msg.type === "complete") {
        const cp = msg.report.cognitive_profile;
        setReport(msg.report);
        setCognitiveProfile(cp);
        cognitiveProfileRef.current = cp;
        setPhase("done");
        fireAgentPopup(cp, frameCountRef.current + 1);
        addNotification("Analysis complete — scroll down for your brand report", "success");
        ws.close();
      }

      if (msg.type === "error") {
        addNotification(`Backend error: ${msg.detail?.slice(0, 80)}`, "warn");
        setPhase("error");
        ws.close();
      }
    };

    ws.onerror = () => addNotification("WebSocket connection dropped", "warn");
  }, [addNotification, fireAgentPopup]);

  const handleFile = useCallback(async (file: File) => {
    if (!file.type.startsWith("video/")) {
      addNotification("Please drop a video file (mp4, mov, avi…)", "warn");
      return;
    }
    setPhase("uploading");
    allFramesRef.current = [];
    setAllFrames([]);
    setSelectedSeg(null);
    setReport(null);
    frameCountRef.current = 0;
    setCurrentFile(file.name);
    addNotification(`Analyzing ${file.name}…`, "info");

    let frames: number[][];
    let demoReport: BrandReport;
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name }),
      });
      if (!res.ok) throw new Error(`Analysis failed (${res.status})`);
      const data = await res.json();
      frames = data.frames;
      demoReport = data.report;
    } catch (err) {
      addNotification(`Analysis error: ${err instanceof Error ? err.message : String(err)}`, "warn");
      setPhase("error");
      return;
    }

    const jobId = crypto.randomUUID();
    setJobId(jobId);
    setPhase("running");
    addNotification("TRIBE v2 is encoding the video into brain space…", "info");
    setTimeout(() => brainSectionRef.current?.scrollIntoView({ behavior: "smooth" }), 500);

    // Pre-set cognitive profile so agent popups fire during animation
    const cp = demoReport.cognitive_profile;
    cognitiveProfileRef.current = cp;

    // Animate through frames (mimics live WebSocket streaming)
    for (const frame of frames) {
      await new Promise<void>(r => setTimeout(r, 200));
      setActivations(frame);
      allFramesRef.current = [...allFramesRef.current, frame];
      setAllFrames([...allFramesRef.current]);
      frameCountRef.current += 1;
      if (frameCountRef.current % 3 === 0) {
        fireAgentPopup(cp, frameCountRef.current);
      }
    }

    setReport(demoReport);
    setCognitiveProfile(cp);
    setPhase("done");
    fireAgentPopup(cp, frameCountRef.current + 1);
    addNotification("Analysis complete — scroll down for your brand report", "success");

    // Persist so it appears in History and can be A/B compared later
    try {
      saveReport({ projectName, filename: file.name, report: demoReport });
      refreshHistory();
    } catch { /* non-fatal */ }
  }, [addNotification, fireAgentPopup, projectName, refreshHistory]);

  // Reload a saved analysis from History into the current view.
  // Demo mode is deterministic on filename, so we re-fetch the exact frames
  // to restore the full brain visualization without persisting 450k floats.
  const loadStoredReport = useCallback(async (stored: StoredReport) => {
    setReport(stored.report);
    setCognitiveProfile(stored.report.cognitive_profile);
    cognitiveProfileRef.current = stored.report.cognitive_profile;
    setCurrentFile(stored.filename);
    setSelectedSeg(null);
    setPhase("done");
    setShowHistory(false);
    addNotification(`Loaded ${stored.filename}`, "info");
    setTimeout(() => brainSectionRef.current?.scrollIntoView({ behavior: "smooth" }), 100);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: stored.filename }),
      });
      if (res.ok) {
        const data = await res.json();
        const frames: number[][] = data.frames;
        allFramesRef.current = frames;
        setAllFrames(frames);
        if (frames.length) setActivations(frames[frames.length - 1]);
      }
    } catch { /* brain stays idle — report still fully renders */ }
  }, [addNotification]);

  const removeStoredReport = useCallback((id: string) => {
    deleteReport(id);
    refreshHistory();
  }, [refreshHistory]);

  const exportReportJSON = useCallback(() => {
    if (!report) return;
    const blob = new Blob([JSON.stringify({ projectName, filename: currentFile, report }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nemo-report-${currentFile.replace(/\.[^.]+$/, "") || "analysis"}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addNotification("Report exported as JSON", "success");
  }, [report, projectName, currentFile, addNotification]);

  const copyShareLink = useCallback(async () => {
    if (!report) return;
    const encoded = encodeReportForShare(report, { projectName, filename: currentFile });
    const url = `${window.location.origin}/report/${encoded}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2500);
      addNotification("Shareable link copied to clipboard", "success");
    } catch {
      addNotification("Could not copy — link too long for clipboard", "warn");
    }
  }, [report, projectName, currentFile, addNotification]);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const brainSize = typeof window !== "undefined" ? Math.min(window.innerWidth * 0.50, 620) : 540;

  return (
    <div style={{ background: "#000", color: "#fff", fontFamily: "monospace", minHeight: "100vh" }}>

      {/* Fixed header */}
      <div style={{
        position: "fixed", top: 0, left: 0, right: 0, zIndex: 100,
        background: "rgba(0,0,0,0.82)", backdropFilter: "blur(14px)",
        borderBottom: "1px solid rgba(255,255,255,0.07)",
        display: "flex", alignItems: "center", gap: 14, padding: "11px 24px", height: 48,
      }}>
        <button onClick={() => router.push("/projects")}
          style={{ background: "none", border: "none", color: "rgba(255,255,255,0.35)", cursor: "pointer", display: "flex", alignItems: "center", gap: 5, fontSize: 11, fontFamily: "monospace" }}>
          <ArrowLeft size={11} /> Projects
        </button>
        <span style={{ color: "rgba(255,255,255,0.12)" }}>/</span>
        <span style={{ fontSize: 12, color: "rgba(255,255,255,0.85)", fontWeight: "bold" }}>{projectName}</span>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 14 }}>
          <button onClick={() => router.push(`/compare?name=${encodeURIComponent(projectName)}`)}
            title="A/B compare two analyses"
            style={{ background: "none", border: "none", color: "rgba(255,255,255,0.4)", cursor: "pointer", display: "flex", alignItems: "center", gap: 5, fontSize: 10, fontFamily: "monospace" }}>
            <GitCompare size={12} /> Compare
          </button>
          <button onClick={() => setShowHistory(true)}
            title="Past analyses in this project"
            style={{ background: "none", border: "none", color: "rgba(255,255,255,0.4)", cursor: "pointer", display: "flex", alignItems: "center", gap: 5, fontSize: 10, fontFamily: "monospace" }}>
            <History size={12} /> History{history.length ? ` (${history.length})` : ""}
          </button>
          {phase === "running" && (
            <motion.div animate={{ opacity: [1, 0.3, 1] }} transition={{ repeat: Infinity, duration: 1.2 }}
              style={{ width: 6, height: 6, borderRadius: "50%", background: "#44ff88" }} />
          )}
          <span style={{ fontSize: 9, color: "rgba(255,255,255,0.25)", letterSpacing: 3 }}>
            {phase === "running" ? "ENCODING BOLD SIGNALS" : phase === "done" ? "ANALYSIS COMPLETE" : "NEMO · TRIBE V2"}
          </span>
        </div>
      </div>

      {/* History slide-out panel */}
      <AnimatePresence>
        {showHistory && (
          <>
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowHistory(false)}
              style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 300 }}
            />
            <motion.div
              initial={{ x: 360 }} animate={{ x: 0 }} exit={{ x: 360 }}
              transition={{ type: "spring", stiffness: 300, damping: 32 }}
              style={{
                position: "fixed", top: 0, right: 0, bottom: 0, width: 360, zIndex: 301,
                background: "rgba(8,8,10,0.98)", borderLeft: "1px solid rgba(255,255,255,0.1)",
                backdropFilter: "blur(20px)", padding: 20, overflowY: "auto", fontFamily: "monospace",
              }}>
              <div style={{ display: "flex", alignItems: "center", marginBottom: 20 }}>
                <History size={13} style={{ color: "rgba(255,255,255,0.6)", marginRight: 8 }} />
                <span style={{ fontSize: 12, color: "#fff", letterSpacing: 1 }}>ANALYSIS HISTORY</span>
                <button onClick={() => setShowHistory(false)}
                  style={{ marginLeft: "auto", background: "none", border: "none", color: "rgba(255,255,255,0.4)", cursor: "pointer" }}>
                  <X size={15} />
                </button>
              </div>
              <div style={{ fontSize: 9, color: "rgba(255,255,255,0.3)", marginBottom: 16, lineHeight: 1.5 }}>
                {history.length} saved {history.length === 1 ? "run" : "runs"} in {projectName}. Click to reload a report.
              </div>
              {history.length === 0 && (
                <div style={{ fontSize: 10, color: "rgba(255,255,255,0.25)", padding: "30px 0", textAlign: "center" }}>
                  No analyses yet. Upload a video to get started.
                </div>
              )}
              {history.map((h) => (
                <div key={h.id}
                  style={{
                    border: "1px solid rgba(255,255,255,0.08)", borderRadius: 4, padding: 12,
                    marginBottom: 10, cursor: "pointer", background: "rgba(255,255,255,0.02)",
                  }}
                  onClick={() => loadStoredReport(h)}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                    <span style={{ fontSize: 10, color: "rgba(255,255,255,0.8)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                      {h.filename}
                    </span>
                    <button
                      onClick={(e) => { e.stopPropagation(); removeStoredReport(h.id); }}
                      title="Delete"
                      style={{ background: "none", border: "none", color: "rgba(255,255,255,0.25)", cursor: "pointer", flexShrink: 0 }}>
                      <Trash2 size={11} />
                    </button>
                  </div>
                  <div style={{ display: "flex", gap: 12, marginBottom: 4 }}>
                    <span style={{ fontSize: 9, color: "#44ff88" }}>Impact {Math.round(h.report.brand_impact_score)}</span>
                    <span style={{ fontSize: 9, color: "#0088ff" }}>Recall {Math.round(h.report.recall_score)}</span>
                    <span style={{ fontSize: 9, color: "#ff7700" }}>Attn {Math.round(h.report.attention_retention)}</span>
                  </div>
                  <span style={{ fontSize: 8, color: "rgba(255,255,255,0.25)" }}>
                    {new Date(h.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Notifications */}
      <div style={{ position: "fixed", top: 56, right: 20, zIndex: 200 }}>
        <AnimatePresence>
          {notifications.map((n) => <AgentNotification key={n.id} text={n.text} type={n.type} />)}
        </AnimatePresence>
      </div>

      {/* Agent popups */}
      <div style={{ position: "fixed", bottom: 20, right: 20, zIndex: 200 }}>
        <AnimatePresence>
          {agentPopups.map((p) => (
            <AgentPopup key={p.id} persona={p.persona} comment={p.comment} sentiment={p.sentiment} />
          ))}
        </AnimatePresence>
      </div>

      {/* WORKSPACE */}
      <div style={{ display: "flex", alignItems: "stretch", minHeight: "100vh", paddingTop: 48 }}>

        {/* LEFT: upload + controls */}
        <div style={{
          width: "36%", minWidth: 300, borderRight: "1px solid rgba(255,255,255,0.07)",
          display: "flex", flexDirection: "column", padding: "40px 32px", gap: 24,
        }}>
          <div>
            <div style={{ fontSize: 9, letterSpacing: 4, color: "rgba(255,255,255,0.2)", marginBottom: 10 }}>
              NEUROTUNNEL · META TRIBE V2
            </div>
            <h1 style={{ fontSize: 26, fontWeight: "bold", lineHeight: 1.15, margin: 0, color: "#fff" }}>
              Your creative.<br />
              200 simulated brains.
            </h1>
            <p style={{ color: "#fff", fontSize: 12, lineHeight: 1.7, marginTop: 10 }}>
              Upload a brand video. TRIBE v2 predicts fMRI-grade BOLD signals across visual, auditory,
              language, and executive cortex — across 200 AI consumer personas — in real-time.
            </p>
          </div>

          <div style={{ display: "flex", gap: 0, borderTop: "1px solid rgba(255,255,255,0.07)", borderBottom: "1px solid rgba(255,255,255,0.07)" }}>
            {[["200","Personas"],["20,484","Vertices"],["7","Dimensions"]].map(([v, l], i) => (
              <div key={l} style={{ flex: 1, padding: "12px 0", textAlign: "center", borderRight: i < 2 ? "1px solid rgba(255,255,255,0.07)" : "none" }}>
                <div style={{ fontSize: 18, fontWeight: "bold" }}>{v}</div>
                <div style={{ fontSize: 8, color: "rgba(255,255,255,0.3)", letterSpacing: 2, marginTop: 2 }}>{l.toUpperCase()}</div>
              </div>
            ))}
          </div>

          {/* Upload zone */}
          <div
            onDrop={onDrop}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onClick={() => (phase === "idle" || phase === "error") ? fileInputRef.current?.click() : null}
            style={{
              border: `1px solid ${dragOver ? "rgba(255,255,255,0.5)" : phase === "running" ? "rgba(68,255,136,0.3)" : phase === "done" ? "rgba(68,255,136,0.5)" : "rgba(255,255,255,0.12)"}`,
              padding: "28px 20px", textAlign: "center",
              cursor: (phase === "idle" || phase === "error") ? "pointer" : "default",
              transition: "all 0.2s", background: dragOver ? "rgba(255,255,255,0.03)" : "transparent",
            }}
          >
            <input ref={fileInputRef} type="file" accept="video/*" style={{ display: "none" }}
              onChange={(e) => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }} />

            {phase === "idle" && (<>
              <Upload size={26} style={{ margin: "0 auto 10px", color: "rgba(255,255,255,0.3)", display: "block" }} />
              <div style={{ fontSize: 13, color: "rgba(255,255,255,0.6)" }}>Drop video or click to upload</div>
              <div style={{ fontSize: 10, color: "rgba(255,255,255,0.25)", marginTop: 5 }}>mp4 · mov · avi · webm</div>
            </>)}
            {phase === "uploading" && <div style={{ fontSize: 13, color: "rgba(255,255,255,0.5)" }}>Uploading…</div>}
            {phase === "running" && (
              <div>
                <motion.div animate={{ opacity: [1, 0.4, 1] }} transition={{ repeat: Infinity, duration: 1.3 }}
                  style={{ fontSize: 11, color: "#44ff88", letterSpacing: 3, marginBottom: 8 }}>
                  ⬢ ENCODING BRAIN ACTIVATIONS
                </motion.div>
                <div style={{ fontSize: 9, color: "rgba(255,255,255,0.25)", letterSpacing: 1 }}>
                  JOB {jobId?.slice(0, 8)} · TRIBE v2 RUNNING
                </div>
                <div style={{ height: 2, background: "rgba(255,255,255,0.08)", marginTop: 12, overflow: "hidden", position: "relative" }}>
                  <motion.div animate={{ x: ["-100%", "100%"] }} transition={{ repeat: Infinity, duration: 1.8, ease: "easeInOut" }}
                    style={{ position: "absolute", inset: 0, background: "linear-gradient(90deg, transparent, #44ff88, transparent)" }} />
                </div>
                {allFrames.length > 0 && (
                  <div style={{ fontSize: 9, color: "rgba(255,255,255,0.3)", marginTop: 8 }}>
                    {allFrames.length} frame{allFrames.length !== 1 ? "s" : ""} received
                  </div>
                )}
              </div>
            )}
            {phase === "done" && (
              <div>
                <CheckCircle size={22} style={{ margin: "0 auto 8px", color: "#44ff88", display: "block" }} />
                <div style={{ fontSize: 12, color: "#44ff88" }}>Analysis complete</div>
                <div style={{ fontSize: 9, color: "rgba(255,255,255,0.25)", marginTop: 4 }}>scroll down for brain report →</div>
              </div>
            )}
            {phase === "error" && (<>
              <AlertTriangle size={22} style={{ margin: "0 auto 8px", color: "#ff4444", display: "block" }} />
              <div style={{ fontSize: 12, color: "#ff4444" }}>Error — see notification</div>
              <div style={{ fontSize: 10, color: "rgba(255,255,255,0.25)", marginTop: 4 }}>Click to retry</div>
            </>)}
          </div>

          {/* Region legend — updates per segment when one is selected */}
          {cognitiveProfile && (() => {
            const segScore = report?.segment_scores?.[selectedSeg ?? -1];
            const displayProfile: Record<string, number> = segScore ? {
              visual_complexity:   segScore.visual,
              auditory_demand:     segScore.auditory,
              language_processing: segScore.language,
              executive_load:      segScore.executive,
            } : cognitiveProfile;
            return (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <div style={{ fontSize: 9, letterSpacing: 3, color: "rgba(255,255,255,0.25)", marginBottom: 12 }}>
                BRAIN REGION ACTIVATION
                {segScore && <span style={{ marginLeft: 8, color: "rgba(255,255,255,0.18)" }}>· SEG {(selectedSeg ?? 0) + 1}</span>}
              </div>
              {[
                { label: "Visual Cortex",  dim: "visual_complexity",   color: "#0099ff" },
                { label: "Auditory",       dim: "auditory_demand",     color: "#cc00ff" },
                { label: "Language",       dim: "language_processing", color: "#ff7700" },
                { label: "Executive/PFC",  dim: "executive_load",      color: "#ff1111" },
              ].map(({ label, dim, color }) => {
                const val = displayProfile[dim] ?? 0;
                return (
                  <div key={dim} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 7 }}>
                    <div style={{ width: 7, height: 7, borderRadius: "50%", background: color, flexShrink: 0 }} />
                    <span style={{ fontSize: 10, color: "rgba(255,255,255,0.5)", flex: 1 }}>{label}</span>
                    <div style={{ width: 70, height: 2, background: "rgba(255,255,255,0.08)" }}>
                      <div style={{ height: "100%", width: `${Math.round(val*100)}%`, background: color, transition: "width 1s ease" }} />
                    </div>
                    <span style={{ fontSize: 10, color, minWidth: 26, textAlign: "right" }}>{Math.round(val*100)}%</span>
                  </div>
                );
              })}
              <div style={{ fontSize: 9, color: "rgba(255,255,255,0.2)", marginTop: 8, letterSpacing: 1 }}>
                CLICK BRAIN REGIONS TO INSPECT →
              </div>
            </motion.div>
            );
          })()}
        </div>

        {/* RIGHT: brain + timeline */}
        <div ref={brainSectionRef} style={{
          flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          position: "relative",
          background: "radial-gradient(ellipse at center, rgba(20,0,60,0.6) 0%, #000 70%)",
          minHeight: "calc(100vh - 48px)",
          padding: "24px 20px",
          gap: 0,
        }}>
          {/* Decorative label */}
          <div style={{
            position: "absolute", left: 16, top: "50%", transform: "translateY(-50%)",
            display: "flex", flexDirection: "column", alignItems: "center", gap: 10,
          }}>
            <div style={{ color: "rgba(255,255,255,0.13)", fontSize: 7, letterSpacing: 3, writingMode: "vertical-rl" }}>
              FSAVERAGE5 CORTICAL SURFACE
            </div>
            <div style={{ width: 1, height: 60, background: "linear-gradient(to bottom, transparent, rgba(136,51,255,0.2), rgba(255,102,0,0.2), transparent)" }} />
            <div style={{ color: "rgba(255,255,255,0.13)", fontSize: 7, letterSpacing: 3, writingMode: "vertical-rl" }}>
              TRIBE V2 · BOLD PREDICTION
            </div>
          </div>

          <BrainVisualization
            activations={activations}
            cognitiveProfile={(() => {
              const s = report?.segment_scores?.[selectedSeg ?? -1];
              return s ? {
                visual_complexity:   s.visual,
                auditory_demand:     s.auditory,
                language_processing: s.language,
                executive_load:      s.executive,
              } : cognitiveProfile;
            })()}
            size={brainSize}
          />

          {/* Timeline scrubber below brain */}
          {allFrames.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              style={{ width: brainSize, marginTop: 8 }}
            >
              <BrainTimeline
                allFrames={allFrames}
                segmentScores={report?.segment_scores ?? []}
                selectedSeg={selectedSeg}
                onSelect={handleSelect}
                width={brainSize}
              />
            </motion.div>
          )}

          {phase === "running" && (
            <motion.div animate={{ opacity: [0.6, 0.2, 0.6] }} transition={{ repeat: Infinity, duration: 2 }}
              style={{ position: "absolute", bottom: 20, fontSize: 9, color: "#44ff88", letterSpacing: 4 }}>
              ⬢ LIVE CORTICAL ENCODING
            </motion.div>
          )}
          {phase === "done" && allFrames.length === 0 && (
            <div style={{ position: "absolute", bottom: 20, fontSize: 9, color: "rgba(255,255,255,0.25)", letterSpacing: 3 }}>
              ↓ SCROLL FOR FULL REPORT
            </div>
          )}
          {phase === "idle" && (
            <div style={{ position: "absolute", bottom: 20, fontSize: 9, color: "rgba(255,255,255,0.2)", letterSpacing: 3 }}>
              UPLOAD A VIDEO TO BEGIN
            </div>
          )}
        </div>
      </div>

      {/* ── ULTRA-DETAILED BRAND REPORT ───────────────────────────────────── */}
      {report && (
        <section style={{ padding: "80px 56px 120px", maxWidth: 1080, margin: "0 auto" }}>
          <motion.div initial={{ opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>

            {/* Report header */}
            <div style={{ marginBottom: 52, borderBottom: "1px solid rgba(255,255,255,0.07)", paddingBottom: 32 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#44ff88", boxShadow: "0 0 8px #44ff88" }} />
                <span style={{ fontSize: 9, color: "rgba(255,255,255,0.25)", letterSpacing: 4 }}>
                  NEMO · CORTICAL BRAND INTELLIGENCE REPORT v2
                </span>
              </div>
              <h2 style={{ fontSize: 38, fontWeight: "bold", letterSpacing: -1, lineHeight: 1.1, marginBottom: 12 }}>
                Neural Impact Analysis
              </h2>
              <p style={{ color: "rgba(255,255,255,0.35)", fontSize: 13, lineHeight: 1.65, maxWidth: 620 }}>
                fMRI-grade BOLD signal prediction across 20,484 cortical vertices on the fsaverage5 surface,
                aggregated across 200 simulated consumer personas. Model: TRIBE v2 (d'Ascoli et al., Meta FAIR, 2026).
              </p>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
                <div style={{ padding: "7px 14px", background: "rgba(255,102,0,0.08)", border: "1px solid rgba(255,102,0,0.2)" }}>
                  <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 9 }}>Peak response: </span>
                  <span style={{ color: "#ff6600", fontWeight: "bold", fontSize: 10 }}>{report.dominant_response.toUpperCase()}</span>
                </div>
                <div style={{ padding: "7px 14px", background: report.visual_hierarchy_intact ? "rgba(68,255,136,0.06)" : "rgba(255,68,68,0.06)", border: `1px solid ${report.visual_hierarchy_intact ? "rgba(68,255,136,0.2)" : "rgba(255,68,68,0.2)"}` }}>
                  <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 9 }}>Visual hierarchy: </span>
                  <span style={{ fontWeight: "bold", fontSize: 10, color: report.visual_hierarchy_intact ? "#44ff88" : "#ff4444" }}>
                    {report.visual_hierarchy_intact ? "V1→MT intact ✓" : "inverted ✗"}
                  </span>
                </div>
                <div style={{ padding: "7px 14px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                  <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 9 }}>Left lang. dominance: </span>
                  <span style={{ fontWeight: "bold", fontSize: 10 }}>{report.language_lateralization.toFixed(0)}%</span>
                </div>
                {currentFile && (
                  <div style={{ padding: "7px 14px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                    <span style={{ color: "rgba(255,255,255,0.3)", fontSize: 9 }}>Source: </span>
                    <span style={{ fontWeight: "bold", fontSize: 10, color: "rgba(255,255,255,0.7)" }}>{currentFile}</span>
                  </div>
                )}
              </div>

              {/* Report actions */}
              <div style={{ display: "flex", gap: 10, marginTop: 22, flexWrap: "wrap" }}>
                <button onClick={exportReportJSON}
                  style={{
                    display: "flex", alignItems: "center", gap: 6, padding: "8px 16px",
                    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.14)",
                    color: "rgba(255,255,255,0.75)", fontFamily: "monospace", fontSize: 10, cursor: "pointer", borderRadius: 3,
                  }}>
                  <Download size={12} /> Export JSON
                </button>
                <button onClick={copyShareLink}
                  style={{
                    display: "flex", alignItems: "center", gap: 6, padding: "8px 16px",
                    background: shareCopied ? "rgba(68,255,136,0.12)" : "rgba(255,255,255,0.05)",
                    border: `1px solid ${shareCopied ? "rgba(68,255,136,0.4)" : "rgba(255,255,255,0.14)"}`,
                    color: shareCopied ? "#44ff88" : "rgba(255,255,255,0.75)", fontFamily: "monospace", fontSize: 10, cursor: "pointer", borderRadius: 3,
                  }}>
                  {shareCopied ? <CheckCircle size={12} /> : <Share2 size={12} />}
                  {shareCopied ? "Link copied" : "Copy share link"}
                </button>
                <button onClick={() => router.push(`/compare?name=${encodeURIComponent(projectName)}`)}
                  style={{
                    display: "flex", alignItems: "center", gap: 6, padding: "8px 16px",
                    background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.14)",
                    color: "rgba(255,255,255,0.75)", fontFamily: "monospace", fontSize: 10, cursor: "pointer", borderRadius: 3,
                  }}>
                  <GitCompare size={12} /> A/B Compare
                </button>
              </div>
            </div>

            {/* 7 score rings */}
            <div style={{ marginBottom: 56 }}>
              <div style={{ fontSize: 9, letterSpacing: 3, color: "rgba(255,255,255,0.3)", marginBottom: 20 }}>
                COMPOSITE CORTICAL INTELLIGENCE SCORES
              </div>
              <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "flex-start" }}>
                <ScoreRing value={report.brand_impact_score} label="Brand Impact" plain="overall brain score" color="#44ff88" size={96} />
                <ScoreRing value={report.recall_score}        label="Recall Score"   plain="message stickiness" color="#44aaff" size={96} />
                <ScoreRing value={report.attention_retention} label="Attention"      plain="viewer held" color="#ffaa44" size={96} />
                <ScoreRing value={report.multimodal_synergy}  label="AV Synergy"    plain="senses aligned" color="#cc44ff" size={96} />
                <ScoreRing value={report.emotional_signal}    label="Emotion"       plain="TPJ / angular" color="#ff7700" size={96} />
                <ScoreRing value={report.memory_encoding}     label="Encoding"      plain="long-term memory" color="#ff44aa" size={96} />
                <ScoreRing value={report.cortical_depth}      label="Cortical Depth" plain="layers engaged" color="#44ffcc" size={96} />
              </div>
            </div>

            {/* Viral Mechanics */}
            {report.segment_scores.length > 0 && (
              <div style={{ marginBottom: 56, borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: 36 }}>
                <ViralMechanicsSection report={report} />
              </div>
            )}

            {/* Timeline (interactive, drives brain) */}
            {report.segment_scores.length > 0 && (
              <div style={{ marginBottom: 56, borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: 36 }}>
                <ReportTimeline
                  segments={report.segment_scores}
                  selectedSeg={selectedSeg}
                  allFrames={allFrames}
                  onSelect={handleSelect}
                />
              </div>
            )}

            {/* Temporal Activation Chart + Dip Detection */}
            {report.segment_scores.length > 1 && (
              <div style={{ marginBottom: 40, borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: 36 }}>
                <TemporalActivationChart report={report} />
              </div>
            )}

            {/* Editing Findings Panel */}
            {report.segment_scores.length > 2 && (
              <div style={{ marginBottom: 56 }}>
                <EditingFindingsPanel report={report} />
              </div>
            )}

            {/* Audience Intelligence */}
            <div style={{ marginBottom: 56, borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: 36 }}>
              <AudienceIntelligenceSection report={report} />
            </div>

            {/* Demographic Cohort Response */}
            {report.segment_scores.length > 1 && (
              <div style={{ marginBottom: 56, borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: 36 }}>
                <DemographicCohortSection report={report} />
              </div>
            )}

            {/* Visual + Auditory 2-col */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 48, marginBottom: 56, borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: 36 }}>
              <VisualSection vd={report.visual_detail} cogProfile={report.cognitive_profile} />
              <AuditorySection ad={report.auditory_detail} />
            </div>

            {/* Language + Executive 2-col */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 48, marginBottom: 56, borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: 36 }}>
              <LanguageSection ld={report.language_detail} report={report} />
              <ExecutiveSection ed={report.executive_detail} />
            </div>

            {/* Yeo 7-Network Mapping */}
            <div style={{ marginBottom: 56, borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: 36 }}>
              <YeoNetworkSection report={report} />
            </div>

            {/* Neural Fingerprint Radar */}
            <div style={{ marginBottom: 56, borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: 36 }}>
              <NeuralFingerprintSection report={report} />
            </div>

            {/* Multimodal + Emotional */}
            <div style={{ marginBottom: 56, borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: 36 }}>
              <MultimodalSection report={report} />
            </div>

            {/* TRIBE Cortical Activation Heatmap — between multimodal and processing order */}
            {allFrames.length > 0 && (() => {
              const cur = selectedSeg ?? allFrames.length - 1;
              const pct = (cur / Math.max(1, allFrames.length - 1)) * 100;
              const seg = report.segment_scores?.[cur];
              const dimEntries = seg ? ([
                { label: "VISUAL",    val: seg.visual,    color: "#0088ff" },
                { label: "AUDITORY",  val: seg.auditory,  color: "#cc00ff" },
                { label: "LANGUAGE",  val: seg.language,  color: "#ff7700" },
                { label: "EXECUTIVE", val: seg.executive, color: "#ff2222" },
              ] as const) : [];
              return (
                <div style={{ marginBottom: 56, borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: 36 }}>
                  <style>{`
                    .tribe-scrubber { -webkit-appearance: none; appearance: none; outline: none; cursor: pointer; display: block; }
                    .tribe-scrubber::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; border-radius: 50%; background: #fff; box-shadow: 0 0 8px 2px rgba(255,160,0,0.8); cursor: pointer; margin-top: -4px; }
                    .tribe-scrubber::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; }
                    .tribe-scrubber::-moz-range-thumb { width: 14px; height: 14px; border-radius: 50%; background: #fff; border: none; box-shadow: 0 0 8px 2px rgba(255,160,0,0.8); cursor: pointer; }
                  `}</style>

                  <SectionHeader label="CORTICAL ACTIVATION HEATMAP" />
                  <p style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.6, marginBottom: 28 }}>
                    TRIBE v2 predicted BOLD signal across all 20,484 cortical vertices for this segment.
                    Drag the slider to scrub through each second of your video.
                    <PlainChip text="brain reading per second" />
                  </p>

                  <div style={{ display: "flex", justifyContent: "center" }}>
                    <div style={{ display: "flex", gap: 32, alignItems: "flex-start" }}>
                      {/* Brain */}
                      <div style={{ flexShrink: 0 }}>
                        <BrainVisualization
                          activations={selectedSeg !== null ? allFrames[selectedSeg] : allFrames[allFrames.length - 1]}
                          colorScheme="tribe"
                          size={520}
                        />
                      </div>

                      {/* Vertical legend bar + vertical scrubber */}
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0, height: 520 }}>
                        <span style={{ fontSize: 9, letterSpacing: 1, color: "rgba(255,255,255,0.35)", marginBottom: 6 }}>HIGH</span>
                        <div style={{ display: "flex", gap: 10, flex: 1 }}>
                          {/* Gradient legend bar */}
                          <div style={{ width: 8, background: "linear-gradient(to bottom, #ffffff, #ffd700, #ff8c00, #ff4500, #8b0000, #000000)", borderRadius: 3 }} />
                          {/* Vertical slider via CSS rotate trick */}
                          {allFrames.length > 1 && (
                            <div style={{ position: "relative", width: 24, display: "flex", alignItems: "center", justifyContent: "center" }}>
                              <input
                                type="range"
                                className="tribe-scrubber"
                                min={0}
                                max={allFrames.length - 1}
                                value={cur}
                                onChange={(e) => handleSelect(Number(e.target.value))}
                                style={{
                                  position: "absolute",
                                  width: 420,
                                  height: 6,
                                  borderRadius: 3,
                                  transform: "rotate(-90deg)",
                                  background: `linear-gradient(to right, #000 0%, #8b0000 ${pct*0.25}%, #ff4500 ${pct*0.60}%, #ff8c00 ${pct*0.80}%, #ffd700 ${pct}%, rgba(255,255,255,0.1) ${pct}%, rgba(255,255,255,0.1) 100%)`,
                                }}
                              />
                            </div>
                          )}
                        </div>
                        <span style={{ fontSize: 9, letterSpacing: 1, color: "rgba(255,255,255,0.35)", marginTop: 6 }}>LOW</span>
                        <div style={{ marginTop: 12, fontSize: 8, color: "rgba(255,255,255,0.2)", letterSpacing: 2 }}>
                          SEG {cur + 1}/{allFrames.length}
                        </div>
                      </div>

                      {/* Dimension key — rounded pill cards */}
                      {dimEntries.length > 0 && (
                        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-evenly", height: 520, flexShrink: 0, width: 160 }}>
                          {dimEntries.map(({ label, val, color }) => (
                            <div key={label} style={{
                              border: `1px solid ${color}55`,
                              background: `${color}14`,
                              borderRadius: 12,
                              padding: "14px 18px",
                            }}>
                              <div style={{ fontSize: 8, letterSpacing: 2, color: "rgba(255,255,255,0.35)", marginBottom: 6 }}>{label}</div>
                              <div style={{ fontSize: 26, fontWeight: "bold", color, lineHeight: 1 }}>{val < 0.01 ? "< 1" : Math.round(val * 100)}%</div>
                              <div style={{ fontSize: 8, color: "rgba(255,255,255,0.18)", letterSpacing: 1, marginTop: 6 }}>BOLD activation</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Processing order */}
            <div style={{ marginBottom: 56, borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: 36 }}>
              <ProcessingOrderSection report={report} />
            </div>

            {/* Risk flags */}
            {report.risk_flags.length > 0 && (
              <div style={{ marginBottom: 48, borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: 36 }}>
                <SectionHeader label="RISK FLAGS" />
                {report.risk_flags.map((flag, i) => (
                  <div key={i} style={{
                    display: "flex", gap: 12, padding: "14px 16px", marginBottom: 10,
                    border: "1px solid rgba(255,68,68,0.2)", background: "rgba(255,68,68,0.04)",
                  }}>
                    <AlertTriangle size={13} color="#ff4444" style={{ flexShrink: 0, marginTop: 2 }} />
                    <span style={{ fontSize: 12, color: "rgba(255,255,255,0.75)", lineHeight: 1.6 }}>{flag}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Recommendations */}
            {report.recommendations && report.recommendations.length > 0 && (
              <div style={{ marginBottom: 56, borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: 36 }}>
                <SectionHeader label="OPTIMIZATION RECOMMENDATIONS" />
                {report.recommendations.map((rec, i) => {
                  const priColor = rec.priority === "high" ? "#ff4444" : rec.priority === "medium" ? "#ffaa00" : "#44ff88";
                  return (
                    <div key={i} style={{
                      padding: "16px 20px", marginBottom: 14,
                      border: `1px solid ${priColor}22`,
                      background: `${priColor}06`,
                    }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                        <span style={{ fontSize: 7, padding: "2px 7px", background: `${priColor}22`, color: priColor, letterSpacing: 1, border: `1px solid ${priColor}44` }}>
                          {rec.priority.toUpperCase()}
                        </span>
                        <span style={{ fontSize: 13, fontWeight: "bold", color: "rgba(255,255,255,0.9)" }}>
                          {rec.title}
                        </span>
                      </div>
                      <p style={{ fontSize: 12, color: "rgba(255,255,255,0.55)", lineHeight: 1.7, margin: 0 }}>
                        {rec.detail}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Peak latency chart */}
            {Object.keys(report.temporal.peak_latencies).length > 0 && (
              <div style={{ borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: 36 }}>
                <SectionHeader label="PEAK RESPONSE LATENCY BY CORTICAL REGION" />
                <p style={{ fontSize: 10, color: "rgba(255,255,255,0.3)", lineHeight: 1.6, marginBottom: 20 }}>
                  When (in seconds) each brain region produced its maximum BOLD signal in response to your video.
                  Earlier peaks indicate sensory/perceptual processing; later peaks indicate higher-order
                  cognitive and mnemonic integration.
                  <PlainChip text="when brain fires" />
                </p>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {Object.entries(report.temporal.peak_latencies)
                    .sort(([, a], [, b]) => a - b)
                    .map(([roi, lat]) => {
                      const dimColor =
                        ["V1","V2_V3","V4_FFC","MT_MST","V_dorsal"].includes(roi) ? "#0088ff" :
                        ["A1","A_belt","STS"].includes(roi) ? "#cc00ff" :
                        ["Broca44","Broca45","Wernicke","Angular","STS_lang"].includes(roi) ? "#ff7700" : "#ff2222";
                      return (
                        <div key={roi} style={{
                          padding: "10px 14px", border: `1px solid ${dimColor}33`,
                          background: `${dimColor}08`,
                        }}>
                          <div style={{ fontSize: 10, fontWeight: "bold", color: dimColor }}>{roi}</div>
                          <div style={{ fontSize: 16, fontWeight: "bold", marginTop: 2 }}>{lat.toFixed(0)}s</div>
                        </div>
                      );
                    })
                  }
                </div>
              </div>
            )}

          </motion.div>
        </section>
      )}
    </div>
  );
}

export default function AnalyzePage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: "100vh", background: "#000", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "monospace", color: "rgba(255,255,255,0.4)", letterSpacing: 3, fontSize: 11 }}>
        LOADING WORKSPACE…
      </div>
    }>
      <AnalyzeContent />
    </Suspense>
  );
}
