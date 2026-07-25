"use client";

import React, { use, useMemo } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { decodeSharedReport, type BrandReport } from "@/lib/reports";
import { FINGERPRINT_AXES, fingerprintFromReport, getBenchmark } from "@/lib/benchmarks";

function Ring({ value, label, plain, color }: { value: number; label: string; plain: string; color: string }) {
  const sz = 96, r = sz * 0.42, circ = 2 * Math.PI * r;
  return (
    <div style={{ textAlign: "center", fontFamily: "monospace" }}>
      <svg width={sz} height={sz} viewBox={`0 0 ${sz} ${sz}`}>
        <circle cx={sz / 2} cy={sz / 2} r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={7} />
        <circle cx={sz / 2} cy={sz / 2} r={r} fill="none" stroke={color} strokeWidth={7}
          strokeDasharray={circ} strokeDashoffset={circ * (1 - value / 100)}
          strokeLinecap="round" transform={`rotate(-90 ${sz / 2} ${sz / 2})`} />
        <text x={sz / 2} y={sz / 2 + 5} textAnchor="middle" fontSize={sz * 0.2} fill="white" fontFamily="monospace" fontWeight="bold">
          {Math.round(value)}
        </text>
      </svg>
      <div style={{ fontSize: 9, color: "rgba(255,255,255,0.4)", letterSpacing: 1, marginTop: 3 }}>{label.toUpperCase()}</div>
      <div style={{ fontSize: 7, color: "rgba(255,255,255,0.22)", marginTop: 2 }}>{plain}</div>
    </div>
  );
}

function Radar({ report }: { report: BrandReport }) {
  const bench = getBenchmark("generic");
  const fp = fingerprintFromReport(report);
  const sz = 300, cx = 150, cy = 150, maxR = 116;
  const n = FINGERPRINT_AXES.length;
  const ang = (i: number) => (i * 2 * Math.PI) / n - Math.PI / 2;
  const pt = (val: number, i: number) => ({ x: cx + (val / 100) * maxR * Math.cos(ang(i)), y: cy + (val / 100) * maxR * Math.sin(ang(i)) });
  const poly = (vals: number[]) => vals.map((v, i) => { const p = pt(v, i); return `${p.x},${p.y}`; }).join(" ");
  return (
    <svg width={sz} height={sz} viewBox={`0 0 ${sz} ${sz}`} style={{ flexShrink: 0 }}>
      {[25, 50, 75, 100].map((level) => (
        <polygon key={level} points={FINGERPRINT_AXES.map((_, i) => { const p = pt(level, i); return `${p.x},${p.y}`; }).join(" ")} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={1} />
      ))}
      {FINGERPRINT_AXES.map((_, i) => { const p = pt(100, i); return <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="rgba(255,255,255,0.06)" strokeWidth={1} />; })}
      <polygon points={poly(FINGERPRINT_AXES.map((x) => bench.vector[x.key]))} fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.2)" strokeWidth={1} strokeDasharray="4 4" />
      <polygon points={poly(FINGERPRINT_AXES.map((x) => fp[x.key]))} fill="rgba(68,255,136,0.08)" stroke="#44ff88" strokeWidth={1.5} />
      {FINGERPRINT_AXES.map((d, i) => {
        const p = pt(122, i);
        const anchor = p.x < cx - 20 ? "end" : p.x > cx + 20 ? "start" : "middle";
        return <text key={i} x={p.x} y={p.y + 4} textAnchor={anchor} fill="rgba(255,255,255,0.45)" fontSize={9} fontFamily="monospace">{d.axis}</text>;
      })}
    </svg>
  );
}

export default function SharedReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const decoded = useMemo(() => decodeSharedReport(id), [id]);

  if (!decoded) {
    return (
      <div style={{ background: "#000", color: "#fff", fontFamily: "monospace", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 16 }}>
        <AlertTriangle size={32} style={{ color: "#ff6600" }} />
        <div style={{ fontSize: 14 }}>This shared report link is invalid or corrupted.</div>
        <Link href="/" style={{ color: "#44ff88", fontSize: 12 }}>← Back to Nemo</Link>
      </div>
    );
  }

  const { report, projectName, filename } = decoded;
  const rings = [
    { v: report.brand_impact_score, label: "Brand Impact", plain: "overall brain score", c: "#44ff88" },
    { v: report.recall_score, label: "Recall", plain: "message stickiness", c: "#44aaff" },
    { v: report.attention_retention, label: "Attention", plain: "viewer held", c: "#ffaa44" },
    { v: report.multimodal_synergy, label: "AV Synergy", plain: "senses aligned", c: "#cc44ff" },
    { v: report.emotional_signal, label: "Emotion", plain: "TPJ / angular", c: "#ff7700" },
    { v: report.memory_encoding, label: "Encoding", plain: "long-term memory", c: "#ff44aa" },
    { v: report.cortical_depth, label: "Depth", plain: "layers engaged", c: "#44ffcc" },
  ];

  return (
    <div style={{ background: "#000", color: "#fff", fontFamily: "monospace", minHeight: "100vh" }}>
      <div style={{
        position: "fixed", top: 0, left: 0, right: 0, zIndex: 100,
        background: "rgba(0,0,0,0.82)", backdropFilter: "blur(14px)",
        borderBottom: "1px solid rgba(255,255,255,0.07)",
        display: "flex", alignItems: "center", gap: 12, padding: "11px 24px", height: 48,
      }}>
        <Link href="/" style={{ fontSize: 13, color: "#fff", fontWeight: "bold", textDecoration: "none" }}>NEMO</Link>
        <span style={{ color: "rgba(255,255,255,0.12)" }}>/</span>
        <span style={{ fontSize: 11, color: "rgba(255,255,255,0.4)" }}>Shared report</span>
        <span style={{ marginLeft: "auto", fontSize: 9, color: "rgba(255,255,255,0.25)", letterSpacing: 2 }}>READ-ONLY</span>
      </div>

      <section style={{ padding: "80px 40px 120px", maxWidth: 1000, margin: "0 auto" }}>
        <div style={{ marginBottom: 40, borderBottom: "1px solid rgba(255,255,255,0.07)", paddingBottom: 28 }}>
          <div style={{ fontSize: 9, color: "rgba(255,255,255,0.25)", letterSpacing: 4, marginBottom: 12 }}>
            NEMO · CORTICAL BRAND INTELLIGENCE REPORT
          </div>
          <h1 style={{ fontSize: 32, fontWeight: "bold", letterSpacing: -0.5, marginBottom: 8 }}>Neural Impact Analysis</h1>
          <div style={{ display: "flex", gap: 16, fontSize: 11, color: "rgba(255,255,255,0.4)" }}>
            <span>Project: <span style={{ color: "rgba(255,255,255,0.7)" }}>{projectName}</span></span>
            <span>Source: <span style={{ color: "rgba(255,255,255,0.7)" }}>{filename}</span></span>
            <span>Peak: <span style={{ color: "#ff6600" }}>{report.dominant_response.toUpperCase()}</span></span>
          </div>
        </div>

        <div style={{ fontSize: 9, letterSpacing: 3, color: "rgba(255,255,255,0.3)", marginBottom: 20 }}>COMPOSITE CORTICAL SCORES</div>
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap", marginBottom: 52 }}>
          {rings.map((r) => <Ring key={r.label} value={r.v} label={r.label} plain={r.plain} color={r.c} />)}
        </div>

        <div style={{ fontSize: 9, letterSpacing: 3, color: "rgba(255,255,255,0.3)", marginBottom: 20 }}>NEURAL FINGERPRINT</div>
        <div style={{ display: "flex", gap: 40, alignItems: "center", flexWrap: "wrap", marginBottom: 52 }}>
          <Radar report={report} />
          <div style={{ flex: 1, minWidth: 220 }}>
            {FINGERPRINT_AXES.map((ax) => {
              const val = fingerprintFromReport(report)[ax.key];
              const ref = getBenchmark("generic").vector[ax.key];
              const d = val - ref;
              return (
                <div key={ax.key} style={{ marginBottom: 11 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                    <span style={{ fontSize: 10, color: "rgba(255,255,255,0.55)" }}>{ax.full}</span>
                    <span style={{ fontSize: 11, fontWeight: "bold", color: ax.color }}>{val}
                      <span style={{ fontSize: 8, color: d > 0 ? "#44ff88" : "#ff4444", marginLeft: 6 }}>{d > 0 ? `+${d}` : d}</span>
                    </span>
                  </div>
                  <div style={{ height: 3, background: "rgba(255,255,255,0.07)", borderRadius: 2, position: "relative" }}>
                    <div style={{ height: "100%", width: `${val}%`, background: `linear-gradient(to right, ${ax.color}66, ${ax.color})`, borderRadius: 2 }} />
                    <div style={{ position: "absolute", top: -2, left: `${ref}%`, width: 1, height: 7, background: "rgba(255,255,255,0.35)" }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {report.recommendations.length > 0 && (
          <>
            <div style={{ fontSize: 9, letterSpacing: 3, color: "rgba(255,255,255,0.3)", marginBottom: 20 }}>RECOMMENDATIONS</div>
            <div style={{ marginBottom: 40 }}>
              {report.recommendations.map((rec, i) => {
                const c = rec.priority === "high" ? "#ff4444" : rec.priority === "medium" ? "#ffaa00" : "#44aaff";
                return (
                  <div key={i} style={{ border: "1px solid rgba(255,255,255,0.08)", borderLeft: `2px solid ${c}`, padding: "14px 18px", marginBottom: 10, borderRadius: 3 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 5 }}>
                      <span style={{ fontSize: 12, color: "#fff", fontWeight: "bold" }}>{rec.title}</span>
                      <span style={{ fontSize: 7, padding: "2px 6px", background: `${c}18`, border: `1px solid ${c}44`, color: c, letterSpacing: 1, borderRadius: 2 }}>{rec.priority.toUpperCase()}</span>
                    </div>
                    <p style={{ fontSize: 10, color: "rgba(255,255,255,0.45)", lineHeight: 1.6, margin: 0 }}>{rec.detail}</p>
                  </div>
                );
              })}
            </div>
          </>
        )}

        <div style={{ marginTop: 40, paddingTop: 24, borderTop: "1px solid rgba(255,255,255,0.07)", textAlign: "center" }}>
          <Link href="/analyze" style={{ color: "#44ff88", fontSize: 12, textDecoration: "none" }}>
            Analyze your own video with Nemo →
          </Link>
        </div>
      </section>
    </div>
  );
}
