"""FastAPI inference service for Sentinel-SLM.

Endpoints:
  GET  /health
  POST /analyze
  POST /detect-intent
  POST /evaluate

Security & privacy design:
- Loads the LoRA adapter ONCE at startup via lifespan; falls back honestly to the
  deterministic multilingual rule baseline when weights/GPU are unavailable.
- Never logs raw user message contents unless SENTINEL_LOG_RAW_MESSAGES=true (default: false).
- Enforces optional bearer token authentication (SENTINEL_SLM_API_KEY env var).
- Enforces sliding-window per-client rate limiting.
- Validates all inputs and outputs strictly; never exposes filesystem paths or secrets.
"""

from __future__ import annotations

import logging
import os
import secrets
import sys
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, Request, status

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from deployment.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    EvaluateRequest,
    HealthResponse,
    IntentRequest,
    IntentResponse,
)
from training.evaluate import compute_binary_metrics, to_binary_scam
from training.inference import SentinelSLMEngine, analyze_with_rules

logger = logging.getLogger("sentinel-slm-api")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

BASE_MODEL = os.environ.get("SENTINEL_BASE_MODEL", "Qwen/Qwen3-4B")
ADAPTER_PATH = os.environ.get("SENTINEL_SLM_ADAPTER", "checkpoints/sentinel-slm-lora/best")
API_KEY = os.environ.get("SENTINEL_SLM_API_KEY", "").strip()
RATE_LIMIT_PER_MIN = max(10, int(os.environ.get("SENTINEL_RATE_LIMIT_PER_MIN", "60")))
LOG_RAW_MESSAGES = os.environ.get("SENTINEL_LOG_RAW_MESSAGES", "false").lower() == "true"

_slm_engine: SentinelSLMEngine | None = None
_rate_buckets: dict[str, deque[float]] = defaultdict(deque)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _slm_engine
    adapter = Path(ADAPTER_PATH)
    if adapter.exists():
        try:
            engine = SentinelSLMEngine(BASE_MODEL, str(adapter))
            engine.load()
            _slm_engine = engine
            logger.info("Sentinel-SLM adapter loaded successfully.")
        except Exception as exc:  # noqa: BLE001
            _slm_engine = None
            logger.warning("Failed to load SLM adapter (%s); running rule-based fallback.", type(exc).__name__)
    else:
        _slm_engine = None
        logger.info("No trained adapter present; running deterministic rule-based fallback.")
    yield
    _slm_engine = None


app = FastAPI(
    title="Sentinel-SLM Inference API",
    version="0.1.0",
    docs_url="/docs" if os.environ.get("SENTINEL_ENABLE_DOCS", "false").lower() == "true" else None,
    redoc_url=None,
    lifespan=lifespan,
)


def _check_auth(authorization: str | None = Header(default=None)) -> None:
    if not API_KEY:
        return
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing bearer token.")
    token = authorization.removeprefix("Bearer ").strip()
    if not secrets.compare_digest(token, API_KEY):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid bearer token.")


def _check_rate_limit(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    bucket = _rate_buckets[client_ip]
    cutoff = now - 60.0
    while bucket and bucket[0] < cutoff:
        bucket.popleft()
    if len(bucket) >= RATE_LIMIT_PER_MIN:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Rate limit exceeded.")
    bucket.append(now)


def _run_inference(text: str, preferred_language: str | None) -> dict[str, Any]:
    if _slm_engine is not None and _slm_engine.loaded:
        try:
            return _slm_engine.analyze(text, preferred_language=preferred_language)
        except Exception as exc:  # noqa: BLE001
            logger.warning("SLM inference error (%s); falling back to rules.", type(exc).__name__)
    return analyze_with_rules(text, preferred_language=preferred_language)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    loaded = bool(_slm_engine is not None and _slm_engine.loaded)
    return HealthResponse(
        ok=True,
        engine_mode="sentinel-slm" if loaded else "rule-based-fallback",
        slm_adapter_loaded=loaded,
        base_model=BASE_MODEL,
        raw_logging_enabled=LOG_RAW_MESSAGES,
    )


@app.post("/analyze", response_model=AnalyzeResponse, dependencies=[Depends(_check_auth)])
def analyze(payload: AnalyzeRequest, request: Request) -> AnalyzeResponse:
    _check_rate_limit(request)
    result = _run_inference(payload.text, payload.preferred_language)

    # Privacy-safe logging: never record raw user text by default
    if LOG_RAW_MESSAGES:
        logger.info("analyze lang=%s risk=%s score=%s", result["language"], result["risk_level"], result["risk_score"])
    else:
        logger.info(
            "analyze len=%d lang=%s intent=%s risk=%s engine=%s latency_ms=%.2f",
            len(payload.text),
            result["language"],
            result["intent"],
            result["risk_level"],
            result["engine"],
            result["latency_ms"],
        )

    return AnalyzeResponse(**result)


@app.post("/detect-intent", response_model=IntentResponse, dependencies=[Depends(_check_auth)])
def detect_intent_route(payload: IntentRequest, request: Request) -> IntentResponse:
    _check_rate_limit(request)
    result = _run_inference(payload.text, payload.preferred_language)
    return IntentResponse(
        language=result["language"],
        intent=result["intent"],
        risk_level=result["risk_level"],
        risk_score=result["risk_score"],
        engine=result["engine"],
        latency_ms=result["latency_ms"],
    )


@app.post("/evaluate", dependencies=[Depends(_check_auth)])
def evaluate_batch(payload: EvaluateRequest, request: Request) -> dict[str, Any]:
    _check_rate_limit(request)
    y_true: list[int] = []
    y_pred: list[int] = []
    for item in payload.items:
        res = _run_inference(item.text, item.language)
        y_true.append(to_binary_scam(item.label))
        y_pred.append(to_binary_scam(res["risk_level"]))
    metrics = compute_binary_metrics(y_true, y_pred)
    return {
        "engine_mode": "sentinel-slm" if (_slm_engine and _slm_engine.loaded) else "rule-based-fallback",
        "metrics": metrics,
    }
