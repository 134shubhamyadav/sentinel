import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextFunction, Request, Response } from 'express';
import { getFreeAiEnvStatus } from './serverFreeAi.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface SarvamSpeakerProfile {
  id: string;
  name: string;
  gender: 'female';
  tone: string;
  bestFor: string;
  recommended: boolean;
  languages: string[];
}

export const SARVAM_FEMALE_SPEAKERS: SarvamSpeakerProfile[] = [
  {
    id: 'priya',
    name: 'Priya (Recommended)',
    gender: 'female',
    tone: 'Warm, reassuring, natural conversational pacing',
    bestFor: 'Financial safety alerts, everyday voice guidance & complaints',
    recommended: true,
    languages: ['hi-IN', 'mr-IN', 'en-IN'],
  },
  {
    id: 'kavya',
    name: 'Kavya',
    gender: 'female',
    tone: 'Clear, calm, articulate',
    bestFor: 'Reading numbers, transaction summaries & step-by-step instructions',
    recommended: false,
    languages: ['hi-IN', 'mr-IN', 'en-IN'],
  },
  {
    id: 'shruti',
    name: 'Shruti',
    gender: 'female',
    tone: 'Soft, empathetic, patient',
    bestFor: 'Fraud dispute intake and reassuring Marathi/Hindi explanations',
    recommended: false,
    languages: ['hi-IN', 'mr-IN', 'en-IN'],
  },
  {
    id: 'shreya',
    name: 'Shreya',
    gender: 'female',
    tone: 'Crisp, confident, professional',
    bestFor: 'Concise alerts and English/code-mixed banking prompts',
    recommended: false,
    languages: ['hi-IN', 'mr-IN', 'en-IN'],
  },
  {
    id: 'ritu',
    name: 'Ritu',
    gender: 'female',
    tone: 'Friendly, bright, approachable',
    bestFor: 'Security education and daily safety check-ins',
    recommended: false,
    languages: ['hi-IN', 'mr-IN', 'en-IN'],
  },
];

const ALLOWED_SPEAKERS = new Set(SARVAM_FEMALE_SPEAKERS.map((s) => s.id));
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/webm;codecs=opus',
  'audio/ogg',
  'audio/ogg;codecs=opus',
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/aac',
  'audio/flac',
]);

export function mapVoiceIdToSarvamSpeaker(requested: string): string {
  const cleaned = requested.trim().toLowerCase();
  if (ALLOWED_SPEAKERS.has(cleaned)) return cleaned;
  // Backward compatibility with existing saved voice IDs
  if (cleaned === 'zephyr') return 'kavya';
  return 'priya';
}

export function normalizeSarvamLanguageCode(language: string): string {
  switch (language.trim().toLowerCase()) {
    case 'hindi':
    case 'hi':
    case 'hi-in':
      return 'hi-IN';
    case 'marathi':
    case 'mr':
    case 'mr-in':
      return 'mr-IN';
    case 'english':
    case 'en':
    case 'en-in':
      return 'en-IN';
    default:
      return 'hi-IN';
  }
}

export function getVoiceHealthStatus() {
  const sarvamKeySet = Boolean(process.env.SARVAM_API_KEY?.trim());
  const geminiKeySet = Boolean(process.env.GEMINI_API_KEY?.trim());
  const freeAi = getFreeAiEnvStatus();
  const livekitUrlSet = Boolean(process.env.LIVEKIT_URL?.trim());
  const livekitKeySet = Boolean(process.env.LIVEKIT_API_KEY?.trim());
  const livekitSecretSet = Boolean(process.env.LIVEKIT_API_SECRET?.trim());
  const livekitConfigured = livekitUrlSet && livekitKeySet && livekitSecretSet;

  const activeTtsProvider = sarvamKeySet
    ? 'sarvam-bulbul'
    : freeAi.groqConfigured
      ? 'groq-orpheus'
      : freeAi.openaiConfigured
        ? 'openai-tts'
        : geminiKeySet
          ? 'gemini-tts'
          : 'browser-fallback';

  const activeSttProvider = sarvamKeySet
    ? 'sarvam-saaras'
    : freeAi.groqConfigured
      ? 'groq-whisper'
      : freeAi.openaiConfigured
        ? 'openai-whisper'
        : 'browser-webspeech';

  const serverSttConfigured = sarvamKeySet || freeAi.groqConfigured || freeAi.openaiConfigured;
  const serverTtsConfigured =
    sarvamKeySet || freeAi.groqConfigured || freeAi.openaiConfigured || geminiKeySet;

  return {
    sarvamTtsConfigured: sarvamKeySet,
    sarvamSttConfigured: sarvamKeySet,
    sarvamTtsModel: process.env.SARVAM_TTS_MODEL?.trim() || 'bulbul:v3',
    sarvamSttModel: process.env.SARVAM_STT_MODEL?.trim() || 'saaras:v4',
    groqConfigured: freeAi.groqConfigured,
    groqModel: freeAi.groqModel,
    groqSttModel: freeAi.groqSttModel,
    openrouterConfigured: freeAi.openrouterConfigured,
    openrouterModel: freeAi.openrouterModel,
    openaiConfigured: freeAi.openaiConfigured,
    geminiTtsConfigured: geminiKeySet,
    livekitConfigured,
    serverSttConfigured,
    serverTtsConfigured,
    activeTtsProvider,
    activeSttProvider,
    speakers: SARVAM_FEMALE_SPEAKERS,
  };
}

export async function synthesizeWithSarvamBulbul(params: {
  text: string;
  language: string;
  speaker: string;
  pace: number;
  signal?: AbortSignal;
}): Promise<{ audioBase64: string; mimeType: string; speaker: string; model: string } | null> {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) return null;

  const model = process.env.SARVAM_TTS_MODEL?.trim() || 'bulbul:v3';
  const speaker = mapVoiceIdToSarvamSpeaker(params.speaker);
  const targetLang = normalizeSarvamLanguageCode(params.language);
  const pace = Math.min(1.5, Math.max(0.6, Number.isFinite(params.pace) ? params.pace : 1.0));

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  const combinedSignal = params.signal
    ? AbortSignal.any([params.signal, controller.signal])
    : controller.signal;

  try {
    const response = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': apiKey,
      },
      body: JSON.stringify({
        text: params.text.slice(0, 1200),
        target_language_code: targetLang,
        language_code: targetLang,
        model,
        speaker,
        pace,
        speech_sample_rate: 22050,
        output_audio_codec: 'wav',
      }),
      signal: combinedSignal,
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as { audios?: string[] };
    const audioBase64 = Array.isArray(data.audios) ? data.audios[0] : '';
    if (!audioBase64) return null;

    return {
      audioBase64,
      mimeType: 'audio/wav',
      speaker,
      model,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function transcribeWithSarvamSaaras(params: {
  audioBase64: string;
  mimeType: string;
  languageCode: string;
  mode?: 'transcribe' | 'codemix' | 'translate';
}): Promise<{ transcript: string; detectedLanguageCode: string; model: string }> {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('SARVAM_NOT_CONFIGURED');
  }

  const normalizedMime = params.mimeType.split(';')[0].trim().toLowerCase();
  if (!ALLOWED_AUDIO_MIMES.has(params.mimeType.trim().toLowerCase()) && !ALLOWED_AUDIO_MIMES.has(normalizedMime)) {
    throw new Error('UNSUPPORTED_AUDIO_TYPE');
  }

  const rawBuffer = Buffer.from(params.audioBase64, 'base64');
  if (rawBuffer.length < 128) {
    throw new Error('AUDIO_TOO_SHORT');
  }
  if (rawBuffer.length > 5 * 1024 * 1024) {
    throw new Error('AUDIO_TOO_LARGE');
  }

  const ext =
    normalizedMime.includes('wav')
      ? 'wav'
      : normalizedMime.includes('ogg')
        ? 'ogg'
        : normalizedMime.includes('mp3') || normalizedMime.includes('mpeg')
          ? 'mp3'
          : normalizedMime.includes('mp4') || normalizedMime.includes('m4a')
            ? 'm4a'
            : 'webm';

  const model = process.env.SARVAM_STT_MODEL?.trim() || 'saaras:v4';
  const langCode = ['hi-IN', 'mr-IN', 'en-IN', 'unknown'].includes(params.languageCode)
    ? params.languageCode
    : 'unknown';
  const mode =
    params.mode === 'translate' || params.mode === 'codemix' || params.mode === 'transcribe'
      ? params.mode
      : 'codemix';

  const form = new FormData();
  const blob = new Blob([rawBuffer], { type: normalizedMime || 'audio/webm' });
  form.append('file', blob, `utterance.${ext}`);
  form.append('model', model);
  form.append('language_code', langCode);
  form.append('mode', mode);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch('https://api.sarvam.ai/speech-to-text', {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
      },
      body: form,
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`SARVAM_STT_HTTP_${response.status}:${errText.slice(0, 120)}`);
    }

    const data = (await response.json()) as {
      transcript?: string;
      language_code?: string;
    };

    return {
      transcript: String(data.transcript ?? '').trim(),
      detectedLanguageCode: String(data.language_code ?? langCode),
      model,
    };
  } finally {
    clearTimeout(timeout);
  }
}

// --- Firebase ID Token Verification (zero extra deps, verified against Identity Toolkit) ---

interface FirebaseClientConfig {
  apiKey?: string;
  projectId?: string;
}

let cachedFirebaseConfig: FirebaseClientConfig | null = null;
function loadFirebaseClientConfig(): FirebaseClientConfig {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;
  try {
    const configPath = path.join(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      cachedFirebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseClientConfig;
      return cachedFirebaseConfig;
    }
  } catch {
    // Fall through
  }
  cachedFirebaseConfig = {};
  return cachedFirebaseConfig;
}

export interface VerifiedUser {
  uid: string;
  email: string;
}

const tokenCache = new Map<string, { user: VerifiedUser; expiresAt: number }>();

export async function verifyFirebaseBearerToken(authHeader: string | undefined): Promise<VerifiedUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (idToken.length < 20 || idToken.length > 4096) return null;

  const hashKey = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = tokenCache.get(hashKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user;
  }

  const fbCfg = loadFirebaseClientConfig();
  const apiKey = process.env.FIREBASE_WEB_API_KEY?.trim() || fbCfg.apiKey?.trim();
  if (!apiKey) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: controller.signal,
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{ localId?: string; email?: string; disabled?: boolean }>;
    };
    const u = data.users?.[0];
    if (!u?.localId || u.disabled) return null;

    const verified: VerifiedUser = {
      uid: u.localId,
      email: u.email || '',
    };

    // Bounded in-memory cache (max 500 tokens, 60s TTL)
    if (tokenCache.size > 500) {
      tokenCache.clear();
    }
    tokenCache.set(hashKey, { user: verified, expiresAt: Date.now() + 60_000 });
    return verified;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export interface AuthedRequest extends Request {
  verifiedUser?: VerifiedUser;
}

export async function requireFirebaseAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const user = await verifyFirebaseBearerToken(req.headers.authorization);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in to use this endpoint.' });
    return;
  }
  req.verifiedUser = user;
  next();
}
