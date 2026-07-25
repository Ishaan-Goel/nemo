# Nemo

[![Live Demo](https://img.shields.io/badge/Live%20Demo-nemo--nu.vercel.app-black?style=for-the-badge&logo=vercel)](https://nemo-nu.vercel.app/)
![Next.js](https://img.shields.io/badge/Next.js-15-black?style=flat-square&logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?style=flat-square&logo=typescript)
![Three.js](https://img.shields.io/badge/Three.js-3D%20Brain-white?style=flat-square&logo=threedotjs)
![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?style=flat-square&logo=fastapi)
![License](https://img.shields.io/badge/License-ISC-green?style=flat-square)

*Built by Ishaan Goel*

**Predict how a real human brain responds to your brand video — before you spend a dollar on media.**

Nemo uses the TRIBE v2 model to generate fMRI-grade BOLD signal predictions across 20,484 cortical vertices for any uploaded brand video. It runs those predictions through 200 simulated consumer personas and surfaces a deep neuroscience report telling you exactly which brain regions engaged, when they peaked, how well the message encoded into memory, and where attention dropped.

---

## What it does

Upload a video. Within seconds, Nemo:

1. **Encodes the video into brain space** using TRIBE v2 — a tri-modal (video + audio + language) foundation model trained on 720 subjects and 1,000+ hours of fMRI data.
2. **Streams live cortical activations** over WebSocket — a 3D brain mesh on the frontend lights up in real-time as each segment is processed, coloring 20,484 vertices with the predicted BOLD signal.
3. **Generates a Cortical Brand Intelligence Report** with 10+ sections:
   - 7 composite scores (Brand Impact, Recall, Attention, Multimodal Synergy, Emotional Signal, Memory Encoding, Cortical Depth)
   - Per-region breakdowns for Visual (V1/V4/MT+), Auditory (A1/Belt/STS), Language (Broca 44/45, Wernicke, Angular), and Executive (DLPFC/ACC/FEF) cortex
   - Cortical processing order (V1 → A1 → MT+ → Broca → Wernicke → DLPFC)
   - Multimodal integration score — measures the gain at the temporal-parietal-occipital junction (TPOJ) when all three modalities converge
   - Memory encoding quality (sustained Broca + Wernicke predicts 24h recall)
   - Language left-lateralization index
   - Emotional signal from Angular gyrus / TPJ
   - Risk flags with neuroscience rationale
   - Prioritized optimization recommendations
4. **Timeline scrubber** — a segment-by-segment cortical timeline below the brain. Click any segment to rewind the brain mesh to that exact moment, showing which regions were lighting up at that second of your video.
5. **Consumer persona agents** — 200 AI personas react in real-time with comments as the analysis streams in.

Every technical metric has a plain-English label so non-neuroscientists can act on the data immediately.

---

## Tech stack

### Backend

| Layer | Technology |
|---|---|
| API server | **FastAPI** + **uvicorn** |
| Real-time streaming | **WebSockets** (asyncio queue per job) |
| Brain model | **TRIBE v2** via `cortexlab-toolkit 0.2.0` (`TribeModel.from_pretrained("facebook/tribev2")`) |
| Audio transcription | **whisperX 3.8.6** (subprocess, called by `get_events_dataframe`) |
| Cortical atlas | **Destrieux surface atlas** on **fsaverage5** via `nilearn` — 17 anatomically correct ROIs, real vertex assignments |
| Tensor framework | **PyTorch 2.8.0** |
| Numerical computing | **NumPy** |
| Cognitive scoring | `CortexLab CognitiveLoadScorer` + custom ROI-mean fallback |
| Temporal analysis | `CortexLab TemporalDynamicsAnalyzer` + custom peak-latency fallback |

**Key backend files:**

- `backend/inference.py` — TRIBE v2 wrapper, Destrieux atlas loader, demo-mode fallback with anatomically correct synthetic BOLD signals
- `backend/scoring.py` — Deterministic brand scoring engine: 15+ metrics computed from cortical activations (multimodal synergy, emotional signal, memory encoding, language lateralization, peak latencies, visual hierarchy check, risk flags, recommendations)
- `backend/main.py` — FastAPI app: `/api/analyze` upload endpoint + `/ws/brain/{job_id}` WebSocket stream

### Frontend

| Layer | Technology |
|---|---|
| Framework | **Next.js 15** (App Router, `"use client"`) |
| Language | **TypeScript** |
| 3D brain rendering | **Three.js** — OBJ mesh loader, vertex colors, OrbitControls, raycasting for click-to-inspect |
| Animations | **Framer Motion** |
| Styling | Inline styles (monospace, dark-mode-first design system) |
| Auth | **Auth0** + **Supabase** |
| State | **Zustand** |

**Key frontend files:**

- `frontend/src/components/brain-3d.tsx` — Three.js brain visualization. Vertex colors driven by either live BOLD activations (hot-color ramp) or cognitive profile (Destrieux ROI atlas, base64-encoded vertex→dimension + vertex→ROI lookup maps). Raycasting for click-to-inspect popups.
- `frontend/src/app/analyze/page.tsx` — Main workspace: upload zone, WebSocket client, all-frames store, cortical timeline scrubber, 10-section brand report.

---

## Brain atlas

The 3D brain mesh is an **fsaverage5** cortical surface (10,242 vertices per hemisphere, 20,484 bilateral). ROI assignments come from the **Destrieux surface parcellation** loaded via `nilearn` at server startup. 17 ROIs are mapped to 4 cognitive dimensions:

| Dimension | Regions |
|---|---|
| Visual | V1, V2/V3, V4/FFC, MT+/MST, V-dorsal |
| Auditory | A1 (Heschl's), A-belt, STS |
| Language | Broca 44, Broca 45, Wernicke, Angular, STS-lang |
| Executive | DLPFC, FEF/SMA, ACC, Superior Frontal |

---

## Running locally

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pip install whisperx nilearn
uvicorn main:app --port 8001 --reload
```

The server starts on `http://localhost:8001`. On first run it downloads the TRIBE v2 weights (~4 GB) from HuggingFace (`facebook/tribev2`). Subsequent runs load from cache.

If TRIBE v2 is unavailable the server falls back to a deterministic synthetic mode that generates anatomically correct BOLD signals with realistic temporal dynamics (visual peaks early, language peaks at midpoint, executive rises late).

### Frontend

```bash
cd frontend
npm install
npm run dev
```

App runs on `http://localhost:3000`.

---

## How the scoring works

All metrics are computed deterministically from the predicted BOLD signals — no LLM, no lookup table.

| Metric | Formula |
|---|---|
| **Brand Impact** | `0.40 × attention + 0.35 × recall + 0.15 × (1 − exec_penalty) + 0.10 × sensory_mean` |
| **Recall** | `0.55 × language_processing + 0.45 × memory_encoding` |
| **Attention Retention** | `0.40 × visual + 0.30 × auditory + 0.30 × language − executive_penalty` |
| **Multimodal Synergy** | Geometric mean of V/A/L modalities × balance factor (measures TPOJ gain) |
| **Memory Encoding** | Sustained Broca + Wernicke BOLD (proxy for phonological loop + semantic encoding) |
| **Emotional Signal** | Angular gyrus + TPJ sustained activation (TPJ responds to social/emotional content) |
| **Language Lateralization** | Broca 44/45 left-hemisphere dominance index |

---

## Research basis

Built by **Ishaan Goel**. Key neuroscience findings incorporated into the scoring model:
- FFA activates for faces, PPA for scenes, EBA for bodies, VWFA for written text
- Language response propagates from primary auditory cortex (~3s) to inferior frontal gyrus
- Left-hemisphere lateralization is a reliable predictor of language encoding
- Maximum multimodal gain occurs at the temporal-parietal-occipital junction when audio, visual, and language signals are temporally aligned
- Five ICA components identified: auditory, language, motion, default mode, visual

---

## Project structure

```
nemo/
├── backend/
│   ├── main.py          # FastAPI server, WebSocket streaming
│   ├── inference.py     # TRIBE v2 wrapper, Destrieux atlas, demo fallback
│   ├── scoring.py       # Brand scoring engine (15+ cortical metrics)
│   └── requirements.txt
└── frontend/
    └── src/
        ├── app/
        │   ├── analyze/     # Main analysis workspace
        │   ├── dashboard/   # Project dashboard
        │   ├── projects/    # Project management
        │   └── tunnel/      # Additional tools
        └── components/
            ├── brain-3d.tsx         # Three.js cortical surface renderer
            ├── globe-3d.tsx         # 3D globe visualization
            └── voice-agent.tsx      # Voice interaction layer
```
