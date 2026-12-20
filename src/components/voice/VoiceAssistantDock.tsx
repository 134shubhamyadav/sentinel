import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Loader2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Play,
  Send,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useSentinel } from '../../context/SentinelContext';
import {
  isSpeechRecognitionAvailable,
  startSTTSession,
  stopActiveSTTSession,
  type STTSessionHandle,
} from '../../services/voiceService';
import { getLanguageLabel, getSpeechLocaleForLanguage } from '../../utils/format';

/**
 * Persistent, accessible Voice AI Dock available across all Sentinel screens.
 * Supports:
 * - Minimize / expand (hidden automatically on /assistant where full cockpit lives)
 * - Keyboard shortcut: Alt+V to toggle panel
 * - Zero-cost browser-native Web Speech STT & SpeechSynthesis TTS (no API keys, no audio uploads)
 * - Instant barge-in (tapping mic interrupts active TTS)
 * - Pause, resume, stop playback & transparent fallback voice notices
 * - Live captions (aria-live="polite") + manual text fallback
 */
export function VoiceAssistantDock() {
  const location = useLocation();
  const {
    messages,
    settings,
    sendAssistantMessage,
    assistantBusy,
    assistantError,
    isSpeaking,
    isSpeechPaused,
    speechAmplitude,
    voiceFallbackNotice,
    pauseSpeaking,
    resumeSpeaking,
    stopSpeaking,
    micMuted,
    setMicMuted,
    updateSettings,
  } = useSentinel();

  const [expanded, setExpanded] = useState(false);
  const [continuous, setContinuous] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [micAmp, setMicAmp] = useState(0);
  const [interimText, setInterimText] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const sttSupported = isSpeechRecognitionAvailable();
  const sttRef = useRef<STTSessionHandle | null>(null);
  const continuousRef = useRef(continuous);
  continuousRef.current = continuous;

  // Keyboard shortcut Alt+V to expand/collapse Voice Dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 'v' || e.key === 'V')) {
        e.preventDefault();
        setExpanded((prev) => !prev);
      } else if (e.key === 'Escape' && expanded) {
        setExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded]);

  const stopListening = useCallback(() => {
    sttRef.current?.stop();
    sttRef.current = null;
    stopActiveSTTSession();
    setIsListening(false);
    setMicAmp(0);
  }, []);

  const startListening = useCallback(async () => {
    if (micMuted) {
      setStatusError('Microphone is muted. Unmute to speak.');
      return;
    }
    // Barge-in: immediately interrupt active TTS playback
    if (isSpeaking) stopSpeaking();
    setStatusError(null);
    setInterimText('');

    const locale = getSpeechLocaleForLanguage(settings.language);
    const handle = await startSTTSession({
      locale,
      continuous: false,
      callbacks: {
        onStateChange: (active) => {
          setIsListening(active);
        },
        onInterim: (text) => setInterimText(text),
        onAmplitude: (level) => setMicAmp(level),
        onError: (msg) => {
          setIsListening(false);
          setMicAmp(0);
          setStatusError(msg);
        },
        onFinal: (finalText) => {
          setInterimText('');
          setIsListening(false);
          setMicAmp(0);
          void sendAssistantMessage(finalText, true);
        },
      },
    });
    sttRef.current = handle;
  }, [
    isSpeaking,
    micMuted,
    sendAssistantMessage,
    settings.language,
    stopSpeaking,
  ]);

  // Continuous turn re-arm after assistant finishes speaking (when enabled & unmuted)
  const prevSpeakingRef = useRef(false);
  useEffect(() => {
    const justFinishedSpeaking = prevSpeakingRef.current && !isSpeaking;
    prevSpeakingRef.current = isSpeaking;
    if (
      justFinishedSpeaking &&
      continuousRef.current &&
      expanded &&
      !micMuted &&
      !assistantBusy &&
      location.pathname !== '/assistant'
    ) {
      const timer = window.setTimeout(() => {
        void startListening();
      }, 450);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [assistantBusy, expanded, isSpeaking, location.pathname, micMuted, startListening]);

  // Stop mic stream cleanly when leaving or unmounting
  useEffect(() => () => stopListening(), [stopListening]);

  // Do not duplicate UI on the full-screen /assistant cockpit
  if (location.pathname === '/assistant') {
    return null;
  }

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || assistantBusy) return;
    if (isSpeaking) stopSpeaking();
    setDraft('');
    setStatusError(null);
    void sendAssistantMessage(cleaned, false);
  };

  const recentTurns = messages.slice(-2);
  const liveAmplitude = isListening ? micAmp : isSpeaking && !isSpeechPaused ? speechAmplitude : 0;
  const statusLabel = isListening
    ? 'Listening…'
    : assistantBusy
      ? 'Processing…'
      : isSpeaking
        ? isSpeechPaused
          ? 'Paused'
          : 'Speaking…'
        : micMuted
          ? 'Muted'
          : 'Ready';

  const barMultipliers = [0.4, 0.72, 1, 0.8, 0.52];

  return (
    <div className="fixed bottom-20 right-4 z-40 lg:bottom-6 lg:right-6">
      <AnimatePresence mode="wait">
        {!expanded ? (
          <motion.button
            key="dock-collapsed"
            type="button"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.16 }}
            onClick={() => setExpanded(true)}
            aria-label="Open Sentinel Voice Assistant (Alt+V)"
            title="Sentinel Voice Assistant (Alt+V)"
            className="flex h-12 items-center gap-2.5 rounded-full border border-[#00BAF2]/40 bg-[#0B1F33] px-4 text-xs font-semibold text-white shadow-[0_12px_30px_-10px_rgba(11,31,51,0.55)] transition-transform hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#00BAF2]/40"
          >
            {isListening ? (
              <Mic className="h-4 w-4 animate-pulse text-[#5CE1FF]" aria-hidden="true" />
            ) : isSpeaking ? (
              <Volume2 className="h-4 w-4 text-[#159B70]" aria-hidden="true" />
            ) : micMuted ? (
              <MicOff className="h-4 w-4 text-[#E8A23A]" aria-hidden="true" />
            ) : (
              <Mic className="h-4 w-4 text-[#00BAF2]" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">Sentinel Voice</span>
          </motion.button>
        ) : (
          <motion.section
            key="dock-expanded"
            role="region"
            aria-label="Sentinel Voice Assistant"
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="flex w-[340px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-[#102A43]/15 bg-white shadow-[0_24px_60px_-24px_rgba(11,31,51,0.45)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#0B1F33] px-4 py-3 text-white">
              <div className="min-w-0">
                <p className="text-xs font-bold tracking-tight">Sentinel Voice</p>
                <p className="text-[10px] text-slate-300" aria-live="polite">
                  {statusLabel} · {getLanguageLabel(settings.language)} · Browser voice
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Link
                  to="/assistant"
                  onClick={() => setExpanded(false)}
                  aria-label="Expand full Voice Cockpit"
                  title="Open full cockpit"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  aria-label="Minimize Voice Assistant"
                  title="Minimize (Esc)"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Waveform & Quick Controls */}
            <div className="flex items-center justify-between gap-3 border-b border-[#E4EBF2] bg-[#F4F8FC] px-4 py-3">
              <button
                type="button"
                disabled={assistantBusy}
                onClick={isListening ? stopListening : () => void startListening()}
                aria-label={isListening ? 'Stop listening' : 'Start speaking'}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00BAF2] ${
                  isListening
                    ? 'bg-[#DF4D54] text-white'
                    : micMuted
                      ? 'bg-[#E4EBF2] text-[#66788A]'
                      : 'bg-[#0B1F33] text-[#00BAF2] hover:bg-[#193b5c]'
                }`}
              >
                {assistantBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin text-white" aria-hidden="true" />
                ) : isListening ? (
                  <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                ) : micMuted ? (
                  <MicOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Mic className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              {/* Compact acoustic waveform */}
              <div className="flex h-8 flex-1 items-center justify-center gap-1" aria-hidden="true">
                {barMultipliers.map((mult, idx) => {
                  const scale =
                    isListening || isSpeaking
                      ? Math.max(0.24, Math.min(1, Math.max(0.32, liveAmplitude) * mult))
                      : 0.2;
                  return (
                    <motion.span
                      key={idx}
                      animate={{ scaleY: scale }}
                      transition={{ duration: 0.14 }}
                      className={`h-6 w-1 rounded-full ${
                        isSpeaking
                          ? 'bg-[#159B70]'
                          : isListening
                            ? 'bg-[#00BAF2]'
                            : 'bg-[#CBD5E1]'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const next = !micMuted;
                    setMicMuted(next);
                    if (next && isListening) stopListening();
                  }}
                  aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
                  title={micMuted ? 'Unmute mic' : 'Mute mic'}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border text-xs ${
                    micMuted
                      ? 'border-[#E8A23A] bg-[#E8A23A]/10 text-[#B45309]'
                      : 'border-[#E4EBF2] bg-white text-[#142C43]'
                  }`}
                >
                  {micMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isSpeaking) stopSpeaking();
                    void updateSettings({
                      voiceResponseEnabled: !settings.voiceResponseEnabled,
                    });
                  }}
                  aria-label={
                    settings.voiceResponseEnabled ? 'Mute voice replies' : 'Enable voice replies'
                  }
                  title={settings.voiceResponseEnabled ? 'Mute speaker' : 'Unmute speaker'}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4EBF2] bg-white text-[#142C43]"
                >
                  {settings.voiceResponseEnabled ? (
                    <Volume2 className="h-3.5 w-3.5 text-[#0095C4]" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 text-[#66788A]" />
                  )}
                </button>
              </div>
            </div>

            {/* Live Transcript Captions */}
            <div
              className="clean-scroll max-h-48 space-y-2.5 overflow-y-auto px-4 py-3 text-xs"
              aria-live="polite"
            >
              {recentTurns.length === 0 && !interimText && (
                <p className="text-center leading-relaxed text-[#66788A]">
                  Ask things like “Show suspicious transactions”, “Aaj kitne transactions hue?”, or “Open transaction history”.
                </p>
              )}

              {recentTurns.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl px-3 py-2 leading-relaxed ${
                    m.role === 'user'
                      ? 'ml-6 bg-[#0B1F33] text-white'
                      : 'mr-4 border border-[#E4EBF2] bg-[#F4F8FC] text-[#142C43]'
                  }`}
                >
                  {m.text}
                </div>
              ))}

              {interimText && (
                <p className="rounded-xl border border-dashed border-[#00BAF2]/50 bg-[#00BAF2]/5 px-3 py-1.5 italic text-[#007CA3]">
                  {interimText}
                </p>
              )}

              {!sttSupported && (
                <p className="rounded-xl border border-[#E8A23A]/35 bg-[#E8A23A]/10 px-3 py-1.5 text-[11px] text-[#92400E]">
                  Voice input requires Chrome or Edge. You can still type commands below.
                </p>
              )}

              {voiceFallbackNotice && (
                <p
                  role="status"
                  className="rounded-xl border border-[#E8A23A]/40 bg-[#E8A23A]/10 px-3 py-1.5 text-[11px] text-[#92400E]"
                >
                  {voiceFallbackNotice}
                </p>
              )}

              {(statusError || assistantError) && (
                <p role="alert" className="text-[11px] font-medium text-[#DF4D54]">
                  {statusError || assistantError}
                </p>
              )}
            </div>

            {/* Controls bar */}
            <div className="flex items-center justify-between border-t border-[#E4EBF2] bg-[#F4F8FC]/60 px-4 py-2 text-[11px]">
              <label className="flex cursor-pointer items-center gap-1.5 font-medium text-[#142C43]">
                <input
                  type="checkbox"
                  checked={continuous}
                  onChange={(e) => setContinuous(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#00BAF2]"
                />
                <span>Continuous mode</span>
              </label>

              {isSpeaking ? (
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={isSpeechPaused ? resumeSpeaking : pauseSpeaking}
                    className="inline-flex items-center gap-1 font-semibold text-[#102A43]"
                  >
                    {isSpeechPaused ? (
                      <>
                        <Play className="h-2.5 w-2.5 fill-current" />
                        Resume
                      </>
                    ) : (
                      <>
                        <Pause className="h-2.5 w-2.5 fill-current" />
                        Pause
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={stopSpeaking}
                    className="inline-flex items-center gap-1 font-semibold text-[#DF4D54]"
                  >
                    <Square className="h-2.5 w-2.5 fill-current" />
                    Stop
                  </button>
                </div>
              ) : (
                <Link
                  to="/assistant"
                  onClick={() => setExpanded(false)}
                  className="inline-flex items-center gap-0.5 font-semibold text-[#0095C4] hover:underline"
                >
                  Full view <ArrowUpRight className="h-3 w-3" />
                </Link>
              )}
            </div>

            {/* Manual text fallback */}
            <form onSubmit={handleTextSubmit} className="flex items-center gap-2 border-t border-[#E4EBF2] p-2.5">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={assistantBusy}
                placeholder="Or type a command…"
                aria-label="Type message to Sentinel Voice"
                className="h-9 flex-1 rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 text-xs text-[#142C43] focus:border-[#00BAF2] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={!draft.trim() || assistantBusy}
                aria-label="Send message"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0B1F33] text-white disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
