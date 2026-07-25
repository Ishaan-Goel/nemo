// Shared report types + localStorage persistence for Nemo analyses.
// Reports are keyed by project so History and A/B Compare can reload them.

export interface SegmentScore {
  t: number;
  attention: number;
  flag: boolean;
  visual: number;
  auditory: number;
  language: number;
  executive: number;
}

export interface BrandReport {
  brand_impact_score: number;
  recall_score: number;
  attention_retention: number;
  multimodal_synergy: number;
  emotional_signal: number;
  memory_encoding: number;
  cortical_depth: number;
  language_lateralization: number;
  visual_hierarchy_intact: boolean;
  dominant_response: string;
  attention_drops: number[];
  risk_flags: string[];
  recommendations: { title: string; detail: string; priority: "high" | "medium" | "low" }[];
  cognitive_profile: Record<string, number>;
  temporal: { peak_latencies: Record<string, number>; sustained_components: Record<string, number> };
  segment_scores: SegmentScore[];
  peak_times: Record<string, number>;
  processing_order: string[];
  visual_detail: {
    V1_sustained: number; MT_sustained: number; FFC_sustained: number; V_dorsal_sustained: number;
    V1_peak_tr: number; MT_peak_tr: number; fusiform_peak_tr: number;
    hierarchy_intact: boolean; motion_dominance: number;
  };
  auditory_detail: {
    A1_sustained: number; belt_sustained: number; STS_sustained: number;
    A1_peak_tr: number; STS_peak_tr: number; auditory_spread: number;
  };
  language_detail: {
    broca44_sustained: number; broca45_sustained: number; wernicke_sustained: number;
    angular_sustained: number; STS_lang_sustained: number;
    broca_peak_tr: number; wernicke_peak_tr: number; angular_peak_tr: number;
    left_dominance_pct: number; phonological_loop: number; semantic_index: number;
  };
  executive_detail: {
    DLPFC_sustained: number; ACC_sustained: number; FEF_sustained: number; sFront_sustained: number;
    DLPFC_peak_tr: number; ACC_peak_tr: number; overload_index: number; decision_readiness: number;
  };
}

export interface StoredReport {
  id: string;
  projectName: string;
  filename: string;
  createdAt: string;   // ISO
  category?: string;    // vertical for benchmark comparison
  report: BrandReport;
}

const REPORTS_KEY = "nemo_reports";

function readAll(): StoredReport[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(REPORTS_KEY) ?? "[]");
  } catch {
    return [];
  }
}

function writeAll(reports: StoredReport[]) {
  try {
    localStorage.setItem(REPORTS_KEY, JSON.stringify(reports));
  } catch (err) {
    // localStorage quota — drop oldest until it fits
    const trimmed = [...reports].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    while (trimmed.length > 1) {
      trimmed.shift();
      try {
        localStorage.setItem(REPORTS_KEY, JSON.stringify(trimmed));
        return;
      } catch {
        /* keep trimming */
      }
    }
    console.warn("Could not persist report:", err);
  }
}

export function saveReport(input: {
  projectName: string;
  filename: string;
  report: BrandReport;
  category?: string;
}): StoredReport {
  const stored: StoredReport = {
    id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    projectName: input.projectName,
    filename: input.filename,
    createdAt: new Date().toISOString(),
    category: input.category,
    report: input.report,
  };
  const all = readAll();
  all.push(stored);
  writeAll(all);
  return stored;
}

export function listReports(projectName?: string): StoredReport[] {
  const all = readAll().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return projectName ? all.filter((r) => r.projectName === projectName) : all;
}

export function getReport(id: string): StoredReport | undefined {
  return readAll().find((r) => r.id === id);
}

export function deleteReport(id: string) {
  writeAll(readAll().filter((r) => r.id !== id));
}

export function updateReportCategory(id: string, category: string) {
  const all = readAll();
  const r = all.find((x) => x.id === id);
  if (r) {
    r.category = category;
    writeAll(all);
  }
}

// ── Share encoding ──────────────────────────────────────────────────────────
// Encode a report into a URL-safe base64 string so it can travel in a link.
export function encodeReportForShare(report: BrandReport, meta: { projectName: string; filename: string }): string {
  const payload = JSON.stringify({ projectName: meta.projectName, filename: meta.filename, report });
  const b64 = typeof window !== "undefined"
    ? btoa(unescape(encodeURIComponent(payload)))
    : Buffer.from(payload, "utf-8").toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeSharedReport(encoded: string): { projectName: string; filename: string; report: BrandReport } | null {
  try {
    let b64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const json = typeof window !== "undefined"
      ? decodeURIComponent(escape(atob(b64)))
      : Buffer.from(b64, "base64").toString("utf-8");
    return JSON.parse(json);
  } catch {
    return null;
  }
}
