import type { SpeechLocale } from '../../types';

const FEMALE_NAME_HINTS = [
  'female',
  'heera',
  'swara',
  'aarohi',
  'neerja',
  'aditi',
  'raveena',
  'kavya',
  'lekha',
  'ananya',
  'priya',
  'veena',
  'kalpana',
  'samantha',
  'karen',
  'moira',
  'google हिन्दी',
  'google मराठी',
];

export type VoiceMatchType = 'exact' | 'prefix' | 'hindi-for-marathi' | 'fallback' | 'none';

export interface BrowserVoiceInfo {
  voiceName: string;
  voiceLang: string;
  matchType: VoiceMatchType;
  notice: string | null;
}

export interface LocaleVoiceAvailability {
  locale: SpeechLocale;
  label: string;
  available: boolean;
  matchType: VoiceMatchType;
  voiceName: string | null;
  voiceLang: string | null;
  notice: string | null;
}

let pulseInterval = 0;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let voicesWarmupRequested = false;

export function isBrowserTTSAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function isBrowserTTSPaused(): boolean {
  if (!isBrowserTTSAvailable()) return false;
  try {
    return Boolean(window.speechSynthesis.paused);
  } catch {
    return false;
  }
}

export function pauseBrowserTTS(): boolean {
  if (!isBrowserTTSAvailable()) return false;
  try {
    if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
      window.speechSynthesis.pause();
      if (pulseInterval) {
        window.clearInterval(pulseInterval);
        pulseInterval = 0;
      }
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function resumeBrowserTTS(onAmplitude?: (level: number) => void): boolean {
  if (!isBrowserTTSAvailable()) return false;
  try {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      if (onAmplitude && !pulseInterval) {
        let phase = 0;
        pulseInterval = window.setInterval(() => {
          phase += 0.6;
          onAmplitude(0.32 + Math.abs(Math.sin(phase)) * 0.45);
        }, 120);
      }
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function warmUpVoices(): void {
  if (!isBrowserTTSAvailable() || voicesWarmupRequested) return;
  voicesWarmupRequested = true;
  try {
    window.speechSynthesis.getVoices();
  } catch {
    // Ignore
  }
}

function waitForVoices(timeoutMs = 500): Promise<SpeechSynthesisVoice[]> {
  if (!isBrowserTTSAvailable()) return Promise.resolve([]);
  const existing = window.speechSynthesis.getVoices();
  if (existing.length > 0) return Promise.resolve(existing);

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener('voiceschanged', handleChange);
      resolve(window.speechSynthesis.getVoices());
    };
    const handleChange = () => finish();
    window.speechSynthesis.addEventListener('voiceschanged', handleChange);
    window.setTimeout(finish, timeoutMs);
  });
}

function localeDisplayName(locale: SpeechLocale): string {
  switch (locale) {
    case 'mr-IN':
      return 'Marathi (mr-IN)';
    case 'hi-IN':
      return 'Hindi (hi-IN)';
    default:
      return 'English (en-IN)';
  }
}

function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  locale: SpeechLocale,
): {
  voice: SpeechSynthesisVoice | undefined;
  effectiveLang: string;
  info: BrowserVoiceInfo;
} {
  if (voices.length === 0) {
    return {
      voice: undefined,
      effectiveLang: locale,
      info: {
        voiceName: 'Browser default',
        voiceLang: locale,
        matchType: 'none',
        notice: `No installed browser voices were reported for ${localeDisplayName(locale)}. Text reply is shown below.`,
      },
    };
  }

  const isFemaleLike = (name: string) =>
    FEMALE_NAME_HINTS.some((hint) => name.toLowerCase().includes(hint));

  const targetLower = locale.toLowerCase();
  const targetPrefix = targetLower.split('-')[0];

  const exactMatch = voices.filter((v) => v.lang.toLowerCase() === targetLower);
  const prefixMatch = voices.filter((v) => v.lang.toLowerCase().startsWith(targetPrefix));
  const hindiMatch =
    targetPrefix === 'mr'
      ? voices.filter((v) => v.lang.toLowerCase().startsWith('hi'))
      : [];
  const indianMatch = voices.filter((v) => v.lang.toLowerCase().includes('-in'));

  const pickFrom = (list: SpeechSynthesisVoice[]) =>
    list.find((v) => isFemaleLike(v.name)) ?? list[0];

  const exact = pickFrom(exactMatch);
  if (exact) {
    return {
      voice: exact,
      effectiveLang: exact.lang,
      info: {
        voiceName: exact.name,
        voiceLang: exact.lang,
        matchType: 'exact',
        notice: null,
      },
    };
  }

  const prefix = pickFrom(prefixMatch);
  if (prefix) {
    return {
      voice: prefix,
      effectiveLang: prefix.lang,
      info: {
        voiceName: prefix.name,
        voiceLang: prefix.lang,
        matchType: 'prefix',
        notice:
          locale === 'en-IN'
            ? `No Indian English (en-IN) voice found on this device. Using ${prefix.name} (${prefix.lang}).`
            : null,
      },
    };
  }

  const hindi = pickFrom(hindiMatch);
  if (hindi) {
    return {
      voice: hindi,
      effectiveLang: hindi.lang,
      info: {
        voiceName: hindi.name,
        voiceLang: hindi.lang,
        matchType: 'hindi-for-marathi',
        notice: `No Marathi (mr-IN) voice is installed on this browser. Reading Devanagari text with ${hindi.name} (${hindi.lang}) instead.`,
      },
    };
  }

  const indian = pickFrom(indianMatch);
  if (indian) {
    return {
      voice: indian,
      effectiveLang: indian.lang,
      info: {
        voiceName: indian.name,
        voiceLang: indian.lang,
        matchType: 'fallback',
        notice: `No ${localeDisplayName(locale)} voice is installed on this browser. Using ${indian.name} (${indian.lang}) — pronunciation may differ.`,
      },
    };
  }

  const fallback = voices.find((v) => v.default) ?? voices[0];
  return {
    voice: fallback,
    effectiveLang: fallback.lang || locale,
    info: {
      voiceName: fallback.name,
      voiceLang: fallback.lang || locale,
      matchType: 'fallback',
      notice: `No ${localeDisplayName(locale)} voice is installed on this browser. Using ${fallback.name} (${fallback.lang || 'default'}) — pronunciation may differ.`,
    },
  };
}

export function inspectBrowserVoiceSupport(): LocaleVoiceAvailability[] {
  const locales: Array<{ locale: SpeechLocale; label: string }> = [
    { locale: 'en-IN', label: 'English (en-IN)' },
    { locale: 'hi-IN', label: 'Hindi (hi-IN)' },
    { locale: 'mr-IN', label: 'Marathi (mr-IN)' },
  ];
  if (!isBrowserTTSAvailable()) {
    return locales.map((l) => ({
      locale: l.locale,
      label: l.label,
      available: false,
      matchType: 'none',
      voiceName: null,
      voiceLang: null,
      notice: 'SpeechSynthesis is not supported in this browser.',
    }));
  }
  const voices = window.speechSynthesis.getVoices();
  return locales.map((l) => {
    const picked = pickBestVoice(voices, l.locale);
    return {
      locale: l.locale,
      label: l.label,
      available: picked.info.matchType === 'exact' || picked.info.matchType === 'prefix',
      matchType: picked.info.matchType,
      voiceName: picked.voice?.name ?? null,
      voiceLang: picked.voice?.lang ?? null,
      notice: picked.info.notice,
    };
  });
}

export function stopBrowserTTS(): void {
  if (pulseInterval) {
    window.clearInterval(pulseInterval);
    pulseInterval = 0;
  }
  activeUtterance = null;
  if (!isBrowserTTSAvailable()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore restricted contexts
  }
}

function speakWithVoices(
  voices: SpeechSynthesisVoice[],
  options: {
    text: string;
    locale: SpeechLocale;
    speed?: number;
    volume?: number;
    onVoiceInfo?: (info: BrowserVoiceInfo) => void;
    onStart?: () => void;
    onAmplitude?: (level: number) => void;
    onEnd?: () => void;
  },
): boolean {
  try {
    // Chrome stalls speechSynthesis silently if previously paused
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }

    const utterance = new SpeechSynthesisUtterance(options.text);
    const { voice, effectiveLang, info } = pickBestVoice(voices, options.locale);
    options.onVoiceInfo?.(info);
    utterance.lang = effectiveLang;
    if (voice) utterance.voice = voice;
    utterance.rate = Math.min(1.4, Math.max(0.7, options.speed ?? 0.98));
    utterance.volume = Math.min(1, Math.max(0.1, options.volume ?? 0.95));
    utterance.pitch = 1.03;

    // Keep module reference so Chrome does not garbage-collect mid-utterance
    activeUtterance = utterance;

    const finish = () => {
      if (pulseInterval) {
        window.clearInterval(pulseInterval);
        pulseInterval = 0;
      }
      if (activeUtterance === utterance) activeUtterance = null;
      options.onAmplitude?.(0);
      options.onEnd?.();
    };

    utterance.onstart = () => {
      options.onStart?.();
      if (options.onAmplitude) {
        let phase = 0;
        pulseInterval = window.setInterval(() => {
          phase += 0.6;
          options.onAmplitude?.(0.32 + Math.abs(Math.sin(phase)) * 0.45);
        }, 120);
      }
    };
    utterance.onend = finish;
    utterance.onerror = finish;

    window.speechSynthesis.speak(utterance);
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
    return true;
  } catch {
    options.onEnd?.();
    return false;
  }
}

export function speakWithBrowserTTS(options: {
  text: string;
  locale: SpeechLocale;
  speed?: number;
  volume?: number;
  onVoiceInfo?: (info: BrowserVoiceInfo) => void;
  onStart?: () => void;
  onAmplitude?: (level: number) => void;
  onEnd?: () => void;
}): boolean {
  if (!isBrowserTTSAvailable()) {
    options.onVoiceInfo?.({
      voiceName: 'Unavailable',
      voiceLang: options.locale,
      matchType: 'none',
      notice: 'Speech output is not supported in this browser. Read the text response below.',
    });
    options.onEnd?.();
    return false;
  }
  warmUpVoices();
  stopBrowserTTS();

  const existing = window.speechSynthesis.getVoices();
  if (existing.length > 0) {
    return speakWithVoices(existing, options);
  }

  // Wait briefly for lazy Chrome voice list before speaking
  void waitForVoices(500).then((loaded) => {
    speakWithVoices(loaded, options);
  });
  return true;
}
