import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  Globe,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Send,
  ShieldAlert,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { VoiceOrb, type VoiceOrbState } from '../components/graphics/VoiceOrb';
import { RiskLabel } from '../components/RiskLabel';
import { RiskMeter } from '../components/RiskMeter';
import { SentinelShieldMark } from '../components/SentinelLogo';
import { useSentinel } from '../context/SentinelContext';
import { READY_DEMO_SCENARIOS } from '../data/demoScenarios';
import { UI_STRINGS } from '../data/uiStrings';
import {
  isSpeechRecognitionAvailable,
  SENTINEL_VOICES,
  startSTTSession,
  stopActiveSTTSession,
  type STTSessionHandle,
} from '../services/voiceService';
import type { PendingComplaintDraft } from '../types';
import { formatINR, getLanguageLabel, getSpeechLocaleForLanguage } from '../utils/format';

function ComplaintDraftCard({
  draft,
  onConfirm,
  onCancel,
}: {
  draft: PendingComplaintDraft;
  onConfirm: (override: {
    category: string;
    description: string;
    amount: number | null;
    transactionId: string;
    recipient: string;
  }) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [amount, setAmount] = useState(draft.amount ? String(draft.amount) : '');
  const [txId, setTxId] = useState(draft.transactionId);
  const [recipient, setRecipient] = useState(draft.recipient);
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const numericAmount = amount.trim() ? Number(amount) : null;
      await onConfirm({
        category: draft.category,
        description: draft.description,
        amount:
          numericAmount && Number.isFinite(numericAmount) && numericAmount > 0
            ? numericAmount
            : null,
        transactionId: txId.trim(),
        recipient: recipient.trim() || 'Reported Merchant / Payee',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleConfirm(e)}
      className="mt-3 space-y-3 rounded-xl border border-[#E4EBF2] bg-white p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold text-[#0095C4]">
            Complaint summary · Confirm to save
          </p>
          <p className="mt-0.5 text-sm font-semibold text-[#102A43]">{draft.category}</p>
        </div>
        <ClipboardList className="h-4 w-4 text-[#0095C4]" aria-hidden="true" />
      </div>

      <p className="text-xs leading-relaxed text-[#66788A]">{draft.description}</p>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div>
          <label className="block text-[11px] font-medium text-[#66788A]">Amount (₹)</label>
          <input
            type="number"
            min={0}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="e.g. 5000"
            className="mt-1 h-9 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-2.5 font-mono text-xs text-[#142C43] tabular-nums focus:border-[#00BAF2] focus:bg-white focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#66788A]">Transaction ID</label>
          <input
            type="text"
            value={txId}
            onChange={(e) => setTxId(e.target.value)}
            placeholder="Optional UTR / TXN"
            className="mt-1 h-9 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-2.5 font-mono text-xs text-[#142C43] focus:border-[#00BAF2] focus:bg-white focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#66788A]">Payee / caller</label>
          <input
            type="text"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder="Optional name / UPI"
            className="mt-1 h-9 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-2.5 text-xs text-[#142C43] focus:border-[#00BAF2] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <p className="rounded-lg bg-[#DF4D54]/8 px-3 py-2 text-[11px] leading-relaxed text-[#A3222A]">
        For unauthorized fraud, contact your bank immediately and call{' '}
        <strong className="font-mono">1930</strong> (National Cybercrime Helpline).
      </p>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="h-8 rounded-lg border border-[#E4EBF2] bg-white px-3 text-xs font-medium text-[#66788A] hover:bg-[#F4F8FC]"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="h-8 rounded-lg bg-[#102A43] px-3.5 text-xs font-semibold text-white hover:bg-[#193b5c] disabled:opacity-50"
        >
          {submitting ? 'Saving…' : 'Confirm & Register'}
        </button>
      </div>
    </form>
  );
}

export function AssistantPage() {
  const {
    messages,
    activeRiskAnalysis,
    settings,
    sendAssistantMessage,
    assistantBusy,
    assistantError,
    clearAssistantError,
    confirmComplaintDraft,
    cancelComplaintDraft,
    isSpeaking,
    isSpeechPaused,
    speechAmplitude,
    activeBrowserVoice,
    voiceFallbackNotice,
    clearVoiceFallbackNotice,
    speakText,
    pauseSpeaking,
    resumeSpeaking,
    stopSpeaking,
    micMuted,
    setMicMuted,
    pendingAssistantPrompt,
    clearPendingPrompt,
    clearMyChat,
  } = useSentinel();
  const t = UI_STRINGS[settings.language] ?? UI_STRINGS.english;

  const [input, setInput] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [continuousMode, setContinuousMode] = useState(false);
  const [micAmplitude, setMicAmplitude] = useState(0);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const sttSessionRef = useRef<STTSessionHandle | null>(null);
  const continuousRef = useRef(continuousMode);
  continuousRef.current = continuousMode;
  const endRef = useRef<HTMLDivElement | null>(null);
  const voiceSupported = isSpeechRecognitionAvailable();

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, assistantBusy]);

  const stopListening = useCallback(() => {
    sttSessionRef.current?.stop();
    sttSessionRef.current = null;
    stopActiveSTTSession();
    setMicAmplitude(0);
    setInterimTranscript('');
    setIsListening(false);
  }, []);

  const startListening = useCallback(async () => {
    if (micMuted) {
      setVoiceMessage('Microphone is muted. Unmute the microphone to speak.');
      return;
    }
    // Allow immediate barge-in interruption when Sentinel is speaking
    if (isSpeaking) {
      stopSpeaking();
    }
    setVoiceMessage(null);
    setInterimTranscript('');

    const locale = getSpeechLocaleForLanguage(settings.language);
    const handle = await startSTTSession({
      locale,
      continuous: false,
      callbacks: {
        onStateChange: (active) => {
          setIsListening(active);
        },
        onInterim: (text) => {
          setInterimTranscript(text);
        },
        onAmplitude: (level) => setMicAmplitude(level),
        onError: (msg) => {
          setMicAmplitude(0);
          setInterimTranscript('');
          setIsListening(false);
          setVoiceMessage(msg);
        },
        onFinal: (transcript) => {
          setMicAmplitude(0);
          setInterimTranscript('');
          setIsListening(false);
          setInput('');
          void sendAssistantMessage(transcript, true);
        },
      },
    });
    sttSessionRef.current = handle;
  }, [
    isSpeaking,
    micMuted,
    sendAssistantMessage,
    settings.language,
    stopSpeaking,
  ]);

  // Continuous turn re-arm after assistant finishes speaking when enabled & unmuted
  const wasSpeakingRef = useRef(false);
  useEffect(() => {
    const finishedSpeaking = wasSpeakingRef.current && !isSpeaking;
    wasSpeakingRef.current = isSpeaking;
    if (finishedSpeaking && continuousRef.current && !micMuted && !assistantBusy) {
      const timer = window.setTimeout(() => {
        void startListening();
      }, 450);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [assistantBusy, isSpeaking, micMuted, startListening]);

  useEffect(() => {
    if (!pendingAssistantPrompt) return;
    const { text, autoVoice } = pendingAssistantPrompt;
    clearPendingPrompt();
    if (text.trim()) {
      void sendAssistantMessage(text.trim(), false);
    } else if (autoVoice) {
      void startListening();
    }
  }, [clearPendingPrompt, pendingAssistantPrompt, sendAssistantMessage, startListening]);

  useEffect(() => () => stopListening(), [stopListening]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = input.trim();
    if (!cleaned || assistantBusy) return;
    if (isSpeaking) stopSpeaking();
    setInput('');
    setVoiceMessage(null);
    clearAssistantError();
    void sendAssistantMessage(cleaned, false);
  };

  const handleOrbClick = () => {
    if (isSpeaking) {
      stopSpeaking();
      void startListening();
    } else if (isListening) {
      stopListening();
    } else if (!assistantBusy) {
      void startListening();
    }
  };

  const orbState: VoiceOrbState = voiceMessage && !isListening && !isSpeaking
    ? 'error'
    : assistantBusy
      ? 'processing'
      : isListening
        ? 'listening'
        : isSpeaking
          ? 'speaking'
          : 'idle';

  const orbAmplitude = isListening ? micAmplitude : isSpeaking && !isSpeechPaused ? speechAmplitude : 0;
  const activeVoiceName =
    activeBrowserVoice?.voiceName ||
    SENTINEL_VOICES.find((v) => v.id === settings.voiceId)?.name ||
    'Browser Default';

  const latestPanelRisk =
    activeRiskAnalysis ??
    [...messages].reverse().find((m) => m.riskAnalysis)?.riskAnalysis ??
    null;

  const orbLabel =
    orbState === 'error'
      ? t.assistantErrorLabel
      : orbState === 'processing'
        ? t.assistantProcessingLabel
        : orbState === 'listening'
          ? t.assistantListeningLabel
          : orbState === 'speaking'
            ? isSpeechPaused
              ? 'Voice paused'
              : t.assistantSpeakingLabel
            : t.assistantIdleLabel;

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-[#102A43]">
            Sentinel Assistant
          </h1>
          <p className="mt-0.5 text-sm text-[#66788A]">
            {activeVoiceName} · {t.assistantSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSpeaking && (
            <>
              <button
                type="button"
                onClick={isSpeechPaused ? resumeSpeaking : pauseSpeaking}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4EBF2] bg-white px-3 text-xs font-semibold text-[#102A43] hover:border-[#00BAF2]"
              >
                {isSpeechPaused ? (
                  <>
                    <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                    Resume voice
                  </>
                ) : (
                  <>
                    <Pause className="h-3 w-3 fill-current" aria-hidden="true" />
                    Pause voice
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={stopSpeaking}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DF4D54]/40 bg-[#DF4D54]/10 px-3 text-xs font-semibold text-[#DF4D54]"
              >
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                {t.stopSpeaking}
              </button>
            </>
          )}
          <Link
            to="/settings"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4EBF2] bg-white px-3 text-xs font-medium text-[#142C43] transition-colors hover:border-[#00BAF2] hover:text-[#0095C4]"
          >
            <Globe className="h-3.5 w-3.5 text-[#0095C4]" aria-hidden="true" />
            <span>{getLanguageLabel(settings.language)}</span>
            <span className="text-[#66788A]">· {t.manageInSettings}</span>
          </Link>
        </div>
      </div>

      {/* Main Conversational Cockpit */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <section className="flex min-h-[620px] flex-col overflow-hidden rounded-2xl border border-[#102A43]/12 bg-white shadow-[0_18px_45px_-28px_rgba(11,31,51,0.35)] xl:col-span-8">
          {/* Dark Obsidian Voice Cockpit Stage */}
          <div className="relative overflow-hidden border-b border-white/10 bg-[#0B1F33] px-6 py-8 text-white">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(0,186,242,0.18),transparent_58%)]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:linear-gradient(to_right,#fff_1px,transparent_1px),linear-gradient(to_bottom,#fff_1px,transparent_1px)] [background-size:48px_48px]"
            />

            <div className="relative z-10 flex flex-col items-center justify-center">
              <VoiceOrb
                state={orbState}
                amplitude={orbAmplitude}
                size="md"
                darkSurface
                labelOverride={orbLabel}
                onClick={handleOrbClick}
                ariaLabel={
                  isListening
                    ? 'Stop listening'
                    : isSpeaking
                      ? 'Interrupt and speak'
                      : 'Tap to speak with Sentinel'
                }
              />

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-300">
                <span>
                  {isListening
                    ? 'Listening…'
                    : assistantBusy
                      ? 'Processing…'
                      : isSpeaking
                        ? isSpeechPaused
                          ? 'Paused · Browser voice (zero-cost, on-device)'
                          : `Speaking · ${activeBrowserVoice?.voiceName || 'Browser voice (zero-cost, on-device)'}`
                        : 'Ready · Browser voice (zero-cost, on-device)'}
                </span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="font-mono text-[#7CE3FF]">
                  {getSpeechLocaleForLanguage(settings.language)}
                </span>
                {messages.length > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <button
                      type="button"
                      onClick={() => void clearMyChat()}
                      className="font-medium text-slate-300 transition-colors hover:text-[#DF4D54]"
                    >
                      {t.clearChat}
                    </button>
                  </>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-[11px]">
                <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-slate-200">
                  <input
                    type="checkbox"
                    checked={continuousMode}
                    onChange={(e) => setContinuousMode(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#00BAF2]"
                  />
                  <span>Continuous hands-free</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const next = !micMuted;
                    setMicMuted(next);
                    if (next && isListening) stopListening();
                  }}
                  aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium transition-colors ${
                    micMuted
                      ? 'border-[#E8A23A]/60 bg-[#E8A23A]/15 text-[#FCD34D]'
                      : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {micMuted ? <MicOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Mic className="h-3.5 w-3.5" aria-hidden="true" />}
                  <span>{micMuted ? 'Mic muted' : 'Mic active'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Ready-to-run Scenario Strip */}
          {messages.length === 0 && (
            <div className="border-b border-[#E4EBF2] bg-[#F4F8FC]/60 px-5 py-4">
              <p className="text-xs font-semibold text-[#102A43]">{t.tryScenariosTitle}</p>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {READY_DEMO_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    disabled={assistantBusy}
                    onClick={() => void sendAssistantMessage(sc.prompt, false)}
                    className="group rounded-xl border border-[#E4EBF2] bg-white px-3.5 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-[#00BAF2] hover:shadow-sm disabled:opacity-50"
                  >
                    <p className="text-xs font-semibold text-[#102A43] group-hover:text-[#007CA3]">
                      {sc.label}{' '}
                      <span className="font-normal text-[#66788A]">· {sc.shortTag}</span>
                    </p>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[#66788A]">
                      {sc.prompt}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Transcript */}
          <div className="clean-scroll max-h-[420px] flex-1 space-y-5 overflow-y-auto px-5 py-5">
            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end animate-fade-in">
                    <div className="max-w-[82%]">
                      <div className="rounded-2xl rounded-tr-sm bg-[#102A43] px-4 py-3 text-sm leading-relaxed text-white">
                        {msg.text}
                      </div>
                      <p className="mt-1 text-right font-mono text-[10px] text-[#66788A] tabular-nums">
                        {msg.viaVoice ? 'Voice · ' : ''}
                        {msg.timestamp}
                      </p>
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex items-start gap-3 animate-fade-in">
                  <div className="mt-0.5 shrink-0">
                    <SentinelShieldMark size={26} />
                  </div>
                  <div className="min-w-0 max-w-[90%] flex-1">
                    <div className="rounded-2xl rounded-tl-sm border border-[#E4EBF2] bg-[#F4F8FC] px-4 py-3 text-sm leading-relaxed text-[#142C43]">
                      {msg.text}
                    </div>

                    {msg.riskAnalysis && (
                      <div
                        className={`mt-2.5 rounded-xl border px-4 py-3.5 ${
                          msg.riskAnalysis.category === 'High'
                            ? 'border-[#DF4D54]/30 bg-[#DF4D54]/5'
                            : msg.riskAnalysis.category === 'Medium'
                              ? 'border-[#E8A23A]/35 bg-[#E8A23A]/6'
                              : 'border-[#159B70]/30 bg-[#159B70]/5'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <RiskLabel
                            category={msg.riskAnalysis.category}
                            score={msg.riskAnalysis.score}
                          />
                          {typeof msg.riskAnalysis.amount === 'number' && (
                            <span className="font-mono text-[11px] text-[#66788A] tabular-nums">
                              {formatINR(msg.riskAnalysis.amount)}
                            </span>
                          )}
                        </div>
                        <ul className="mt-2.5 space-y-1 text-xs text-[#142C43]">
                          {msg.riskAnalysis.reasons.map((r, i) => (
                            <li key={i}>• {r}</li>
                          ))}
                        </ul>
                        <p className="mt-2.5 border-t border-[#E4EBF2] pt-2 text-xs leading-relaxed text-[#142C43]">
                          <strong className="font-semibold">Next step: </strong>
                          {msg.riskAnalysis.recommendation}
                        </p>
                        {msg.riskAnalysis.engineSource && (
                          <p className="mt-1.5 text-[10px] font-medium text-[#66788A]">
                            Engine:{' '}
                            <span className="font-mono text-[#102A43]">
                              {msg.riskAnalysis.engineSource}
                            </span>
                          </p>
                        )}
                      </div>
                    )}

                    {msg.complaintDraft && (
                      <ComplaintDraftCard
                        draft={msg.complaintDraft}
                        onConfirm={(override) => confirmComplaintDraft(msg.id, override)}
                        onCancel={() => cancelComplaintDraft(msg.id)}
                      />
                    )}

                    {msg.complaintRef && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#00BAF2]/35 bg-[#00BAF2]/6 px-4 py-2.5">
                        <span className="font-mono text-xs font-bold text-[#102A43] tabular-nums">
                          {msg.complaintRef} · Saved
                        </span>
                        <Link
                          to="/complaints"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0095C4] hover:underline"
                        >
                          Open Tracker <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    )}

                    <div className="mt-1.5 flex items-center gap-3 text-[11px] text-[#66788A]">
                      <span className="font-mono tabular-nums">Sentinel · {msg.timestamp}</span>
                      <button
                        type="button"
                        onClick={() =>
                          speakText(msg.spokenText || msg.text, {
                            language: msg.language ?? settings.language,
                            tone: msg.tone ?? 'friendly',
                          })
                        }
                        className="inline-flex items-center gap-1 font-medium text-[#66788A] hover:text-[#0095C4]"
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {t.playVoice}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {assistantBusy && (
              <div className="flex items-center gap-2.5 text-xs font-medium text-[#66788A]">
                <Loader2 className="h-4 w-4 animate-spin text-[#00BAF2]" aria-hidden="true" />
                <span>{t.assistantProcessingLabel}</span>
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Input Dock */}
          <form onSubmit={handleSubmit} className="border-t border-[#E4EBF2] bg-white px-5 py-4">
            {!voiceSupported && (
              <p
                role="status"
                className="mb-2 rounded-lg border border-[#E8A23A]/40 bg-[#E8A23A]/10 px-3 py-2 text-xs text-[#92400E]"
              >
                Speech recognition (Web Speech API) is not supported in this browser. Use Chrome or Edge for voice input, or type your message below.
              </p>
            )}
            {voiceFallbackNotice && (
              <div
                role="status"
                className="mb-2 flex items-start justify-between gap-2 rounded-lg border border-[#E8A23A]/45 bg-[#E8A23A]/10 px-3 py-2 text-xs text-[#92400E]"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{voiceFallbackNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={clearVoiceFallbackNotice}
                  aria-label="Dismiss voice notice"
                  className="shrink-0 rounded p-0.5 hover:bg-[#E8A23A]/20"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
            {assistantError && (
              <p className="mb-2 text-xs font-medium text-[#DF4D54]" role="alert">
                {assistantError}
              </p>
            )}
            {voiceMessage && (
              <p className="mb-2 text-xs text-[#B45309]" role="alert">
                {voiceMessage}
              </p>
            )}
            {interimTranscript && (
              <p
                className="mb-2 rounded-lg border border-dashed border-[#00BAF2]/50 bg-[#00BAF2]/6 px-3 py-1.5 text-xs italic text-[#007CA3]"
                aria-live="polite"
              >
                {interimTranscript}
              </p>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={assistantBusy}
                onClick={isListening ? stopListening : () => void startListening()}
                aria-label={isListening ? 'Stop listening' : micMuted ? 'Microphone muted' : 'Speak to Sentinel'}
                title={
                  micMuted
                    ? 'Microphone muted — unmute above to speak'
                    : voiceSupported
                      ? `Speak in ${getLanguageLabel(settings.language)}`
                      : 'Voice recognition unavailable in this browser'
                }
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  isListening
                    ? 'border-[#DF4D54] bg-[#DF4D54] text-white'
                    : micMuted
                      ? 'border-[#E8A23A] bg-[#E8A23A]/10 text-[#B45309]'
                      : 'border-[#E4EBF2] bg-[#F4F8FC] text-[#102A43] hover:border-[#00BAF2] hover:bg-[#00BAF2]/10 hover:text-[#0095C4]'
                }`}
              >
                {isListening || micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>

              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={assistantBusy}
                placeholder={t.assistantPlaceholder}
                aria-label="Message Sentinel Assistant"
                className="h-11 flex-1 rounded-xl border border-[#E4EBF2] bg-[#F4F8FC] px-4 text-sm text-[#142C43] placeholder:text-[#66788A] focus:border-[#00BAF2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00BAF2]/20"
              />

              <button
                type="submit"
                disabled={!input.trim() || assistantBusy}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#0B1F33] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#193b5c] disabled:cursor-not-allowed disabled:bg-[#E4EBF2] disabled:text-[#66788A] whitespace-nowrap shrink-0"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{t.send}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Side Risk Intelligence Panel */}
        <aside className="space-y-4 xl:col-span-4">
          <div className="rounded-2xl border border-[#E4EBF2] bg-white p-5">
            <h2 className="text-sm font-semibold text-[#102A43]">{t.riskIntelligenceTitle}</h2>
            <p className="mt-0.5 text-xs text-[#66788A]">{t.riskIntelligenceSub}</p>

            {!latestPanelRisk ? (
              <div className="mt-5 rounded-xl border border-dashed border-[#E4EBF2] bg-[#F4F8FC] px-4 py-10 text-center">
                <ShieldAlert className="mx-auto h-6 w-6 text-[#66788A]" aria-hidden="true" />
                <p className="mt-2 text-xs font-semibold text-[#142C43]">{t.waitingTitle}</p>
                <p className="mt-1 text-xs leading-relaxed text-[#66788A]">{t.waitingBody}</p>
              </div>
            ) : (
              <div className="mt-5 space-y-5">
                <RiskMeter score={latestPanelRisk.score} category={latestPanelRisk.category} />

                <div className="border-t border-[#E4EBF2] pt-4">
                  <p className="text-xs font-semibold text-[#102A43]">
                    {latestPanelRisk.headline}
                  </p>
                  {latestPanelRisk.isSimulated && (
                    <p className="mt-1 text-[11px] font-medium text-[#B45309]">
                      Demo Mode context included
                    </p>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-[#102A43]">Indicators</h3>
                  <ul className="mt-2 space-y-2">
                    {latestPanelRisk.reasons.map((reason, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs leading-relaxed text-[#142C43]">
                        <AlertTriangle
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            latestPanelRisk.category === 'High'
                              ? 'text-[#DF4D54]'
                              : latestPanelRisk.category === 'Medium'
                                ? 'text-[#E8A23A]'
                                : 'text-[#159B70]'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg bg-[#F4F8FC] p-3.5">
                  <p className="text-[11px] font-semibold text-[#66788A]">{t.recommendedAction}</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#142C43]">
                    {latestPanelRisk.recommendation}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#E4EBF2] bg-white p-5">
            <p className="text-xs font-semibold text-[#102A43]">Quick demo launchers</p>
            <div className="mt-3 space-y-1.5">
              {READY_DEMO_SCENARIOS.slice(0, 4).map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  disabled={assistantBusy}
                  onClick={() => void sendAssistantMessage(sc.prompt, false)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#142C43] transition-colors hover:bg-[#F4F8FC] disabled:opacity-50"
                >
                  <span className="truncate font-medium">{sc.label}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#0095C4]" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
