/**
 * Free-first OpenAI-compatible server-side AI & Voice adapters (zero extra npm dependencies).
 *
 * Priority designed for reliability and zero cost:
 *   LLM: Groq free tier (openai/gpt-oss-20b) -> OpenRouter free router (openrouter/free) -> OpenAI (optional)
 *   STT: Groq Whisper (whisper-large-v3-turbo, free tier) -> OpenAI Whisper (optional)
 *   TTS: Groq Orpheus (canopylabs/orpheus-v1-english, free tier, English) -> OpenAI TTS (optional)
 *
 * Safeguards:
 * - Per-provider cooldown on 429 / 401 / 402 so failed keys do not stall every request.
 * - Strict caller-provided JSON schema validator before accepting LLM output.
 * - Privacy-safe structured logs (never logs raw user message contents or API keys).
 * - Always reports exact provider, model, latency, fallbackUsed, and providersAttempted.
 */

export type FreeLlmProvider = 'groq-free' | 'openrouter-free' | 'openai-fallback';

interface CooldownEntry {
  untilMs: number;
  reason: string;
}

const providerCooldowns = new Map<string, CooldownEntry>();

function isCoolingDown(provider: string): CooldownEntry | null {
  const entry = providerCooldowns.get(provider);
  if (!entry) return null;
  if (Date.now() >= entry.untilMs) {
    providerCooldowns.delete(provider);
    return null;
  }
  return entry;
}

function setCooldown(provider: string, httpStatus: number): void {
  if (httpStatus === 429) {
    providerCooldowns.set(provider, { untilMs: Date.now() + 60_000, reason: 'rate_limited_429' });
  } else if (httpStatus === 401 || httpStatus === 402 || httpStatus === 403) {
    providerCooldowns.set(provider, { untilMs: Date.now() + 5 * 60_000, reason: `auth_or_quota_${httpStatus}` });
  }
}

export function logProviderEvent(meta: {
  route: string;
  provider: string;
  model?: string;
  fallbackUsed?: boolean;
  latencyMs?: number;
  status?: string;
}): void {
  const parts = [
    `[AI]`,
    `route=${meta.route}`,
    `provider=${meta.provider}`,
    meta.model ? `model=${meta.model}` : null,
    meta.fallbackUsed !== undefined ? `fallback=${meta.fallbackUsed}` : null,
    meta.latencyMs !== undefined ? `latencyMs=${meta.latencyMs}` : null,
    meta.status ? `status=${meta.status}` : null,
  ].filter(Boolean);
  console.info(parts.join(' '));
}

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

export function getFreeAiEnvStatus() {
  const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim());
  const openrouterConfigured = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  const openaiConfigured = Boolean(process.env.OPENAI_API_KEY?.trim());

  return {
    groqConfigured,
    openrouterConfigured,
    openaiConfigured,
    groqModel: process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-20b',
    groqSttModel: process.env.GROQ_STT_MODEL?.trim() || 'whisper-large-v3-turbo',
    openrouterModel: process.env.OPENROUTER_MODEL?.trim() || 'openrouter/free',
    openaiModel: process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
  };
}

export interface ProviderProbeResult {
  configured: boolean;
  reachable: boolean;
  modelAvailable: boolean | null;
  model: string;
  httpStatus?: number;
  error?: string;
  cooldownReason?: string;
}

let cachedProbe: { expiresAt: number; result: Record<string, ProviderProbeResult> } | null = null;

async function probeModelsEndpoint(params: {
  name: string;
  url: string;
  apiKey: string;
  expectedModel: string;
}): Promise<ProviderProbeResult> {
  if (!params.apiKey) {
    return { configured: false, reachable: false, modelAvailable: null, model: params.expectedModel };
  }
  const cooling = isCoolingDown(params.name);
  if (cooling) {
    return {
      configured: true,
      reachable: false,
      modelAvailable: null,
      model: params.expectedModel,
      cooldownReason: cooling.reason,
    };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(params.url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${params.apiKey}` },
      signal: controller.signal,
    });
    if (!res.ok) {
      setCooldown(params.name, res.status);
      return {
        configured: true,
        reachable: false,
        modelAvailable: null,
        model: params.expectedModel,
        httpStatus: res.status,
        error: `HTTP_${res.status}`,
      };
    }
    const payload = (await res.json()) as { data?: Array<{ id?: string }> };
    const ids = Array.isArray(payload.data) ? payload.data.map((m) => String(m.id || '')) : [];
    const modelAvailable =
      params.expectedModel === 'openrouter/free'
        ? true
        : ids.length > 0
          ? ids.includes(params.expectedModel)
          : null;
    return {
      configured: true,
      reachable: true,
      modelAvailable,
      model: params.expectedModel,
      httpStatus: res.status,
    };
  } catch (err) {
    return {
      configured: true,
      reachable: false,
      modelAvailable: null,
      model: params.expectedModel,
      error: err instanceof Error && err.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function probeFreeAiProviders(force = false): Promise<Record<string, ProviderProbeResult>> {
  if (!force && cachedProbe && cachedProbe.expiresAt > Date.now()) {
    return cachedProbe.result;
  }
  const env = getFreeAiEnvStatus();
  const [groq, openrouter, openai] = await Promise.all([
    probeModelsEndpoint({
      name: 'groq-free',
      url: 'https://api.groq.com/openai/v1/models',
      apiKey: process.env.GROQ_API_KEY?.trim() || '',
      expectedModel: env.groqModel,
    }),
    probeModelsEndpoint({
      name: 'openrouter-free',
      url: 'https://openrouter.ai/api/v1/models',
      apiKey: process.env.OPENROUTER_API_KEY?.trim() || '',
      expectedModel: env.openrouterModel,
    }),
    probeModelsEndpoint({
      name: 'openai-fallback',
      url: 'https://api.openai.com/v1/models',
      apiKey: process.env.OPENAI_API_KEY?.trim() || '',
      expectedModel: env.openaiModel,
    }),
  ]);
  const result = { groq, openrouter, openai };
  cachedProbe = { expiresAt: Date.now() + 60_000, result };
  return result;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(unfenced) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    const start = unfenced.indexOf('{');
    const end = unfenced.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        const sliced = JSON.parse(unfenced.slice(start, end + 1)) as unknown;
        return sliced && typeof sliced === 'object' && !Array.isArray(sliced)
          ? (sliced as Record<string, unknown>)
          : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callOpenAICompatibleJson(params: {
  provider: FreeLlmProvider;
  url: string;
  apiKey: string;
  model: string;
  systemInstruction: string;
  userPrompt: string;
  extraHeaders?: Record<string, string>;
  useJsonResponseFormat: boolean;
  timeoutMs?: number;
  validate?: (obj: Record<string, unknown>) => boolean;
}): Promise<{ data: Record<string, unknown>; latencyMs: number } | { error: string }> {
  const cooling = isCoolingDown(params.provider);
  if (cooling) return { error: cooling.reason };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), params.timeoutMs ?? 14_000);
  const startedAt = Date.now();

  const body: Record<string, unknown> = {
    model: params.model,
    temperature: 0.2,
    messages: [
      {
        role: 'system',
        content: `${params.systemInstruction}\n\nIMPORTANT: Return ONLY a valid JSON object with no surrounding markdown or commentary.`,
      },
      { role: 'user', content: params.userPrompt },
    ],
  };

  if (params.useJsonResponseFormat) {
    body.response_format = { type: 'json_object' };
  }

  try {
    const res = await fetch(params.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`,
        ...(params.extraHeaders ?? {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      setCooldown(params.provider, res.status);
      return { error: `http_${res.status}` };
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return { error: 'empty_content' };
    const parsed = extractJsonObject(content);
    if (!parsed) return { error: 'invalid_json' };
    if (params.validate && !params.validate(parsed)) {
      return { error: 'schema_validation_failed' };
    }
    return { data: parsed, latencyMs: Date.now() - startedAt };
  } catch (err) {
    return { error: err instanceof Error && err.name === 'AbortError' ? 'timeout' : 'network_error' };
  } finally {
    clearTimeout(timeout);
  }
}

export interface FreeLlmCallResult {
  data: Record<string, unknown>;
  provider: FreeLlmProvider;
  model: string;
  latencyMs: number;
  fallbackUsed: boolean;
  providersAttempted: string[];
}

/**
 * Attempts validated structured JSON completion across:
 *   1. Groq (GROQ_API_KEY) — free tier primary
 *   2. OpenRouter (OPENROUTER_API_KEY) — free auto-router (`openrouter/free`)
 *   3. OpenAI (OPENAI_API_KEY) — optional fallback
 */
export async function callFreeLlmJson(params: {
  route: string;
  systemInstruction: string;
  userPrompt: string;
  validate?: (obj: Record<string, unknown>) => boolean;
}): Promise<FreeLlmCallResult | null> {
  const env = getFreeAiEnvStatus();
  const providersAttempted: string[] = [];

  const candidates: Array<{
    provider: FreeLlmProvider;
    url: string;
    apiKey: string;
    model: string;
    useJsonResponseFormat: boolean;
    extraHeaders?: Record<string, string>;
    timeoutMs: number;
  }> = [
    {
      provider: 'groq-free',
      url: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: process.env.GROQ_API_KEY?.trim() || '',
      model: env.groqModel,
      useJsonResponseFormat: true,
      timeoutMs: 12_000,
    },
    {
      provider: 'openrouter-free',
      url: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: process.env.OPENROUTER_API_KEY?.trim() || '',
      model: env.openrouterModel,
      useJsonResponseFormat: false,
      extraHeaders: { 'X-Title': 'Paytm Sentinel' },
      timeoutMs: 15_000,
    },
    {
      provider: 'openai-fallback',
      url: 'https://api.openai.com/v1/chat/completions',
      apiKey: process.env.OPENAI_API_KEY?.trim() || '',
      model: env.openaiModel,
      useJsonResponseFormat: true,
      timeoutMs: 14_000,
    },
  ];

  for (let i = 0; i < candidates.length; i += 1) {
    const c = candidates[i];
    if (!c.apiKey) continue;
    providersAttempted.push(c.provider);

    const outcome = await callOpenAICompatibleJson({
      provider: c.provider,
      url: c.url,
      apiKey: c.apiKey,
      model: c.model,
      systemInstruction: params.systemInstruction,
      userPrompt: params.userPrompt,
      extraHeaders: c.extraHeaders,
      useJsonResponseFormat: c.useJsonResponseFormat,
      timeoutMs: c.timeoutMs,
      validate: params.validate,
    });

    if ('data' in outcome) {
      const fallbackUsed = providersAttempted.length > 1 || c.provider !== 'groq-free';
      logProviderEvent({
        route: params.route,
        provider: c.provider,
        model: c.model,
        fallbackUsed,
        latencyMs: outcome.latencyMs,
        status: 'ok',
      });
      return {
        data: outcome.data,
        provider: c.provider,
        model: c.model,
        latencyMs: outcome.latencyMs,
        fallbackUsed,
        providersAttempted,
      };
    }

    logProviderEvent({
      route: params.route,
      provider: c.provider,
      model: c.model,
      status: outcome.error,
    });
  }

  return null;
}

function validateAudioUpload(audioBase64: string, mimeType: string) {
  const normalizedMime = mimeType.split(';')[0].trim().toLowerCase();
  if (
    !ALLOWED_AUDIO_MIMES.has(mimeType.trim().toLowerCase()) &&
    !ALLOWED_AUDIO_MIMES.has(normalizedMime)
  ) {
    throw new Error('UNSUPPORTED_AUDIO_TYPE');
  }
  const rawBuffer = Buffer.from(audioBase64, 'base64');
  if (rawBuffer.length < 128) throw new Error('AUDIO_TOO_SHORT');
  if (rawBuffer.length > 5 * 1024 * 1024) throw new Error('AUDIO_TOO_LARGE');

  const ext = normalizedMime.includes('wav')
    ? 'wav'
    : normalizedMime.includes('ogg')
      ? 'ogg'
      : normalizedMime.includes('mp3') || normalizedMime.includes('mpeg')
        ? 'mp3'
        : normalizedMime.includes('mp4') || normalizedMime.includes('m4a')
          ? 'm4a'
          : 'webm';

  return { rawBuffer, normalizedMime, ext };
}

function normalizeWhisperLangHint(languageCode: string): string | null {
  const cleaned = languageCode.trim().toLowerCase();
  if (cleaned.startsWith('hi')) return 'hi';
  if (cleaned.startsWith('mr')) return 'mr';
  if (cleaned.startsWith('en')) return 'en';
  return null;
}

async function transcribeWithWhisperEndpoint(params: {
  provider: string;
  url: string;
  apiKey: string;
  model: string;
  audioBase64: string;
  mimeType: string;
  languageCode: string;
}): Promise<{ transcript: string; detectedLanguageCode: string; model: string } | null> {
  if (isCoolingDown(params.provider)) return null;
  const { rawBuffer, normalizedMime, ext } = validateAudioUpload(params.audioBase64, params.mimeType);
  const langHint = normalizeWhisperLangHint(params.languageCode);

  const form = new FormData();
  form.append('file', new Blob([rawBuffer], { type: normalizedMime || 'audio/webm' }), `utterance.${ext}`);
  form.append('model', params.model);
  form.append('response_format', 'json');
  if (langHint) {
    form.append('language', langHint);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  const startedAt = Date.now();

  try {
    const res = await fetch(params.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${params.apiKey}` },
      body: form,
      signal: controller.signal,
    });
    if (!res.ok) {
      setCooldown(params.provider, res.status);
      logProviderEvent({ route: '/api/stt', provider: params.provider, model: params.model, status: `http_${res.status}` });
      return null;
    }
    const data = (await res.json()) as { text?: string; language?: string };
    const transcript = String(data.text ?? '').trim();
    if (!transcript) return null;
    logProviderEvent({
      route: '/api/stt',
      provider: params.provider,
      model: params.model,
      latencyMs: Date.now() - startedAt,
      status: 'ok',
    });
    return {
      transcript,
      detectedLanguageCode: data.language || params.languageCode || 'unknown',
      model: params.model,
    };
  } catch {
    logProviderEvent({ route: '/api/stt', provider: params.provider, model: params.model, status: 'error' });
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function transcribeWithGroqWhisper(params: {
  audioBase64: string;
  mimeType: string;
  languageCode: string;
}): Promise<{ transcript: string; detectedLanguageCode: string; model: string } | null> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;
  return transcribeWithWhisperEndpoint({
    provider: 'groq-whisper',
    url: 'https://api.groq.com/openai/v1/audio/transcriptions',
    apiKey,
    model: process.env.GROQ_STT_MODEL?.trim() || 'whisper-large-v3-turbo',
    ...params,
  });
}

export async function transcribeWithOpenAIWhisper(params: {
  audioBase64: string;
  mimeType: string;
  languageCode: string;
}): Promise<{ transcript: string; detectedLanguageCode: string; model: string } | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  return transcribeWithWhisperEndpoint({
    provider: 'openai-whisper',
    url: 'https://api.openai.com/v1/audio/transcriptions',
    apiKey,
    model: process.env.OPENAI_STT_MODEL?.trim() || 'whisper-1',
    ...params,
  });
}

const ALLOWED_GROQ_ENGLISH_VOICES = new Set(['autumn', 'diana', 'hannah', 'austin', 'daniel', 'troy']);

export async function synthesizeWithGroqOrpheus(params: {
  text: string;
  language: string;
  speaker?: string;
}): Promise<{ audioBase64: string; mimeType: string; voice: string; model: string } | null> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey || params.language !== 'english' || isCoolingDown('groq-orpheus')) return null;

  const model = 'canopylabs/orpheus-v1-english';
  const requested = (params.speaker || '').trim().toLowerCase();
  const voice = ALLOWED_GROQ_ENGLISH_VOICES.has(requested) ? requested : 'diana';

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  try {
    const res = await fetch('https://api.groq.com/openai/v1/audio/speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        voice,
        input: params.text.slice(0, 600),
        response_format: 'wav',
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      setCooldown('groq-orpheus', res.status);
      return null;
    }
    const arr = await res.arrayBuffer();
    if (arr.byteLength < 256) return null;
    return {
      audioBase64: Buffer.from(arr).toString('base64'),
      mimeType: 'audio/wav',
      voice,
      model,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function synthesizeWithOpenAITts(params: {
  text: string;
  speed: number;
}): Promise<{ audioBase64: string; mimeType: string; voice: string; model: string } | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey || isCoolingDown('openai-tts')) return null;

  const model = process.env.OPENAI_TTS_MODEL?.trim() || 'gpt-4o-mini-tts';
  const voice = 'coral';
  const speed = Math.min(1.5, Math.max(0.7, Number.isFinite(params.speed) ? params.speed : 1.0));

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  try {
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        voice,
        input: params.text.slice(0, 1200),
        response_format: 'wav',
        speed,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      setCooldown('openai-tts', res.status);
      return null;
    }
    const arr = await res.arrayBuffer();
    if (arr.byteLength < 256) return null;
    return {
      audioBase64: Buffer.from(arr).toString('base64'),
      mimeType: 'audio/wav',
      voice,
      model,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
