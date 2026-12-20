import type { SpeechLocale } from '../../types';
import {
  getSpeechRecognitionCtor,
  type BrowserSpeechRecognition,
} from './speechRecognitionProvider';

export type STTProviderName = 'browser-webspeech' | 'none';

export interface STTSessionCallbacks {
  onInterim?: (text: string) => void;
  onFinal: (text: string, detectedLanguageCode?: string) => void;
  onAmplitude?: (level: number) => void;
  onError?: (message: string, recoverable: boolean) => void;
  onStateChange?: (active: boolean, provider: STTProviderName) => void;
}

export interface STTSessionHandle {
  provider: STTProviderName;
  stop: () => void;
  cancel: () => void;
}

// Single-flight guard prevents duplicate recognition sessions across Dock & Assistant page
let activeSession: STTSessionHandle | null = null;

export function stopActiveSTTSession(): void {
  if (activeSession) {
    activeSession.cancel();
    activeSession = null;
  }
}

/**
 * Pure zero-cost browser-native Web Speech API provider.
 * - Supports English (en-IN), Hindi (hi-IN), and Marathi (mr-IN).
 * - Never records, stores, or uploads raw audio to any external server.
 * - Requests microphone permission strictly after user click/interaction.
 */
function startBrowserWebSpeechSession(
  locale: SpeechLocale,
  callbacks: STTSessionCallbacks,
  continuous: boolean,
): STTSessionHandle | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    callbacks.onError?.(
      'Speech recognition is not supported in this browser (try Chrome or Edge). Text input and voice replies remain available.',
      false,
    );
    callbacks.onStateChange?.(false, 'none');
    return null;
  }

  let cancelled = false;
  let finalSent = false;
  const recognition: BrowserSpeechRecognition = new Ctor();
  recognition.lang = locale;
  recognition.continuous = continuous;
  recognition.interimResults = true;

  let pulse = 0;
  let phase = 0;
  const startPulse = () => {
    if (pulse) return;
    pulse = window.setInterval(() => {
      phase += 0.5;
      callbacks.onAmplitude?.(0.28 + Math.abs(Math.sin(phase)) * 0.42);
    }, 110);
  };
  const stopPulse = () => {
    if (pulse) {
      window.clearInterval(pulse);
      pulse = 0;
    }
    callbacks.onAmplitude?.(0);
  };

  const finalizeStop = () => {
    stopPulse();
    if (activeSession?.provider === 'browser-webspeech') {
      activeSession = null;
    }
    callbacks.onStateChange?.(false, 'browser-webspeech');
  };

  recognition.onresult = (event) => {
    if (cancelled) return;
    let interimBuffer = '';
    let finalBuffer = '';

    for (let i = 0; i < event.results.length; i += 1) {
      const res = event.results[i];
      const text = res?.[0]?.transcript ?? '';
      if (!text) continue;
      if (res.isFinal) {
        finalBuffer += `${text} `;
      } else {
        interimBuffer += `${text} `;
      }
    }

    const cleanFinal = finalBuffer.trim();
    const cleanInterim = interimBuffer.trim();

    if (cleanFinal && !finalSent) {
      finalSent = !continuous;
      if (!continuous) {
        finalizeStop();
        try {
          recognition.stop();
        } catch {
          // Ignore
        }
      }
      callbacks.onInterim?.('');
      callbacks.onFinal(cleanFinal, locale);
      if (continuous) {
        finalSent = false;
      }
    } else if (cleanInterim) {
      callbacks.onInterim?.(cleanInterim);
    }
  };

  recognition.onerror = (event) => {
    finalizeStop();
    if (cancelled) return;
    switch (event.error) {
      case 'not-allowed':
      case 'service-not-allowed':
        callbacks.onError?.(
          'Microphone permission denied. Allow microphone access in your browser address bar, or type below.',
          false,
        );
        break;
      case 'audio-capture':
        callbacks.onError?.(
          'No working microphone was detected on this device. Check your audio input or type below.',
          false,
        );
        break;
      case 'network':
        callbacks.onError?.(
          'Browser speech recognition needs an active connection to your browser speech service. Please retry or type below.',
          true,
        );
        break;
      case 'no-speech':
        callbacks.onError?.('No speech detected. Tap the mic and speak clearly, or type below.', true);
        break;
      case 'language-not-supported':
        callbacks.onError?.(
          `Your browser reported that ${locale} speech recognition is unavailable. Try Chrome/Edge or type below.`,
          false,
        );
        break;
      case 'aborted':
        break;
      default:
        callbacks.onError?.('Voice recognition stopped unexpectedly. You can retry or type below.', true);
    }
  };

  recognition.onend = () => {
    finalizeStop();
  };

  const handle: STTSessionHandle = {
    provider: 'browser-webspeech',
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // Ignore
      }
      finalizeStop();
    },
    cancel: () => {
      cancelled = true;
      try {
        if (typeof recognition.abort === 'function') {
          recognition.abort();
        } else {
          recognition.stop();
        }
      } catch {
        // Ignore
      }
      finalizeStop();
    },
  };

  try {
    activeSession = handle;
    recognition.start();
    startPulse();
    callbacks.onStateChange?.(true, 'browser-webspeech');
    return handle;
  } catch {
    finalizeStop();
    callbacks.onError?.('Could not start browser speech recognition. Type your message below.', true);
    return null;
  }
}

export async function startSTTSession(options: {
  locale: SpeechLocale;
  continuous?: boolean;
  callbacks: STTSessionCallbacks;
}): Promise<STTSessionHandle | null> {
  // Always cancel any existing session first to prevent duplicates
  stopActiveSTTSession();
  return startBrowserWebSpeechSession(
    options.locale,
    options.callbacks,
    Boolean(options.continuous),
  );
}
