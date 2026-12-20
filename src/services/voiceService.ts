export {
  getSpeechRecognitionCtor,
  inspectBrowserVoiceSupport,
  isBrowserTTSAvailable,
  isBrowserTTSPaused,
  isSpeechRecognitionAvailable,
  pauseBrowserTTS,
  resumeBrowserTTS,
  stopAllVoicePlayback as stopVoicePlayback,
  speakWithSentinel,
  SENTINEL_VOICES,
  detectLanguageFromText,
  prepareTextForSpeech,
  startMicAmplitudeMeter,
  startSTTSession,
  stopActiveSTTSession,
  type BrowserSpeechRecognition,
  type BrowserVoiceInfo,
  type LocaleVoiceAvailability,
  type MicMeterHandle,
  type SentinelVoiceId,
  type STTProviderName,
  type STTSessionCallbacks,
  type STTSessionHandle,
  type VoiceMatchType,
  type VoiceTone,
  type VoiceProviderUsed,
} from './voice';

import type { SpeechLocale } from '../types';
import { speakWithBrowserTTS } from './voice/browserTTSFallback';

export function speakAssistantReply(
  text: string,
  locale: SpeechLocale,
  rate = 1,
  onStart?: () => void,
  onEnd?: () => void,
): boolean {
  return speakWithBrowserTTS({ text, locale, speed: rate, onStart, onEnd });
}
