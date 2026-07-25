"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, GitCompare, Trophy } from "lucide-react";
import { listReports, type StoredReport, type BrandReport } from "@/lib/reports";
import { FINGERPRINT_AXES, fingerprintFromReport } from "@/lib/benchmarks";

// Metrics compared side by side. `higherIsBetter` drives the verdict logic.
const METRICS: { key: keyof BrandReport; label: string; higherIsBetter: boolean }[] = [
  { key: "brand_impact_score",      label: "Brand Impact",        higherIsBetter: true },
  { key: "recall_score",            label: "24h Recall",          higherIsBetter: true },
  { key: "attention_retention",     label: "Attention Retention", higherIsBetter: true },
  { key: "multimodal_synergy",      label: "AV Synergy",          higherIsBetter: true },
  { key: "emotional_signal",        label: "Emotional Signal",    higherIsBetter: true },
  { key: "memory_encoding",         label: "Memory Encoding",     higherIsBetter: true },
  { key: "cortical_depth",          label: "Cortical Depth",      higherIsBetter: true },
  { key: "language_lateralization", label: "Left Lateralization", higherIsBetter: true },
];

const COLOR_A = "#44ff88";
const COLOR_B = "#0088ff";

function num(r: BrandReport, k: keyof BrandReport): number {
  const v = r[k];
  return typeof v === "number" ? v : 0;
}

function OverlayRadar({ a, b }: { a: BrandReport; b: BrandReport }) {
  const fpA = fingerprintFromReport(a);
  const fpB = fingerprintFromReport(b);
  const sz = 340, cx = 170, cy = 170, maxR = 130;
  const n = FINGERPRINT_AXES.length;
  const ang = (i: number) => (i * 2 * Math.PI) / n - Math.PI / 2;
  const pt = (val: number, i: number) => ({
    x: cx + (val / 100) * maxR * Math.cos(ang(i)),
    y: cy + (val / 100) * maxR * Math.sin(ang(i)),
  });
  const poly = (vals: number[]) => vals.map((v, i) => { const p = pt(v, i); return `${p.x},${p.y}`; }).join(" ");
  const valsA = FINGERPRINT_AXES.map((x) => fpA[x.key]);
  const valsB = FINGERPRINT_AXES.map((x) => fpB[x.key]);

  return (
    <svg width={sz} height={sz} viewBox={`0 0 ${sz} ${sz}`} style={{ flexShrink: 0 }}>
      {[25, 50, 75, 100].map((level) => (
        <polygon key={level}
          points={FINGERPRINT_AXES.map((_, i) => { const p = pt(level, i); return `${p.x},${p.y}`; }).join(" ")}
          fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={1} />
      ))}
      {FINGERPRINT_AXES.map((_, i) => { const p = pt(100, i); return <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="rgba(255,255,255,0.06)" strokeWidth={1} />; })}
      <polygon points={poly(valsB)} fill="rgba(0,136,255,0.10)" stroke={COLOR_B} strokeWidth={1.5} />
      <polygon points={poly(valsA)} fill="rgba(68,255,136,0.10)" stroke={COLOR_A} strokeWidth={1.5} />
      {FINGERPRINT_AXES.map((d, i) => {
        const p = pt(120, i);
        const anchor = p.x < cx - 20 ? "end" : p.x > cx + 20 ? "start" : "middle";
        return <text key={i} x={p.x} y={p.y + 4} textAnchor={anchor} fill="rgba(255,255,255,0.45)" fontSize={9} fontFamily="monospace">{d.axis}</text>;
      })}
    </svg>
  );
}

function ReportPicker({ label, color, reports, value, onChange }: {
  label: string; color: string; reports: StoredReport[]; value: string; onChange: (id: string) => void;
}) {
  return (
    <div style={{ flex: 1, minWidth: 240 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <div style={{ width: 8, height: 8, borderRadius: "50%", background: color }} />
        <span style={{ fontSize: 10, letterSpacing: 2, color: "rgba(255,255,255,0.5)" }}>{label}</span>
      </div>
      <select value={value} onChange={(e) => onChange(e.target.value)}
        style={{
          width: "100%", background: "rgba(255,255,255,0.05)", border: `1px solid ${color}44`,
          color: "rgba(255,255,255,0.85)", fontFamily: "monospace", fontSize: 11,
          padding: "10px 12px", borderRadius: 4, cursor: "pointer", outline: "none",
        }}>
        <option value="" style={{ background: "#111" }}>— select an analysis —</option>
        {reports.map((r) => (
          <option key={r.id} value={r.id} style={{ background: "#111" }}>
            {r.filename} · impact {Math.round(r.report.brand_impact_score)} · {new Date(r.createdAt).toLocaleDateString()}
          </option>
        ))}
      </select>
    </div>
  );
}

function CompareContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectName = searchParams.get("name") ?? undefined;

  const [reports, setReports] = useState<StoredReport[]>([]);
  const [idA, setIdA] = useState("");
  const [idB, setIdB] = useState("");

  useEffect(() => {
    const list = listReports(projectName);
    setReports(list);
    if (list.length >= 2) { setIdA(list[0].id); setIdB(list[1].id); }
    else if (list.length === 1) { setIdA(list[0].id); }
  }, [projectName]);

  const repA = reports.find((r) => r.id === idA);
  const repB = reports.find((r) => r.id === idB);

  const verdict = useMemo(() => {
    if (!repA || !repB) return null;
    let winsA = 0, winsB = 0;
    for (const m of METRICS) {
      const va = num(repA.report, m.key), vb = num(repB.report, m.key);
      if (Math.abs(va - vb) < 0.5) continue;
      const aWins = m.higherIsBetter ? va > vb : va < vb;
      if (aWins) winsA++; else winsB++;
    }
    const overall = num(repA.report, "brand_impact_score") >= num(repB.report, "brand_impact_score") ? "A" : "B";
    return { winsA, winsB, overall };
  }, [repA, repB]);

  return (
    <div style={{ background: "#000", color: "#fff", fontFamily: "monospace", minHeight: "100vh" }}>
      {/* Header */}
      <div style={{
        position: "fixed", top: 0, left: 0, right: 0, zIndex: 100,
        background: "rgba(0,0,0,0.82)", backdropFilter: "blur(14px)",
        borderBottom: "1px solid rgba(255,255,255,0.07)",
        display: "flex", alignItems: "center", gap: 14, padding: "11px 24px", height: 48,
      }}>
        <button onClick={() => router.back()}
          style={{ background: "none", border: "none", color: "rgba(255,255,255,0.35)", cursor: "pointer", display: "flex", alignItems: "center", gap: 5, fontSize: 11, fontFamily: "monospace" }}>
          <ArrowLeft size={11} /> Back
        </button>
        <span style={{ color: "rgba(255,255,255,0.12)" }}>/</span>
        <GitCompare size={13} style={{ color: "rgba(255,255,255,0.6)" }} />
        <span style={{ fontSize: 12, color: "rgba(255,255,255,0.85)", fontWeight: "bold" }}>A/B Compare</span>
        {projectName && <span style={{ fontSize: 10, color: "rgba(255,255,255,0.3)" }}>· {projectName}</span>}
      </div>

      <section style={{ padding: "80px 40px 120px", maxWidth: 1040, margin: "0 auto" }}>
        <h1 style={{ fontSize: 30, fontWeight: "bold", letterSpacing: -0.5, marginBottom: 10 }}>
          Which cut wins the brain?
        </h1>
        <p style={{ color: "rgba(255,255,255,0.35)", fontSize: 12, lineHeight: 1.6, marginBottom: 32, maxWidth: 620 }}>
          Put two analyses head-to-head across every cortical metric. The overlaid fingerprint shows where each
          version dominates; the scoreboard below calls the winner on each dimension.
        </p>

        {reports.length < 2 ? (
          <div style={{ border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, padding: 40, textAlign: "center" }}>
            <div style={{ fontSize: 13, color: "rgba(255,255,255,0.6)", marginBottom: 8 }}>
              You need at least two saved analyses to compare.
            </div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", marginBottom: 20 }}>
              Run analyses on two different cuts — they’re saved automatically — then come back here.
            </div>
            <button onClick={() => router.push(`/analyze${projectName ? `?name=${encodeURIComponent(projectName)}` : ""}`)}
              style={{ padding: "10px 20px", background: "rgba(68,255,136,0.1)", border: "1px solid rgba(68,255,136,0.3)", color: "#44ff88", fontFamily: "monospace", fontSize: 11, cursor: "pointer", borderRadius: 4 }}>
              Go analyze a video
            </button>
          </div>
        ) : (
          <>
            {/* Pickers */}
            <div style={{ display: "flex", gap: 24, marginBottom: 40, flexWrap: "wrap" }}>
              <ReportPicker label="VERSION A" color={COLOR_A} reports={reports} value={idA} onChange={setIdA} />
              <ReportPicker label="VERSION B" color={COLOR_B} reports={reports} value={idB} onChange={setIdB} />
            </div>

            {repA && repB && (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
                {/* Verdict banner */}
                {verdict && (
                  <div style={{
                    display: "flex", alignItems: "center", gap: 14, padding: "18px 22px", marginBottom: 32,
                    background: verdict.overall === "A" ? "rgba(68,255,136,0.07)" : "rgba(0,136,255,0.07)",
                    border: `1px solid ${verdict.overall === "A" ? "rgba(68,255,136,0.3)" : "rgba(0,136,255,0.3)"}`,
                    borderRadius: 6,
                  }}>
                    <Trophy size={22} style={{ color: verdict.overall === "A" ? COLOR_A : COLOR_B, flexShrink: 0 }} />
                    <div>
                      <div style={{ fontSize: 14, fontWeight: "bold", color: verdict.overall === "A" ? COLOR_A : COLOR_B }}>
                        {verdict.overall === "A" ? repA.filename : repB.filename} wins overall
                      </div>
                      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.5)", marginTop: 3 }}>
                        Higher brand impact, and takes {verdict.overall === "A" ? verdict.winsA : verdict.winsB} of {METRICS.length} cortical metrics
                        {" "}(A {verdict.winsA} · B {verdict.winsB}).
                      </div>
                    </div>
                  </div>
                )}

                {/* Radar overlay */}
                <div style={{ display: "flex", gap: 40, alignItems: "center", flexWrap: "wrap", marginBottom: 40 }}>
                  <OverlayRadar a={repA.report} b={repB.report} />
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ fontSize: 9, letterSpacing: 2, color: "rgba(255,255,255,0.25)", marginBottom: 14 }}>
                      OVERLAID NEURAL FINGERPRINT
                    </div>
                    <div style={{ display: "flex", gap: 20, marginBottom: 18 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                        <div style={{ width: 16, height: 2, background: COLOR_A }} />
                        <span style={{ fontSize: 9, color: "rgba(255,255,255,0.55)" }}>{repA.filename}</span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                        <div style={{ width: 16, height: 2, background: COLOR_B }} />
                        <span style={{ fontSize: 9, color: "rgba(255,255,255,0.55)" }}>{repB.filename}</span>
                      </div>
                    </div>
                    {FINGERPRINT_AXES.map((ax) => {
                      const va = fingerprintFromReport(repA.report)[ax.key];
                      const vb = fingerprintFromReport(repB.report)[ax.key];
                      const d = va - vb;
                      return (
                        <div key={ax.key} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 7 }}>
                          <span style={{ fontSize: 9, color: "rgba(255,255,255,0.5)", width: 72 }}>{ax.axis}</span>
                          <span style={{ fontSize: 10, color: COLOR_A, width: 26, textAlign: "right" }}>{va}</span>
                          <span style={{ fontSize: 8, color: "rgba(255,255,255,0.2)" }}>vs</span>
                          <span style={{ fontSize: 10, color: COLOR_B, width: 26 }}>{vb}</span>
                          <span style={{ fontSize: 9, color: d > 0 ? COLOR_A : d < 0 ? COLOR_B : "rgba(255,255,255,0.3)", marginLeft: "auto" }}>
                            {d > 0 ? `A +${d}` : d < 0 ? `B +${-d}` : "tie"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Metric scoreboard */}
                <div style={{ fontSize: 9, letterSpacing: 2, color: "rgba(255,255,255,0.25)", marginBottom: 14 }}>
                  METRIC SCOREBOARD
                </div>
                <div style={{ border: "1px solid rgba(255,255,255,0.08)", borderRadius: 6, overflow: "hidden" }}>
                  {METRICS.map((m, idx) => {
                    const va = num(repA.report, m.key), vb = num(repB.report, m.key);
                    const d = va - vb;
                    const aWins = Math.abs(d) >= 0.5 && (m.higherIsBetter ? va > vb : va < vb);
                    const bWins = Math.abs(d) >= 0.5 && !aWins;
                    const max = Math.max(va, vb, 1);
                    return (
                      <div key={m.key} style={{
                        display: "flex", alignItems: "center", gap: 16, padding: "14px 18px",
                        background: idx % 2 ? "rgba(255,255,255,0.015)" : "transparent",
                      }}>
                        <span style={{ fontSize: 11, color: "rgba(255,255,255,0.6)", width: 150, flexShrink: 0 }}>{m.label}</span>
                        {/* A bar */}
                        <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 8, justifyContent: "flex-end" }}>
                          <span style={{ fontSize: 11, color: aWins ? COLOR_A : "rgba(255,255,255,0.5)", fontWeight: aWins ? "bold" : "normal" }}>{va.toFixed(1)}</span>
                          <div style={{ width: 90, height: 5, background: "rgba(255,255,255,0.06)", borderRadius: 3, overflow: "hidden", display: "flex", justifyContent: "flex-end" }}>
                            <div style={{ width: `${(va / max) * 100}%`, height: "100%", background: COLOR_A, opacity: aWins ? 1 : 0.4 }} />
                          </div>
                        </div>
                        <span style={{ fontSize: 8, color: "rgba(255,255,255,0.2)", width: 30, textAlign: "center", flexShrink: 0 }}>
                          {aWins ? "◄ A" : bWins ? "B ►" : "="}
                        </span>
                        {/* B bar */}
                        <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 8 }}>
                          <div style={{ width: 90, height: 5, background: "rgba(255,255,255,0.06)", borderRadius: 3, overflow: "hidden" }}>
                            <div style={{ width: `${(vb / max) * 100}%`, height: "100%", background: COLOR_B, opacity: bWins ? 1 : 0.4 }} />
                          </div>
                          <span style={{ fontSize: 11, color: bWins ? COLOR_B : "rgba(255,255,255,0.5)", fontWeight: bWins ? "bold" : "normal" }}>{vb.toFixed(1)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

export default function ComparePage() {
  return (
    <Suspense fallback={<div style={{ background: "#000", minHeight: "100vh" }} />}>
      <CompareContent />
    </Suspense>
  );
}
