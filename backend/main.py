"""Nemo — Phase 1 backend."""

from __future__ import annotations

import asyncio
import json
import logging
import traceback
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict
from pathlib import Path

import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

logging.basicConfig(level=logging.INFO, format="%(levelname)s  %(name)s  %(message)s")
logger = logging.getLogger("nemo")

app = FastAPI(title="Nemo", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = Path("uploads")
JOBS_DIR = Path("jobs")
UPLOAD_DIR.mkdir(exist_ok=True)
JOBS_DIR.mkdir(exist_ok=True)

_executor = ThreadPoolExecutor(max_workers=1)
_jobs: dict[str, dict] = {}
_activation_queues: dict[str, asyncio.Queue] = {}

# Captured at startup so background threads can schedule coroutines on it
_main_loop: asyncio.AbstractEventLoop | None = None


@app.on_event("startup")
async def _capture_loop() -> None:
    global _main_loop
    _main_loop = asyncio.get_running_loop()


def _push(job_id: str, msg: dict) -> None:
    """Thread-safe push to the job's asyncio queue on the main event loop."""
    queue = _activation_queues.get(job_id)
    if queue and _main_loop:
        fut = asyncio.run_coroutine_threadsafe(queue.put(msg), _main_loop)
        try:
            fut.result(timeout=15)
        except Exception as exc:
            logger.warning("push failed for job %s: %s", job_id, exc)


def _run_inference(job_id: str, video_path: Path) -> None:
    """Blocking inference — runs in thread pool."""
    import inference as inf
    import scoring

    try:
        _jobs[job_id]["status"] = "running"
        all_preds: list[np.ndarray] = []

        for seg_idx, activation in inf.predict_video(video_path):
            all_preds.append(activation)
            _push(job_id, {
                "type": "activation",
                "segment": seg_idx,
                "data": activation.tolist(),
            })

        preds_matrix = np.stack(all_preds, axis=0)
        cognitive = inf.compute_cognitive_load(preds_matrix)
        temporal = inf.compute_temporal_dynamics(preds_matrix)
        report = scoring.compute_brand_report(cognitive, temporal, len(all_preds))

        report_dict = asdict(report)
        (JOBS_DIR / f"{job_id}.json").write_text(json.dumps(report_dict))

        _push(job_id, {"type": "complete", "report": report_dict})
        _jobs[job_id]["status"] = "done"
        _jobs[job_id]["report"] = report_dict

    except Exception:
        err = traceback.format_exc()
        logger.error("Job %s failed:\n%s", job_id, err)
        _jobs[job_id]["status"] = "error"
        _jobs[job_id]["error"] = err
        _push(job_id, {"type": "error", "detail": err[:500]})

    finally:
        # Always signal stream end so the WebSocket handler can exit cleanly
        _push(job_id, {"type": "eof"})


@app.post("/api/analyze")
async def analyze(video: UploadFile = File(...)):
    # Accept video/* OR application/octet-stream (Safari sends octet-stream for mp4)
    ct = video.content_type or ""
    if not (ct.startswith("video/") or ct == "application/octet-stream"):
        raise HTTPException(400, f"Unexpected content type: {ct}. Upload an mp4/mov/avi.")

    job_id = str(uuid.uuid4())
    suffix = Path(video.filename or "video.mp4").suffix or ".mp4"
    video_path = UPLOAD_DIR / f"{job_id}{suffix}"

    with video_path.open("wb") as f:
        while chunk := await video.read(1024 * 1024):
            f.write(chunk)

    _jobs[job_id] = {"status": "queued", "video_path": str(video_path)}
    _activation_queues[job_id] = asyncio.Queue()

    asyncio.get_event_loop().run_in_executor(_executor, _run_inference, job_id, video_path)

    return {"job_id": job_id, "status": "queued"}


@app.get("/api/jobs/{job_id}")
async def job_status(job_id: str):
    job = _jobs.get(job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    return {"job_id": job_id, "status": job["status"], "error": job.get("error")}


@app.get("/api/report/{job_id}")
async def get_report(job_id: str):
    job = _jobs.get(job_id)
    if not job:
        report_file = JOBS_DIR / f"{job_id}.json"
        if report_file.exists():
            return json.loads(report_file.read_text())
        raise HTTPException(404, "Job not found")
    if job["status"] != "done":
        raise HTTPException(202, f"Job status: {job['status']}")
    return job["report"]


@app.websocket("/ws/brain/{job_id}")
async def brain_stream(websocket: WebSocket, job_id: str):
    if job_id not in _jobs:
        await websocket.close(code=1008)
        return

    await websocket.accept()
    queue = _activation_queues.get(job_id)

    if not queue:
        await websocket.send_text(json.dumps({"type": "error", "detail": "No stream for this job"}))
        await websocket.close()
        return

    try:
        while True:
            try:
                msg = await asyncio.wait_for(queue.get(), timeout=120.0)
            except asyncio.TimeoutError:
                await websocket.send_text(json.dumps({"type": "heartbeat"}))
                continue

            await websocket.send_text(json.dumps(msg))

            if msg["type"] in ("eof", "complete", "error"):
                break
    except WebSocketDisconnect:
        logger.info("Client disconnected from job %s", job_id)
    finally:
        await websocket.close()


@app.get("/health")
async def health():
    return {"ok": True}


@app.get("/")
async def root():
    return {"service": "Nemo backend", "status": "running", "version": "0.1.0"}
