import type { AppLanguage, SentinelVoiceId } from '../../types';
import { getAuthBearerHeaders } from './authToken';

export type VoiceTone = 'protective' | 'empathetic' | 'reassuring' | 'friendly';
export type ServerTTSProviderName =
  | 'sarvam-bulbul'
  | 'groq-orpheus'
  | 'openai-tts'
  | 'gemini-tts'
  | null;

let activeAudio: HTMLAudioElement | null = null;
let activeAudioCtx: AudioContext | null = null;
let activeRafId = 0;
let activePulseId = 0;
let activeAbort: AbortController | null = null;

function stopMeters() {
  if (activeRafId) {
    cancelAnimationFrame(activeRafId);
    activeRafId = 0;
  }
  if (activePulseId) {
    window.clearInterval(activePulseId);
    activePulseId = 0;
  }
  if (activeAudioCtx) {
    try {
      void activeAudioCtx.close();
    } catch {
      // Ignore close errors
    }
    activeAudioCtx = null;
  }
}

export function stopGeminiTTSPlayback(): void {
  if (activeAbort) {
    activeAbort.abort();
    activeAbort = null;
  }
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.src = '';
    } catch {
      // Ignore
    }
    activeAudio = null;
  }
  stopMeters();
}

export async function speakWithGeminiTTS(options: {
  text: string;
  language: AppLanguage;
  voice: SentinelVoiceId;
  tone: VoiceTone;
  speed: number;
  volume: number;
  onStart?: (serverProvider: ServerTTSProviderName) => void;
  onAmplitude?: (level: number) => void;
  onEnd?: () => void;
}): Promise<ServerTTSProviderName> {
  stopGeminiTTSPlayback();

  const controller = new AbortController();
  activeAbort = controller;

  try {
    const authHeaders = await getAuthBearerHeaders();
    const response = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({
        text: options.text,
        language: options.language,
        speaker: options.voice,
        voice: options.voice,
        pace: options.speed,
        tone: options.tone,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    const data = (await response.json()) as {
      audioBase64?: string;
      mimeType?: string;
      provider?: string;
    };

    if (!data.audioBase64 || controller.signal.aborted) {
      return null;
    }

    const usedProvider: ServerTTSProviderName =
      data.provider === 'sarvam-bulbul'
        ? 'sarvam-bulbul'
        : data.provider === 'groq-orpheus'
          ? 'groq-orpheus'
          : data.provider === 'openai-tts'
            ? 'openai-tts'
            : 'gemini-tts';

    const binaryStr = atob(data.audioBase64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i += 1) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
    const url = URL.createObjectURL(blob);

    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.playbackRate = Math.min(1.4, Math.max(0.7, options.speed));
    audio.volume = Math.min(1, Math.max(0.1, options.volume));
    activeAudio = audio;

    // Never let a suspended AudioContext mute <audio>.
    let analyserAttached = false;
    if (options.onAmplitude) {
      try {
        const AudioCtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtxCtor) {
          const ctx = new AudioCtxCtor();
          if (ctx.state === 'suspended') {
            await ctx.resume().catch(() => undefined);
          }
          if (ctx.state === 'running') {
            activeAudioCtx = ctx;
            const source = ctx.createMediaElementSource(audio);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 64;
            source.connect(analyser);
            analyser.connect(ctx.destination);
            const buf = new Uint8Array(analyser.frequencyBinCount);
            analyserAttached = true;

            const tick = () => {
              if (activeAudio !== audio || audio.paused || audio.ended) return;
              analyser.getByteFrequencyData(buf);
              let sum = 0;
              for (let i = 0; i < buf.length; i += 1) sum += buf[i];
              const avg = sum / (buf.length * 255);
              options.onAmplitude?.(Math.min(1, avg * 2.2));
              activeRafId = requestAnimationFrame(tick);
            };
            audio.addEventListener('play', () => {
              activeRafId = requestAnimationFrame(tick);
            });
          } else {
            void ctx.close().catch(() => undefined);
          }
        }
      } catch {
        analyserAttached = false;
      }
    }

    return await new Promise<ServerTTSProviderName>((resolve) => {
      const cleanup = (provider: ServerTTSProviderName) => {
        URL.revokeObjectURL(url);
        if (activeAudio === audio) activeAudio = null;
        stopMeters();
        options.onAmplitude?.(0);
        options.onEnd?.();
        resolve(provider);
      };

      audio.onplay = () => {
        options.onStart?.(usedProvider);
        if (!analyserAttached && options.onAmplitude) {
          let phase = 0;
          activePulseId = window.setInterval(() => {
            phase += 0.55;
            options.onAmplitude?.(0.32 + Math.abs(Math.sin(phase)) * 0.45);
          }, 120);
        }
      };
      audio.onended = () => cleanup(usedProvider);
      audio.onerror = () => cleanup(null);

      void audio.play().catch(() => cleanup(null));
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      options.onEnd?.();
      return null;
    }
    return null;
  }
}
