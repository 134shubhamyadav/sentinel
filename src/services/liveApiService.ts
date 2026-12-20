import type {
  AppLanguage,
  Complaint,
  PayeeReport,
  RiskAnalysis,
  ScamScanRecord,
  Transaction,
  VoiceTone,
} from '../types';
import { getAuthBearerHeaders } from './voice/authToken';

export interface AssistantApiResponse {
  intent: 'scam' | 'payee' | 'complaint_draft' | 'complaint_status' | 'general';
  toolIntent?:
    | 'balance_query'
    | 'today_transactions'
    | 'recent_transactions'
    | 'suspicious_transactions'
    | 'monthly_spending'
    | 'navigate';
  navigationRoute?: string;
  navigationLabel?: string;
  dataSummary?: Record<string, unknown>;
  detectedLanguage?: AppLanguage;
  tone?: VoiceTone;
  reply: string;
  spokenText?: string;
  hasRisk: boolean;
  riskScore: number;
  riskCategory: 'Low' | 'Medium' | 'High';
  riskLevel: 'safe' | 'risky';
  riskHeadline: string;
  riskReasons: string[];
  evidencePhrases?: string[];
  riskRecommendation: string;
  needsReview?: boolean;
  engineSource?:
    | 'sentinel-slm'
    | 'slm-service-rules'
    | 'groq-free'
    | 'openrouter-free'
    | 'openai-fallback'
    | 'gemini-fallback'
    | 'rule-based-fallback';
  promptInjectionDetected?: boolean;
  subject: string;
  amount: number | null;
  complaintCategory: string;
  complaintTransactionId: string;
  complaintRecipient: string;
}

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const authHeaders = await getAuthBearerHeaders();
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 18_000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      throw new Error(String(payload.error || `Request failed (${response.status}).`));
    }
    return payload as T;
  } finally {
    window.clearTimeout(timeout);
  }
}

export interface VoiceServiceHealth {
  sarvamTtsConfigured: boolean;
  sarvamSttConfigured: boolean;
  sarvamTtsModel?: string;
  sarvamSttModel?: string;
  groqConfigured?: boolean;
  groqModel?: string;
  groqSttModel?: string;
  openrouterConfigured?: boolean;
  openrouterModel?: string;
  openaiConfigured?: boolean;
  geminiTtsConfigured: boolean;
  livekitConfigured: boolean;
  serverSttConfigured?: boolean;
  serverTtsConfigured?: boolean;
  activeTtsProvider: 'sarvam-bulbul' | 'groq-orpheus' | 'openai-tts' | 'gemini-tts' | 'browser-fallback';
  activeSttProvider: 'sarvam-saaras' | 'groq-whisper' | 'openai-whisper' | 'browser-webspeech';
}

export interface ServerHealthInfo {
  ok: boolean;
  liveAiConfigured: boolean;
  slmConfigured?: boolean;
  slmReachable?: boolean;
  slmEngineMode?: 'sentinel-slm' | 'rule-based-fallback' | 'unconfigured';
  activeEngine?:
    | 'sentinel-slm'
    | 'slm-service-rules'
    | 'groq-free'
    | 'openrouter-free'
    | 'openai-fallback'
    | 'gemini-fallback'
    | 'rule-based-fallback';
  voice?: VoiceServiceHealth;
}

export async function fetchServerHealth(): Promise<ServerHealthInfo> {
  const response = await fetch('/api/health');
  if (!response.ok) {
    return { ok: false, liveAiConfigured: false, activeEngine: 'rule-based-fallback' };
  }
  return (await response.json()) as ServerHealthInfo;
}

export async function analyzeScamLive(
  text: string,
  channel: ScamScanRecord['channel'],
  language: AppLanguage,
): Promise<RiskAnalysis> {
  return postJson<RiskAnalysis>('/api/analyze-scam', { text, channel, language });
}

export async function analyzePayeeLive(params: {
  recipientName: string;
  upiId: string;
  amount: number;
  language: AppLanguage;
  previousTxCount: number;
  averageUserSpend: number;
  communityReportCount: number;
  reportReasons: string[];
  isOddHour: boolean;
}): Promise<RiskAnalysis> {
  return postJson<RiskAnalysis>('/api/analyze-payee', params as unknown as Record<string, unknown>);
}

export async function sendAssistantLive(params: {
  message: string;
  language: AppLanguage;
  autoDetectLanguage?: boolean;
  complaints: Complaint[];
  communityReports: PayeeReport[];
  userTransactions: Transaction[];
}): Promise<AssistantApiResponse> {
  const complaintsSummary = params.complaints.slice(0, 10).map((c) => ({
    referenceCode: c.referenceCode,
    category: c.category,
    amount: c.amount,
    status: c.status,
    recipient: c.recipient,
    updatedAt: c.updatedAt,
  }));

  const reportsSummary = params.communityReports.slice(0, 20).map((r) => ({
    recipientName: r.recipientName,
    upiId: r.upiIdNormalized,
    category: r.category,
    reason: r.reason,
  }));

  const userTxSummary = params.userTransactions.slice(0, 30).map((t) => ({
    referenceId: t.referenceId,
    recipient: t.recipient,
    upiId: t.upiId,
    amount: t.amount,
    txDate: t.txDate,
    status: t.status,
    riskCategory: t.riskCategory,
  }));

  return postJson<AssistantApiResponse>('/api/assistant', {
    message: params.message,
    language: params.language,
    autoDetectLanguage: params.autoDetectLanguage ?? false,
    complaints: complaintsSummary,
    communityReports: reportsSummary,
    userTransactions: userTxSummary,
  });
}
