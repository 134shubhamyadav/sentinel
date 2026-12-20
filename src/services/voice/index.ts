import type { AppLanguage, SentinelVoiceId, SpeechLocale } from '../../types';
import { getSpeechLocaleForLanguage } from '../../utils/format';
import {
  inspectBrowserVoiceSupport,
  isBrowserTTSAvailable,
  isBrowserTTSPaused,
  pauseBrowserTTS,
  resumeBrowserTTS,
  speakWithBrowserTTS,
  stopBrowserTTS,
  type BrowserVoiceInfo,
  type LocaleVoiceAvailability,
  type VoiceMatchType,
} from './browserTTSFallback';
import { detectLanguageFromText, prepareTextForSpeech } from './speechPrep';

export type { BrowserVoiceInfo, LocaleVoiceAvailability, SentinelVoiceId, VoiceMatchType };
export type VoiceTone = 'protective' | 'empathetic' | 'reassuring' | 'friendly';
export {
  detectLanguageFromText,
  inspectBrowserVoiceSupport,
  isBrowserTTSAvailable,
  isBrowserTTSPaused,
  pauseBrowserTTS,
  prepareTextForSpeech,
  resumeBrowserTTS,
};
export {
  startSTTSession,
  stopActiveSTTSession,
  type STTSessionCallbacks,
  type STTSessionHandle,
  type STTProviderName,
} from './sttProvider';
export {
  getSpeechRecognitionCtor,
  isSpeechRecognitionAvailable,
  startMicAmplitudeMeter,
  type BrowserSpeechRecognition,
  type MicMeterHandle,
} from './speechRecognitionProvider';

export interface VoiceOption {
  id: SentinelVoiceId;
  name: string;
  description: string;
  recommended?: boolean;
}

export const SENTINEL_VOICES: VoiceOption[] = [
  {
    id: 'priya',
    name: 'Browser Default (Recommended)',
    description: 'Uses your device’s closest matching English (en-IN), Hindi (hi-IN), or Marathi (mr-IN) voice at zero cost.',
    recommended: true,
  },
];

export type VoiceProviderUsed = 'browser-native' | 'none';

export function stopAllVoicePlayback(): void {
  stopBrowserTTS();
}

/**
 * Pure zero-cost browser-native SpeechSynthesis playback.
 * Never calls any paid/external TTS API or sends text/audio to third-party voice servers.
 */
export function speakWithSentinel(options: {
  text: string;
  language: AppLanguage;
  voice?: SentinelVoiceId;
  tone?: VoiceTone;
  speed?: number;
  volume?: number;
  preferNaturalVoice?: boolean;
  onVoiceInfo?: (info: BrowserVoiceInfo) => void;
  onStart?: (provider: VoiceProviderUsed) => void;
  onAmplitude?: (level: number) => void;
  onEnd?: () => void;
}): Promise<VoiceProviderUsed> {
  stopAllVoicePlayback();
  const prepared = prepareTextForSpeech(options.text, options.language);
  if (!prepared) {
    options.onEnd?.();
    return Promise.resolve('none');
  }

  const speed = options.speed ?? 1.0;
  const volume = options.volume ?? 0.95;
  const locale: SpeechLocale = getSpeechLocaleForLanguage(options.language);

  const started = speakWithBrowserTTS({
    text: prepared,
    locale,
    speed,
    volume,
    onVoiceInfo: options.onVoiceInfo,
    onStart: () => options.onStart?.('browser-native'),
    onAmplitude: options.onAmplitude,
    onEnd: options.onEnd,
  });

  return Promise.resolve(started ? 'browser-native' : 'none');
}
