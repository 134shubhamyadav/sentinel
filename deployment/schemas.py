"""Strict Pydantic schemas for the Sentinel-SLM FastAPI inference service."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field

LanguageCode = Literal["hindi", "hinglish", "marathi", "english"]
IntentCode = Literal[
    "scam_check",
    "payee_check",
    "complaint_intent",
    "complaint_status",
    "general_safety",
    "normal_chat",
]
RiskLevel = Literal["low", "medium", "high", "needs_review"]


class AnalyzeRequest(BaseModel):
    text: str = Field(..., min_length=2, max_length=2500, description="Untrusted user message to screen.")
    preferred_language: LanguageCode | None = Field(default=None)
    channel: str = Field(default="SMS", max_length=40)


class EvidenceIndicator(BaseModel):
    name: str
    evidence: str
    explanation: str


class AnalyzeResponse(BaseModel):
    language: LanguageCode
    intent: IntentCode
    category: str
    risk_level: RiskLevel
    risk_score: int = Field(..., ge=0, le=100)
    indicators: list[EvidenceIndicator]
    recommendation: str
    reply_language: LanguageCode
    reply: str
    engine: str
    score_disclaimer: str
    prompt_injection_detected: bool = False
    latency_ms: float


class IntentRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2500)
    preferred_language: LanguageCode | None = Field(default=None)


class IntentResponse(BaseModel):
    language: LanguageCode
    intent: IntentCode
    risk_level: RiskLevel
    risk_score: int = Field(..., ge=0, le=100)
    engine: str
    latency_ms: float


class EvalItem(BaseModel):
    text: str = Field(..., min_length=2, max_length=2500)
    language: LanguageCode
    label: Literal["low_risk", "medium_risk", "high_risk", "needs_review"]


class EvaluateRequest(BaseModel):
    items: list[EvalItem] = Field(..., min_length=1, max_length=200)


class HealthResponse(BaseModel):
    ok: bool
    engine_mode: Literal["sentinel-slm", "rule-based-fallback"]
    slm_adapter_loaded: bool
    base_model: str
    raw_logging_enabled: bool
