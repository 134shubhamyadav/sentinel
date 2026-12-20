import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  analyzePayeeWithRules,
  analyzeScamWithRules,
  callSlmAnalyze,
  checkSlmHealth,
} from './sentinelSlmClient.ts';
import {
  getVoiceHealthStatus,
  requireFirebaseAuth,
  SARVAM_FEMALE_SPEAKERS,
  synthesizeWithSarvamBulbul,
  transcribeWithSarvamSaaras,
} from './serverVoice.ts';
import { tryExecuteSentinelVoiceIntent } from './serverIntents.ts';
import {
  callFreeLlmJson,
  getFreeAiEnvStatus,
  logProviderEvent,
  probeFreeAiProviders,
  synthesizeWithGroqOrpheus,
  synthesizeWithOpenAITts,
  transcribeWithGroqWhisper,
  transcribeWithOpenAIWhisper,
} from './serverFreeAi.ts';

function extractAmountFromText(text: string): number | null {
  const m = /(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d{2,8})(?:\s*(?:rupaye|rupees|रुपये|रुपयांची))?/i.exec(text);
  if (!m) return null;
  const num = Number(m[1].replace(/,/g, ''));
  return Number.isFinite(num) && num > 0 && num <= 10_000_000 ? Math.round(num) : null;
}

function extractPayeeNameFromText(text: string): string {
  const enMatch = /\bto\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+){0,2})/.exec(text);
  if (enMatch) return enMatch[1].trim();
  const hiMatch = /([A-Za-z\u0900-\u097F]{2,20})\s+(?:ko|को)\b/i.exec(text);
  if (hiMatch) return hiMatch[1].trim();
  return '';
}

function isValidScamJson(obj: Record<string, unknown>): boolean {
  return (
    Number.isFinite(Number(obj.score)) &&
    Array.isArray(obj.reasons) &&
    typeof obj.recommendation === 'string' &&
    obj.recommendation.trim().length > 0
  );
}

function isValidPayeeJson(obj: Record<string, unknown>): boolean {
  return (
    Number.isFinite(Number(obj.score)) &&
    Array.isArray(obj.reasons) &&
    typeof obj.recommendation === 'string' &&
    obj.recommendation.trim().length > 0
  );
}

function isValidAssistantJson(obj: Record<string, unknown>): boolean {
  const validIntents = new Set(['scam', 'payee', 'complaint_draft', 'complaint_status', 'general']);
  return (
    typeof obj.intent === 'string' &&
    validIntents.has(obj.intent) &&
    typeof obj.reply === 'string' &&
    obj.reply.trim().length > 0
  );
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load local .env file for localhost runs without overriding platform env vars
const localEnvPath = path.join(__dirname, '.env');
if (fs.existsSync(localEnvPath)) {
  const lines = fs.readFileSync(localEnvPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Dedicated module-scope audio client (v1beta required for gemini-3.8-flash-lite-tts)
let cachedAudioClient: GoogleGenAI | null = null;
function getAudioGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) return null;
  if (!cachedAudioClient) {
    cachedAudioClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAudioClient;
}

function languageInstruction(language: string): string {
  switch (language) {
    case 'hindi':
      return 'Respond STRICTLY in natural, everyday spoken Hindi written in Devanagari script (not stiff formal government Hindi). Keep terms like UPI, OTP, KYC, PIN natural.';
    case 'marathi':
      return 'Respond STRICTLY in authentic, natural conversational Marathi written in Devanagari script (proper Marathi grammar and vocabulary like "हो, नक्की", "मी तपासून सांगते", "लक्षणे", "कृपया", never Hindi or Hinglish sentences). Even if the user message contains English words like KYC/OTP/UPI, your reply MUST be in Marathi.';
    default:
      return 'Respond STRICTLY in warm, concise, natural Indian English — clear and conversational, never Hinglish or corporate jargon.';
  }
}

function ttsStyleForTone(tone: string): string {
  const persona =
    'Warm, confident Indian female financial safety assistant in her late twenties. Natural Indian pronunciation, soft clear articulation, friendly conversational pacing, realistic pauses, human-like support representative, never robotic or IVR-like.';
  switch (tone) {
    case 'protective':
      return `${persona} Serious, calm, steady, and protective tone warning about possible fraud without sounding panicked.`;
    case 'empathetic':
      return `${persona} Patient, empathetic, and reassuring tone supporting someone who lost money or needs to file a complaint.`;
    case 'reassuring':
      return `${persona} Calm, reassuring, and gently positive tone confirming safe status or a completed action.`;
    default:
      return `${persona} Warm, approachable, and conversational tone.`;
  }
}

function ttsLocaleForLanguage(language: string): string {
  switch (language) {
    case 'hindi':
      return 'hi-IN';
    case 'marathi':
      return 'mr-IN';
    case 'english':
      return 'en-IN';
    default:
      return 'hi-IN';
  }
}

function clampScore(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.min(100, Math.max(0, Math.round(num)));
}

function categoryFromScore(score: number): 'Low' | 'Medium' | 'High' {
  if (score >= 60) return 'High';
  if (score >= 30) return 'Medium';
  return 'Low';
}

function safeString(value: unknown, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function safeStringList(value: unknown, maxItems = 8, maxLen = 300): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => safeString(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

async function parseJsonFromInteraction(
  ai: GoogleGenAI,
  model: string,
  systemInstruction: string,
  input: string,
  schema: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const interaction = await ai.interactions.create({
    model,
    input,
    system_instruction: systemInstruction,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema,
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('The language model returned an empty response.');
  }
  return JSON.parse(rawText) as Record<string, unknown>;
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message: 'Live analysis service authentication failed. Verify the GEMINI_API_KEY configuration in Settings > Secrets.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'Live analysis rate limit reached. Please retry in a few moments.',
    };
  }
  return { status: 502, message: `Live analysis error: ${msg}` };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req, res) => {
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
    const freeAi = getFreeAiEnvStatus();
    const liveAiConfigured =
      geminiConfigured ||
      freeAi.groqConfigured ||
      freeAi.openrouterConfigured ||
      freeAi.openaiConfigured;
    const slm = await checkSlmHealth();
    const voice = getVoiceHealthStatus();
    const activeEngine = slm.reachable
      ? slm.engineMode === 'sentinel-slm'
        ? 'sentinel-slm'
        : 'slm-service-rules'
      : freeAi.groqConfigured
        ? 'groq-free'
        : freeAi.openrouterConfigured
          ? 'openrouter-free'
          : freeAi.openaiConfigured
            ? 'openai-fallback'
            : geminiConfigured
              ? 'gemini-fallback'
              : 'rule-based-fallback';
    res.json({
      ok: true,
      liveAiConfigured,
      slmConfigured: slm.configured,
      slmReachable: slm.reachable,
      slmEngineMode: slm.engineMode,
      activeEngine,
      voice,
    });
  });

  app.get('/api/voice/health', (_req, res) => {
    res.json({ ok: true, ...getVoiceHealthStatus() });
  });

  app.get('/api/ai/health', async (req, res) => {
    const force = req.query.probe === '1' || req.query.force === '1';
    const [slm, providers] = await Promise.all([checkSlmHealth(), probeFreeAiProviders(force)]);
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
    res.json({
      ok: true,
      priority: ['sentinel-slm', 'groq-free', 'openrouter-free', 'openai-fallback', 'gemini-fallback', 'rule-based-fallback'],
      slm,
      providers,
      geminiConfigured,
      sarvamConfigured: Boolean(process.env.SARVAM_API_KEY?.trim()),
      rulesReady: true,
    });
  });

  app.get('/api/voice/speakers', (_req, res) => {
    res.json({
      model: process.env.SARVAM_TTS_MODEL?.trim() || 'bulbul:v3',
      defaultSpeaker: 'priya',
      speakers: SARVAM_FEMALE_SPEAKERS,
    });
  });

  app.post('/api/stt', express.json({ limit: '7mb' }), requireFirebaseAuth, async (req, res) => {
    const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
    const mimeType = safeString(req.body?.mimeType || 'audio/webm', 64);
    const languageCode = safeString(req.body?.languageCode || 'unknown', 16);
    const rawMode = safeString(req.body?.mode || 'codemix', 16);
    const mode = rawMode === 'translate' || rawMode === 'transcribe' ? rawMode : 'codemix';

    if (!audioBase64) {
      res.status(400).json({ error: 'Audio payload is required.' });
      return;
    }

    try {
      // 1. Primary: Sarvam Saaras v4 (when configured)
      if (process.env.SARVAM_API_KEY?.trim()) {
        try {
          const result = await transcribeWithSarvamSaaras({
            audioBase64,
            mimeType,
            languageCode,
            mode,
          });
          res.json({ ...result, provider: 'sarvam-saaras' });
          return;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg === 'UNSUPPORTED_AUDIO_TYPE' || msg === 'AUDIO_TOO_SHORT' || msg === 'AUDIO_TOO_LARGE') {
            res.status(400).json({ error: `Invalid audio upload: ${msg}`, code: msg });
            return;
          }
          // Fall through to free Groq Whisper
        }
      }

      // 2. Free Hackathon Primary: Groq Whisper (whisper-large-v3-turbo)
      const groqResult = await transcribeWithGroqWhisper({ audioBase64, mimeType, languageCode });
      if (groqResult) {
        res.json({ ...groqResult, provider: 'groq-whisper' });
        return;
      }

      // 3. Optional OpenAI Whisper fallback
      const openaiResult = await transcribeWithOpenAIWhisper({ audioBase64, mimeType, languageCode });
      if (openaiResult) {
        res.json({ ...openaiResult, provider: 'openai-whisper' });
        return;
      }

      res.status(503).json({
        error: 'No server STT key is active right now. Falling back to browser speech recognition.',
        code: 'STT_NOT_CONFIGURED',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg === 'UNSUPPORTED_AUDIO_TYPE' || msg === 'AUDIO_TOO_SHORT' || msg === 'AUDIO_TOO_LARGE') {
        res.status(400).json({ error: `Invalid audio upload: ${msg}`, code: msg });
        return;
      }
      res.status(502).json({ error: 'Speech transcription service failed. Please retry or use browser mic.' });
    }
  });

  app.post('/api/analyze-scam', async (req, res) => {
    const text = safeString(req.body?.text, 2000);
    const channel = safeString(req.body?.channel || 'SMS', 40);
    const language = safeString(req.body?.language || 'english', 20);

    if (text.length < 2) {
      res.status(400).json({ error: 'Please provide a message or call description to analyze.' });
      return;
    }

    // 1. Prefer external Sentinel-SLM FastAPI service when configured & reachable
    const slmResult = await callSlmAnalyze(text, channel, language);
    if (slmResult) {
      res.json(slmResult);
      return;
    }

    // 2. Shared scam analyst prompt for free LLM providers (Groq -> OpenRouter -> OpenAI) & Gemini
    const systemInstruction = [
      'You are Paytm Sentinel, a real-time Indian financial fraud analyst.',
      'Evaluate the submitted message, SMS, WhatsApp text, or phone call description for Indian payment scams:',
      'KYC expiry threats, OTP/UPI PIN/CVV requests, remote access apps (AnyDesk, TeamViewer), account block threats,',
      'electricity bill disconnect threats, fake refunds, QR code receive tricks, lottery/reward fees, fake support,',
      'impersonation of banks/police/customs/RBI/Paytm, and phishing links.',
      'Quote exact verbatim suspicious substrings from the input in evidencePhrases (empty array if Low risk).',
      'Do NOT assume normal personal chats or benign reminders are scams — score them Low (0-29).',
      'Be honest: state that this is a heuristic AI risk assessment, never a guaranteed probability of fraud.',
      'Return JSON with keys: score (0-100 number), headline (string), reasons (string array), matchedPatterns (array of {id,label,weight,detail}), evidencePhrases (string array), recommendation (string).',
      languageInstruction(language),
    ].join(' ');
    const userPrompt = `Channel: ${channel}\nUser submitted content:\n"""${text}"""`;

    const formatScamResponse = (
      parsed: Record<string, unknown>,
      engineSource: 'groq-free' | 'openrouter-free' | 'openai-fallback' | 'gemini-fallback',
    ) => {
      const score = clampScore(parsed.score);
      const category = categoryFromScore(score);
      const level = score >= 30 ? 'risky' : 'safe';
      const rawPatterns = Array.isArray(parsed.matchedPatterns) ? parsed.matchedPatterns : [];
      const matchedPatterns = rawPatterns
        .slice(0, 8)
        .map((p: unknown, idx: number) => {
          const obj = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
          return {
            id: safeString(obj.id || `sig-${idx}`, 48),
            label: safeString(obj.label || 'Risk indicator', 100),
            weight: clampScore(obj.weight),
            detail: safeString(obj.detail || '', 260),
          };
        })
        .filter((p) => p.label.length > 0);
      return {
        score,
        level,
        category,
        needsReview: score >= 25 && score < 40 && matchedPatterns.length === 0,
        headline: safeString(parsed.headline || `${category}-risk assessment`, 180),
        reasons: safeStringList(parsed.reasons, 8, 280),
        matchedPatterns,
        evidencePhrases: safeStringList(parsed.evidencePhrases, 10, 80).filter((p) =>
          text.toLowerCase().includes(p.toLowerCase()),
        ),
        recommendation: safeString(parsed.recommendation, 1000),
        source: 'message',
        engineSource,
        isSimulated: false,
      };
    };

    // 2a. Free Hackathon LLM Chain: Groq -> OpenRouter -> optional OpenAI
    const freeResult = await callFreeLlmJson({
      route: '/api/analyze-scam',
      systemInstruction,
      userPrompt,
      validate: isValidScamJson,
    });
    if (freeResult) {
      res.json({
        ...formatScamResponse(freeResult.data, freeResult.provider),
        providerModel: freeResult.model,
        fallbackUsed: freeResult.fallbackUsed,
        providersAttempted: freeResult.providersAttempted,
        latencyMs: freeResult.latencyMs,
      });
      return;
    }

    // 2b. Optional Gemini fallback, or deterministic rule engine otherwise
    const ai = getGeminiClient();
    if (!ai) {
      logProviderEvent({
        route: '/api/analyze-scam',
        provider: 'rule-based-fallback',
        fallbackUsed: true,
        status: 'ok',
      });
      res.json({
        ...analyzeScamWithRules(text, language),
        fallbackUsed: true,
      });
      return;
    }

    try {
      const schema = {
        type: 'object',
        properties: {
          score: { type: 'number', description: 'Risk score from 0 to 100 based on Indian financial fraud patterns.' },
          headline: { type: 'string', description: 'Short 4-8 word verdict title.' },
          reasons: {
            type: 'array',
            items: { type: 'string' },
            description: '2 to 6 specific, human-readable warning indicators or safe signals found in the text.',
          },
          matchedPatterns: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                label: { type: 'string' },
                weight: { type: 'number' },
                detail: { type: 'string' },
              },
              required: ['id', 'label', 'weight', 'detail'],
            },
          },
          evidencePhrases: {
            type: 'array',
            items: { type: 'string' },
            description: 'Exact short phrases quoted verbatim from the user submitted text that triggered risk signals.',
          },
          recommendation: { type: 'string', description: 'Clear safety advice. Never claim to verify a bank account.' },
        },
        required: ['score', 'headline', 'reasons', 'matchedPatterns', 'evidencePhrases', 'recommendation'],
      };

      const parsed = await parseJsonFromInteraction(
        ai,
        'gemini-helium',
        systemInstruction,
        userPrompt,
        schema,
      );
      res.json(formatScamResponse(parsed, 'gemini-fallback'));
      return;

    } catch (error) {
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/analyze-payee', async (req, res) => {
    const recipientName = safeString(req.body?.recipientName, 120);
    const upiId = safeString(req.body?.upiId, 120);
    const amount = Number(req.body?.amount) || 0;
    const rawLang = safeString(req.body?.language || 'english', 20);
    const language = ['english', 'hindi', 'marathi'].includes(rawLang) ? rawLang : 'english';
    const previousTxCount = Math.max(0, Number(req.body?.previousTxCount) || 0);
    const averageUserSpend = Math.max(0, Number(req.body?.averageUserSpend) || 0);
    const communityReportCount = Math.max(0, Number(req.body?.communityReportCount) || 0);
    const reportReasons = safeStringList(req.body?.reportReasons, 5, 220);
    const isOddHour = Boolean(req.body?.isOddHour);

    if (!recipientName || amount <= 0) {
      res.status(400).json({ error: 'Valid recipient name and positive amount are required.' });
      return;
    }

    const payeeSystemInstruction = [
      'You are Paytm Sentinel evaluating a UPI/bank payment recipient using ONLY the real live evidence supplied.',
      'Critical honesty rules:',
      '1. Being a new recipient (0 prior transactions) NEVER proves someone is a scammer — score Medium (30-55) if amount is large or unverified, Low if small and zero reports.',
      '2. If communityReportCount > 0, weight suspicious reports heavily (score High >= 65 if multiple reports).',
      '3. If the handle name itself looks suspicious (e.g., "kychelp", "refund", "lottery", "fastkyc"), note it carefully as an indicator.',
      '4. Never claim official NPCI/Paytm KYC identity verification unless prior history confirms it.',
      'Return JSON with keys: score (0-100 number), headline (string), reasons (string array), recommendation (string).',
      languageInstruction(language),
    ].join(' ');

    const context = JSON.stringify({
      recipientName,
      upiId: upiId || 'Not provided',
      amountINR: amount,
      previousUserTransactionsWithPayee: previousTxCount,
      userAverageTransactionINR: averageUserSpend || 'No prior user transactions yet',
      liveCommunityFraudReports: communityReportCount,
      communityReportReasons: reportReasons,
      oddHourTransfer: isOddHour,
    });

    const formatPayeeResponse = (
      parsed: Record<string, unknown>,
      engineSource: 'groq-free' | 'openrouter-free' | 'openai-fallback' | 'gemini-fallback',
    ) => {
      const score = clampScore(parsed.score);
      const category = categoryFromScore(score);
      const level = score >= 30 ? 'risky' : 'safe';
      const verificationTier =
        previousTxCount >= 3
          ? 'Previously used recipient'
          : previousTxCount >= 1
            ? 'Known recipient'
            : 'Unverified recipient';
      return {
        score,
        level,
        category,
        headline: safeString(parsed.headline || `Payee check: ${recipientName}`, 180),
        reasons: safeStringList(parsed.reasons, 8, 280),
        recommendation: safeString(parsed.recommendation, 1000),
        source: 'payee',
        engineSource,
        subject: recipientName,
        amount,
        verificationTier,
        requiresExtraConfirmation: category === 'High',
        communityReportCount,
        isSimulated: false,
      };
    };

    const freePayee = await callFreeLlmJson({
      route: '/api/analyze-payee',
      systemInstruction: payeeSystemInstruction,
      userPrompt: `Evaluate this payment recipient using the live database signals below:\n${context}`,
      validate: isValidPayeeJson,
    });
    if (freePayee) {
      res.json({
        ...formatPayeeResponse(freePayee.data, freePayee.provider),
        providerModel: freePayee.model,
        fallbackUsed: freePayee.fallbackUsed,
        providersAttempted: freePayee.providersAttempted,
        latencyMs: freePayee.latencyMs,
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      logProviderEvent({
        route: '/api/analyze-payee',
        provider: 'rule-based-fallback',
        fallbackUsed: true,
        status: 'ok',
      });
      res.json({
        ...analyzePayeeWithRules({
          recipientName,
          upiId,
          amount,
          language,
          previousTxCount,
          averageUserSpend,
          communityReportCount,
          reportReasons,
          isOddHour,
        }),
        fallbackUsed: true,
      });
      return;
    }

    try {
      const schema = {
        type: 'object',
        properties: {
          score: { type: 'number' },
          headline: { type: 'string' },
          reasons: { type: 'array', items: { type: 'string' } },
          recommendation: { type: 'string' },
        },
        required: ['score', 'headline', 'reasons', 'recommendation'],
      };

      const parsed = await parseJsonFromInteraction(
        ai,
        'gemini-helium',
        payeeSystemInstruction,
        `Evaluate this payment recipient using the live database signals below:\n${context}`,
        schema,
      );
      res.json(formatPayeeResponse(parsed, 'gemini-fallback'));
    } catch (error) {
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/assistant', requireFirebaseAuth, async (req, res) => {
    const message = safeString(req.body?.message, 2000);
    const rawLang = safeString(req.body?.language || 'english', 20);
    const language = ['english', 'hindi', 'marathi'].includes(rawLang) ? rawLang : 'english';
    const autoDetect = Boolean(req.body?.autoDetectLanguage ?? false);
    const complaintsSummary = Array.isArray(req.body?.complaints) ? req.body.complaints.slice(0, 10) : [];
    const reportsSummary = Array.isArray(req.body?.communityReports) ? req.body.communityReports.slice(0, 15) : [];
    const userTxSummary = Array.isArray(req.body?.userTransactions) ? req.body.userTransactions.slice(0, 30) : [];

    if (!message) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    // 0. Execute grounded Sentinel financial / navigation intents strictly from caller records
    const toolResult = tryExecuteSentinelVoiceIntent({
      message,
      language,
      userTransactions: userTxSummary,
    });
    if (toolResult) {
      res.json({
        intent: toolResult.intent,
        toolIntent: toolResult.toolIntent,
        navigationRoute: toolResult.navigationRoute,
        navigationLabel: toolResult.navigationLabel,
        dataSummary: toolResult.dataSummary,
        detectedLanguage: language,
        tone: toolResult.tone,
        reply: toolResult.reply,
        spokenText: toolResult.spokenText,
        hasRisk: Boolean(toolResult.hasRisk),
        riskScore: toolResult.riskScore ?? 0,
        riskCategory: toolResult.riskCategory ?? 'Low',
        riskLevel: (toolResult.riskScore ?? 0) >= 30 ? 'risky' : 'safe',
        riskHeadline: toolResult.riskHeadline ?? '',
        riskReasons: toolResult.riskReasons ?? [],
        evidencePhrases: [],
        riskRecommendation: toolResult.riskRecommendation ?? '',
        engineSource: 'rule-based-fallback',
        subject: '',
        amount: null,
        complaintCategory: '',
        complaintTransactionId: '',
        complaintRecipient: '',
      });
      return;
    }

    const langRule = autoDetect
      ? `Auto-detect the user's language (Marathi Devanagari, Hindi Devanagari, or English) and respond strictly in THAT SAME language. If ambiguous, default to ${language}.`
      : `${languageInstruction(language)} Never switch languages even if the user includes English acronyms or another language.`;

    const assistantSystemInstruction = [
      'You are Paytm Sentinel, a warm, calm, trustworthy Indian female AI financial safety assistant (use natural feminine grammar in Hindi/Marathi like "करती हूँ", "बताती हूँ", "सांगते").',
      'Keep replies concise (2-4 natural sentences), ask at most one clarifying question at a time, avoid markdown bullets/asterisks.',
      'Classify intent strictly into one of: "scam", "payee", "complaint_draft", "complaint_status", "general".',
      'Set tone to one of: "protective", "empathetic", "reassuring", "friendly".',
      'Use ONLY the live context provided below. Never fabricate bank balances or records.',
      'When intent is "complaint_draft", extract amount/transactionId/recipient and remind unauthorized fraud victims to call 1930.',
      'When intent is "scam" or "payee", set hasRisk=true, honest 0-100 riskScore, reasons, recommendation, and verbatim evidencePhrases.',
      'Never ask for real OTPs, UPI PINs, CVVs, or passwords.',
      'Return JSON with keys: intent, detectedLanguage ("english"|"hindi"|"marathi"), tone, reply, spokenText, hasRisk (boolean), riskScore (0-100), riskHeadline, riskReasons (string[]), evidencePhrases (string[]), riskRecommendation, subject, amount (number|null), complaintCategory, complaintTransactionId, complaintRecipient.',
      langRule,
    ].join(' ');

    const assistantContextText = [
      `User message: """${message}"""`,
      `Preferred language: ${language} (autoDetect=${autoDetect})`,
      `Complaints from active database: ${JSON.stringify(complaintsSummary)}`,
      `Community payee fraud reports: ${JSON.stringify(reportsSummary)}`,
      `User transactions: ${JSON.stringify(userTxSummary)}`,
    ].join('\n\n');

    const formatAssistantResponse = (
      parsed: Record<string, unknown>,
      engineSource: 'groq-free' | 'openrouter-free' | 'openai-fallback' | 'gemini-fallback',
    ) => {
      const intent = (
        ['scam', 'payee', 'complaint_draft', 'complaint_status', 'general'].includes(
          String(parsed.intent),
        )
          ? String(parsed.intent)
          : 'general'
      ) as 'scam' | 'payee' | 'complaint_draft' | 'complaint_status' | 'general';

      const detectedLanguage = (
        !autoDetect
          ? language
          : ['english', 'hindi', 'marathi'].includes(String(parsed.detectedLanguage))
            ? String(parsed.detectedLanguage)
            : language
      ) as 'english' | 'hindi' | 'marathi';

      const tone = (
        ['protective', 'empathetic', 'reassuring', 'friendly'].includes(String(parsed.tone))
          ? String(parsed.tone)
          : 'friendly'
      ) as 'protective' | 'empathetic' | 'reassuring' | 'friendly';

      const riskScore = clampScore(parsed.riskScore);
      const riskCategory = categoryFromScore(riskScore);

      return {
        intent,
        detectedLanguage,
        tone,
        reply: safeString(parsed.reply, 2200),
        spokenText: safeString(parsed.spokenText || parsed.reply, 1800),
        hasRisk: Boolean(parsed.hasRisk),
        riskScore,
        riskCategory,
        riskLevel: riskScore >= 30 ? 'risky' : 'safe',
        riskHeadline: safeString(parsed.riskHeadline, 180),
        riskReasons: safeStringList(parsed.riskReasons, 8, 280),
        evidencePhrases: safeStringList(parsed.evidencePhrases, 8, 80).filter((p) =>
          message.toLowerCase().includes(p.toLowerCase()),
        ),
        riskRecommendation: safeString(parsed.riskRecommendation, 1000),
        engineSource,
        subject: safeString(parsed.subject, 120),
        amount:
          Number.isFinite(Number(parsed.amount)) && Number(parsed.amount) > 0
            ? Math.round(Number(parsed.amount))
            : null,
        complaintCategory: safeString(parsed.complaintCategory, 80),
        complaintTransactionId: safeString(parsed.complaintTransactionId, 64),
        complaintRecipient: safeString(parsed.complaintRecipient, 120),
      };
    };

    // 1. Free Hackathon LLM Chain: Groq -> OpenRouter -> optional OpenAI
    const freeAssistant = await callFreeLlmJson({
      route: '/api/assistant',
      systemInstruction: assistantSystemInstruction,
      userPrompt: assistantContextText,
      validate: isValidAssistantJson,
    });
    if (freeAssistant) {
      res.json({
        ...formatAssistantResponse(freeAssistant.data, freeAssistant.provider),
        providerModel: freeAssistant.model,
        fallbackUsed: freeAssistant.fallbackUsed,
        providersAttempted: freeAssistant.providersAttempted,
        latencyMs: freeAssistant.latencyMs,
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      const slm =
        (await callSlmAnalyze(message, 'Assistant', language)) ??
        analyzeScamWithRules(message, language, !autoDetect);

      const extractedAmount = extractAmountFromText(message);
      const extractedPayee = slm.intent === 'payee' ? extractPayeeNameFromText(message) : '';

      let finalReply = slm.reply;
      let finalTone: 'protective' | 'empathetic' | 'reassuring' | 'friendly' =
        slm.category === 'High'
          ? 'protective'
          : slm.intent === 'complaint_draft'
            ? 'empathetic'
            : slm.category === 'Low' && !slm.needsReview
              ? 'reassuring'
              : 'friendly';

      // Ground complaint_status strictly in the authenticated caller's live complaints list
      if (slm.intent === 'complaint_status') {
        const refMatch = /cmp\s*(\d{3,8})/i.exec(message);
        const requestedRef = refMatch ? `CMP${refMatch[1]}` : '';
        const list = complaintsSummary as Array<{
          referenceCode?: string;
          status?: string;
          category?: string;
          amount?: number | null;
        }>;
        const found = requestedRef
          ? list.find((c) => String(c.referenceCode || '').toUpperCase() === requestedRef)
          : list[0];

        if (found) {
          finalTone = found.status === 'Resolved' ? 'reassuring' : 'empathetic';
          finalReply =
            slm.detectedLanguage === 'marathi'
              ? `तुमच्या तक्रारीचा संदर्भ क्रमांक ${found.referenceCode} असून तिची सद्यस्थिती '${found.status}' आहे (${found.category || 'तक्रार'}).`
              : slm.detectedLanguage === 'hindi'
                ? `आपकी शिकायत ${found.referenceCode} की वर्तमान स्थिति '${found.status}' है (${found.category || 'शिकायत'}).`
                : `Your complaint ${found.referenceCode} (${found.category || 'Complaint'}) is currently marked '${found.status}'.`;
        } else {
          finalTone = 'friendly';
          finalReply =
            slm.detectedLanguage === 'marathi'
              ? 'तुमच्या खात्यात सध्या कोणतीही नोंदवलेली तक्रार आढळली नाही. तुम्हाला नवीन तक्रार नोंदवायची असल्यास सांगा.'
              : slm.detectedLanguage === 'hindi'
                ? 'आपके खाते में अभी कोई दर्ज शिकायत नहीं मिली है। नई शिकायत दर्ज करने के लिए विवरण बताएं।'
                : 'No complaints are currently recorded on your account. Tell me if you want to file a new complaint.';
        }
      }

      logProviderEvent({
        route: '/api/assistant',
        provider: slm.engineSource,
        fallbackUsed: true,
        status: 'ok',
      });

      res.json({
        intent: slm.intent,
        detectedLanguage: slm.detectedLanguage,
        tone: finalTone,
        reply: finalReply,
        spokenText: finalReply,
        hasRisk: slm.intent === 'scam' || slm.intent === 'payee' || slm.score >= 30 || slm.needsReview,
        riskScore: slm.score,
        riskCategory: slm.category,
        riskLevel: slm.level,
        riskHeadline: slm.headline,
        riskReasons: slm.reasons,
        evidencePhrases: slm.evidencePhrases,
        riskRecommendation: slm.recommendation,
        needsReview: slm.needsReview,
        engineSource: slm.engineSource,
        fallbackUsed: true,
        promptInjectionDetected: slm.promptInjectionDetected,
        subject: extractedPayee,
        amount: extractedAmount,
        complaintCategory: slm.intent === 'complaint_draft' ? 'Unauthorized Transaction' : '',
        complaintTransactionId: '',
        complaintRecipient: extractedPayee,
      });
      return;
    }

    try {
      const schema = {
        type: 'object',
        properties: {
          intent: {
            type: 'string',
            enum: ['scam', 'payee', 'complaint_draft', 'complaint_status', 'general'],
          },
          detectedLanguage: {
            type: 'string',
            enum: ['english', 'hindi', 'marathi'],
          },
          tone: {
            type: 'string',
            enum: ['protective', 'empathetic', 'reassuring', 'friendly'],
          },
          reply: {
            type: 'string',
            description: 'Warm, concise, human-like Indian female reply (2-4 natural spoken sentences, no markdown asterisks).',
          },
          spokenText: {
            type: 'string',
            description: 'Clean spoken version of reply with natural number pronunciation and zero punctuation clutter.',
          },
          hasRisk: { type: 'boolean' },
          riskScore: { type: 'number' },
          riskHeadline: { type: 'string' },
          riskReasons: { type: 'array', items: { type: 'string' } },
          riskRecommendation: { type: 'string' },
          evidencePhrases: { type: 'array', items: { type: 'string' } },
          subject: { type: 'string' },
          amount: { type: 'number' },
          complaintCategory: { type: 'string' },
          complaintTransactionId: { type: 'string' },
          complaintRecipient: { type: 'string' },
        },
        required: [
          'intent',
          'detectedLanguage',
          'tone',
          'reply',
          'spokenText',
          'hasRisk',
          'riskScore',
          'riskHeadline',
          'riskReasons',
          'riskRecommendation',
        ],
      };

      const parsed = await parseJsonFromInteraction(
        ai,
        'gemini-helium',
        assistantSystemInstruction,
        assistantContextText,
        schema,
      );
      res.json(formatAssistantResponse(parsed, 'gemini-fallback'));
    } catch (error) {
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/tts', requireFirebaseAuth, async (req, res) => {
    const text = safeString(req.body?.text, 1200);
    const rawLang = safeString(req.body?.language || 'english', 20);
    const language = ['english', 'hindi', 'marathi'].includes(rawLang) ? rawLang : 'english';
    const tone = safeString(req.body?.tone || 'friendly', 24);
    const requestedVoice = safeString(req.body?.speaker || req.body?.voice || 'priya', 24);
    const pace = Number(req.body?.pace ?? req.body?.speed ?? 1.0);

    if (!text) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    // 1. Primary: Sarvam Bulbul v3 (warm Indian female speakers across Hindi, Marathi, English)
    const sarvamAudio = await synthesizeWithSarvamBulbul({
      text,
      language,
      speaker: requestedVoice,
      pace,
    });
    if (sarvamAudio) {
      res.json({
        audioBase64: sarvamAudio.audioBase64,
        mimeType: sarvamAudio.mimeType,
        voice: sarvamAudio.speaker,
        model: sarvamAudio.model,
        provider: 'sarvam-bulbul',
      });
      return;
    }

    // 2. Free Hackathon TTS: Groq Orpheus (English only; Hindi/Marathi fall through to OpenAI/Gemini/Browser)
    const groqAudio = await synthesizeWithGroqOrpheus({
      text,
      language,
      speaker: 'diana',
    });
    if (groqAudio) {
      res.json({
        audioBase64: groqAudio.audioBase64,
        mimeType: groqAudio.mimeType,
        voice: groqAudio.voice,
        model: groqAudio.model,
        provider: 'groq-orpheus',
      });
      return;
    }

    // 3. Optional OpenAI TTS fallback (warm female voice 'coral')
    const openaiAudio = await synthesizeWithOpenAITts({ text, speed: pace });
    if (openaiAudio) {
      res.json({
        audioBase64: openaiAudio.audioBase64,
        mimeType: openaiAudio.mimeType,
        voice: openaiAudio.voice,
        model: openaiAudio.model,
        provider: 'openai-tts',
      });
      return;
    }

    // 4. Fallback: Gemini TTS when configured
    const audioAi = getAudioGeminiClient();
    if (!audioAi) {
      res.status(503).json({
        error: 'No server TTS provider is active for this language. Client should use browser SpeechSynthesis.',
      });
      return;
    }

    const geminiVoice = requestedVoice === 'Zephyr' || requestedVoice === 'kavya' ? 'Zephyr' : 'Kore';

    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style: ttsStyleForTone(tone),
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: ttsLocaleForLanguage(language),
              voice: geminiVoice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'Speech service returned empty audio.' });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        voice: geminiVoice,
        provider: 'gemini-3.8-flash-lite-tts',
      });
    } catch (error) {
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Paytm Sentinel server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Paytm Sentinel server:', err);
  process.exit(1);
});
