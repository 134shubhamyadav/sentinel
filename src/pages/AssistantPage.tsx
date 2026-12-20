import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ClipboardList,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  Square,
  Volume2,
} from 'lucide-react';
import { RiskLabel } from '../components/RiskLabel';
import { RiskMeter } from '../components/RiskMeter';
import { SentinelLogo } from '../components/SentinelLogo';
import { useSentinel } from '../context/SentinelContext';
import { JUDGE_DEMO_SCENARIOS } from '../data/testCases';
import {
  getSpeechRecognitionCtor,
  isSpeechRecognitionAvailable,
  type BrowserSpeechRecognition,
} from '../services/voiceService';
import type { AppLanguage, PendingComplaintDraft } from '../types';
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
    transactionId: string | null;
    recipient: string;
  }) => void;
  onCancel: () => void;
}) {
  const [amount, setAmount] = useState(draft.amount ? String(draft.amount) : '');
  const [txId, setTxId] = useState(draft.transactionId ?? '');
  const [recipient, setRecipient] = useState(
    draft.recipient === 'To be confirmed / Reported via Assistant' ? '' : draft.recipient,
  );

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = amount.trim() ? Number(amount) : null;
    onConfirm({
      category: draft.category,
      description: draft.description,
      amount: numericAmount && Number.isFinite(numericAmount) && numericAmount > 0 ? numericAmount : null,
      transactionId: txId.trim() || null,
      recipient: recipient.trim() || 'Reported Merchant / Payee',
    });
  };

  return (
    <form
      onSubmit={handleConfirm}
      className="mt-2.5 space-y-3 rounded-lg border border-[#E5EAF0] bg-white p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0099CC]">
            Complaint Summary · Confirm to Register
          </p>
          <p className="mt-0.5 text-sm font-semibold text-[#102A43]">{draft.category}</p>
        </div>
        <ClipboardList className="h-4 w-4 text-[#0099CC]" aria-hidden="true" />
      </div>

      <p className="text-xs leading-relaxed text-[#64748B]">{draft.description}</p>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div>
          <label className="block text-[11px] font-medium text-[#64748B]">Amount (₹)</label>
          <input
            type="number"
            min={0}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="e.g. 5000"
            className="mt-1 h-8 w-full rounded-md border border-[#E5EAF0] bg-[#F5F8FC] px-2.5 font-mono text-xs text-[#172B4D] tabular-nums focus:border-[#00BAF2] focus:bg-white focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#64748B]">
            Transaction ID (optional)
          </label>
          <input
            type="text"
            value={txId}
            onChange={(e) => setTxId(e.target.value)}
            placeholder="e.g. TXN904218"
            className="mt-1 h-8 w-full rounded-md border border-[#E5EAF0] bg-[#F5F8FC] px-2.5 font-mono text-xs text-[#172B4D] focus:border-[#00BAF2] focus:bg-white focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-[#64748B]">
            Payee / sender (optional)
          </label>
          <input
            type="text"
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder="e.g. Unknown Merchant"
            className="mt-1 h-8 w-full rounded-md border border-[#E5EAF0] bg-[#F5F8FC] px-2.5 text-xs text-[#172B4D] focus:border-[#00BAF2] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {draft.category === 'Unauthorized Transaction' && (
        <p className="rounded-md bg-[#E5484D]/8 px-3 py-2 text-[11px] leading-relaxed text-[#B91C1C]">
          Unauthorized transaction guidance: contact your bank immediately and dial national cybercrime helpline <strong className="font-mono">1930</strong>.
        </p>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-[#E5EAF0] bg-white px-3 py-1.5 text-xs font-medium text-[#64748B] hover:bg-[#F5F8FC] hover:text-[#172B4D]"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="rounded-lg bg-[#102A43] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#193b5c]"
        >
          Confirm &amp; Register
        </button>
      </div>
    </form>
  );
}

const LANGUAGES: AppLanguage[] = ['hinglish', 'hindi', 'marathi', 'english'];

export function AssistantPage() {
  const {
    messages,
    activeRiskAnalysis,
    settings,
    setLanguage,
    sendAssistantMessage,
    confirmComplaintDraft,
    cancelComplaintDraft,
    isSpeaking,
    speakText,
    stopSpeaking,
    pendingAssistantPrompt,
    clearPendingPrompt,
    clearChat,
  } = useSentinel();

  const [input, setInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const [demoMenuOpen, setDemoMenuOpen] = useState(false);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const voiceSupported = isSpeechRecognitionAvailable();

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(() => {
    setVoiceMessage(null);
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceMessage(
        'Speech recognition is not available in this browser. Text input works fully across Hindi, Hinglish, Marathi, and English.',
      );
      return;
    }

    try {
      const locale = getSpeechLocaleForLanguage(settings.language);
      const recognition = new Ctor();
      recognition.lang = locale;
      recognition.continuous = false;
      recognition.interimResults = true;

      let capturedTranscript = '';

      recognition.onresult = (event) => {
        const last = event.results[event.results.length - 1];
        if (!last) return;
        const transcript = last[0]?.transcript?.trim() ?? '';
        capturedTranscript = transcript;
        setInput(transcript);

        if (last.isFinal && transcript) {
          setIsListening(false);
          setInput('');
          sendAssistantMessage(transcript, true);
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceMessage(
            'Microphone permission was denied. Allow mic access in your browser or continue using text input.',
          );
        } else if (event.error === 'no-speech') {
          setVoiceMessage('No speech was detected. Please tap the mic again or type your message.');
        } else if (event.error === 'language-not-supported') {
          setVoiceMessage(
            `${getLanguageLabel(settings.language)} voice locale (${locale}) is not supported on this device. Switch language or use text input.`,
          );
        } else {
          setVoiceMessage('Voice recognition ended unexpectedly. You can continue via text input.');
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        if (!capturedTranscript) {
          // Do not pretend speech recognition captured anything
        }
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceMessage('Could not start microphone input. Text fallback is ready below.');
    }
  }, [sendAssistantMessage, settings.language]);

  useEffect(() => {
    if (!pendingAssistantPrompt) return;
    const { text, autoVoice } = pendingAssistantPrompt;
    clearPendingPrompt();
    if (text.trim()) {
      sendAssistantMessage(text.trim(), false);
    } else if (autoVoice) {
      startListening();
    }
  }, [clearPendingPrompt, pendingAssistantPrompt, sendAssistantMessage, startListening]);

  useEffect(() => () => stopListening(), [stopListening]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = input.trim();
    if (!cleaned) return;
    setInput('');
    setVoiceMessage(null);
    sendAssistantMessage(cleaned, false);
  };

  const latestPanelRisk =
    activeRiskAnalysis ??
    [...messages].reverse().find((m) => m.riskAnalysis)?.riskAnalysis ??
    null;

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Page Title & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#102A43]">
            Sentinel Assistant
          </h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            Scam hone se pehle bolke pucho. Hone ke baad bolke complaint karo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <button
              type="button"
              onClick={() => setDemoMenuOpen((prev) => !prev)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5EAF0] bg-white px-3 text-xs font-semibold text-[#172B4D] transition-colors hover:border-[#00BAF2]"
            >
              <span>Load Demo Scenario</span>
              <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
            </button>
            {demoMenuOpen && (
              <div className="absolute right-0 z-20 mt-2 w-80 overflow-hidden rounded-xl border border-[#E5EAF0] bg-white shadow-lg">
                <div className="divide-y divide-[#E5EAF0]">
                  {JUDGE_DEMO_SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => {
                        setDemoMenuOpen(false);
                        sendAssistantMessage(sc.prompt, false);
                      }}
                      className="block w-full px-4 py-3 text-left transition-colors hover:bg-[#F5F8FC]"
                    >
                      <p className="text-xs font-semibold text-[#102A43]">
                        {sc.number}. {sc.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#64748B]">{sc.prompt}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {isSpeaking && (
            <button
              type="button"
              onClick={stopSpeaking}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E5484D]/40 bg-[#E5484D]/10 px-3 text-xs font-semibold text-[#E5484D] hover:bg-[#E5484D]/15"
            >
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              Stop speaking
            </button>
          )}
        </div>
      </div>

      {/* Main Split: Conversation + Live Risk Analysis Panel */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        {/* Conversation Panel */}
        <section className="flex min-h-[560px] flex-col overflow-hidden rounded-xl border border-[#E5EAF0] bg-white xl:col-span-8 xl:h-[calc(100vh-210px)] xl:min-h-[580px]">
          {/* Language bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF0] px-5 py-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#64748B]">Language:</span>
              <div className="flex items-center gap-1 rounded-lg bg-[#F5F8FC] p-0.5" role="group" aria-label="Assistant language">
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      settings.language === lang
                        ? 'bg-white text-[#102A43] shadow-xs'
                        : 'text-[#64748B] hover:text-[#172B4D]'
                    }`}
                  >
                    {getLanguageLabel(lang)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3 text-[11px] text-[#64748B]">
              <span className="font-mono">{getSpeechLocaleForLanguage(settings.language)}</span>
              {messages.length > 1 && (
                <button
                  type="button"
                  onClick={clearChat}
                  className="font-medium text-[#64748B] hover:text-[#172B4D]"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Messages */}
          <div className="clean-scroll flex-1 space-y-5 overflow-y-auto px-5 py-5">
            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end animate-fade-in">
                    <div className="max-w-[82%]">
                      <div className="rounded-xl rounded-tr-sm bg-[#102A43] px-4 py-3 text-sm leading-relaxed text-white">
                        {msg.text}
                      </div>
                      <p className="mt-1 text-right font-mono text-[10px] text-[#64748B] tabular-nums">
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
                    <SentinelLogo compact />
                  </div>
                  <div className="min-w-0 max-w-[90%] flex-1">
                    <div className="rounded-xl rounded-tl-sm border border-[#E5EAF0] bg-[#F5F8FC] px-4 py-3 text-sm leading-relaxed text-[#172B4D]">
                      {msg.text}
                    </div>

                    {/* Inline Risk Analysis Summary */}
                    {msg.riskAnalysis && (
                      <div
                        className={`mt-2.5 rounded-lg border px-4 py-3.5 ${
                          msg.riskAnalysis.category === 'High'
                            ? 'border-[#E5484D]/30 bg-[#E5484D]/5'
                            : msg.riskAnalysis.category === 'Medium'
                              ? 'border-[#F59E0B]/35 bg-[#F59E0B]/6'
                              : 'border-[#16A36A]/30 bg-[#16A36A]/5'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <RiskLabel
                            category={msg.riskAnalysis.category}
                            score={msg.riskAnalysis.score}
                          />
                          <span className="text-[11px] text-[#64748B]">
                            {msg.riskAnalysis.source === 'payee'
                              ? `${msg.riskAnalysis.subject ?? 'Payee'}${msg.riskAnalysis.amount ? ` · ${formatINR(msg.riskAnalysis.amount)}` : ''}`
                              : 'Heuristic message check'}
                          </span>
                        </div>
                        <ul className="mt-2.5 space-y-1 text-xs text-[#172B4D]">
                          {msg.riskAnalysis.reasons.map((r, i) => (
                            <li key={i}>• {r}</li>
                          ))}
                        </ul>
                        <p className="mt-2.5 border-t border-[#E5EAF0]/70 pt-2 text-xs leading-relaxed text-[#172B4D]">
                          <strong className="font-semibold">Recommended action: </strong>
                          {msg.riskAnalysis.recommendation}
                        </p>
                      </div>
                    )}

                    {/* Complaint Draft Confirmation Card */}
                    {msg.complaintDraft && (
                      <ComplaintDraftCard
                        draft={msg.complaintDraft}
                        onConfirm={(override) => confirmComplaintDraft(msg.id, override)}
                        onCancel={() => cancelComplaintDraft(msg.id)}
                      />
                    )}

                    {/* Complaint Created Confirmation */}
                    {msg.complaint && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#00BAF2]/35 bg-[#00BAF2]/5 px-4 py-3">
                        <div>
                          <p className="font-mono text-xs font-bold text-[#102A43] tabular-nums">
                            {msg.complaint.id} · {msg.complaint.status}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {msg.complaint.category}
                            {msg.complaint.amount ? ` · ${formatINR(msg.complaint.amount)}` : ''}
                          </p>
                        </div>
                        <Link
                          to="/complaints"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0099CC] hover:underline"
                        >
                          Open Tracker <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    )}

                    {/* Live Complaint Status List */}
                    {msg.statusList && msg.statusList.length > 0 && (
                      <div className="mt-2.5 space-y-2">
                        {msg.statusList.map((cmp) => (
                          <div
                            key={cmp.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E5EAF0] bg-white px-4 py-3"
                          >
                            <div>
                              <p className="font-mono text-xs font-semibold text-[#102A43] tabular-nums">
                                {cmp.id} · {cmp.status}
                              </p>
                              <p className="text-xs text-[#64748B]">
                                {cmp.category}
                                {cmp.amount ? ` · ${formatINR(cmp.amount)}` : ''} · Updated {cmp.updatedAt}
                              </p>
                            </div>
                            <Link
                              to="/complaints"
                              className="text-xs font-semibold text-[#0099CC] hover:underline"
                            >
                              View timeline →
                            </Link>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-1.5 flex items-center gap-3 text-[11px] text-[#64748B]">
                      <span className="font-mono tabular-nums">Sentinel · {msg.timestamp}</span>
                      <button
                        type="button"
                        onClick={() => speakText(msg.text)}
                        className="inline-flex items-center gap-1 font-medium text-[#64748B] hover:text-[#0099CC]"
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Speak
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>

          {/* Demo Scenario Quick Bar */}
          <div className="border-t border-[#E5EAF0] bg-[#F5F8FC]/60 px-5 py-2.5">
            <div className="flex items-center gap-2 overflow-x-auto">
              <span className="text-[11px] font-medium text-[#64748B] whitespace-nowrap shrink-0">
                Try scenario:
              </span>
              {JUDGE_DEMO_SCENARIOS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => sendAssistantMessage(sc.prompt, false)}
                  className="rounded-md border border-[#E5EAF0] bg-white px-2.5 py-1 text-xs font-medium text-[#172B4D] transition-colors hover:border-[#00BAF2] hover:text-[#0099CC] whitespace-nowrap shrink-0"
                >
                  {sc.title}
                </button>
              ))}
            </div>
          </div>

          {/* Voice / Text Input Composer */}
          <form onSubmit={handleSubmit} className="border-t border-[#E5EAF0] bg-white px-5 py-3.5">
            {voiceMessage && (
              <p className="mb-2 text-xs text-[#B45309]" role="alert">
                {voiceMessage}
              </p>
            )}
            {isListening && (
              <p className="mb-2 text-xs font-medium text-[#0099CC]">
                Listening in {getLanguageLabel(settings.language)} ({getSpeechLocaleForLanguage(settings.language)})… speak clearly.
              </p>
            )}
            <div className="flex items-center gap-2.5">
              <div className="relative shrink-0">
                {isListening && (
                  <span
                    aria-hidden="true"
                    className="animate-listening-ring pointer-events-none absolute inset-0 rounded-lg bg-[#E5484D]/35"
                  />
                )}
                <button
                  type="button"
                  onClick={isListening ? stopListening : startListening}
                  aria-label={isListening ? 'Stop voice recognition' : 'Start voice recognition'}
                  title={
                    voiceSupported
                      ? `Speak in ${getLanguageLabel(settings.language)}`
                      : 'Voice recognition unavailable in this browser — use text input'
                  }
                  className={`relative flex h-11 w-11 items-center justify-center rounded-lg border transition-colors ${
                    isListening
                      ? 'border-[#E5484D] bg-[#E5484D] text-white'
                      : 'border-[#E5EAF0] bg-[#F5F8FC] text-[#102A43] hover:border-[#00BAF2] hover:bg-[#00BAF2]/10 hover:text-[#0099CC]'
                  }`}
                >
                  {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </button>
              </div>

              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Sentinel in Hindi, Hinglish, Marathi, or English..."
                aria-label="Message Sentinel Assistant"
                className="h-11 flex-1 rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] px-4 text-sm text-[#172B4D] placeholder:text-[#64748B] focus:border-[#00BAF2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00BAF2]/20"
              />

              <button
                type="submit"
                disabled={!input.trim()}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#00BAF2] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:bg-[#00a6d9] disabled:cursor-not-allowed disabled:bg-[#E5EAF0] disabled:text-[#64748B] whitespace-nowrap shrink-0"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Send</span>
              </button>
            </div>
          </form>
        </section>

        {/* Side Risk Analysis Panel */}
        <aside className="space-y-4 xl:col-span-4">
          <div className="rounded-xl border border-[#E5EAF0] bg-white p-5">
            <h2 className="text-sm font-semibold text-[#102A43]">Risk analysis panel</h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Explainable breakdown of the latest message or payee check
            </p>

            {!latestPanelRisk ? (
              <div className="mt-5 rounded-lg border border-dashed border-[#E5EAF0] bg-[#F5F8FC] px-4 py-8 text-center">
                <ShieldAlert className="mx-auto h-6 w-6 text-[#64748B]" aria-hidden="true" />
                <p className="mt-2 text-xs font-semibold text-[#172B4D]">
                  No analysis yet
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Send a message or load a demo scenario to view risk score, indicators, and next steps.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-5">
                <RiskMeter
                  score={latestPanelRisk.score}
                  category={latestPanelRisk.category}
                />

                <div className="border-t border-[#E5EAF0] pt-4">
                  <p className="text-xs font-semibold text-[#102A43]">
                    {latestPanelRisk.headline}
                  </p>
                  {latestPanelRisk.verificationTier && (
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      Verification status: <strong className="text-[#172B4D]">{latestPanelRisk.verificationTier}</strong>
                    </p>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-[#102A43]">
                    Identified indicators
                  </h3>
                  <ul className="mt-2 space-y-2">
                    {latestPanelRisk.reasons.map((reason, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs leading-relaxed text-[#172B4D]">
                        <AlertTriangle
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            latestPanelRisk.category === 'High'
                              ? 'text-[#E5484D]'
                              : latestPanelRisk.category === 'Medium'
                                ? 'text-[#F59E0B]'
                                : 'text-[#16A36A]'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg bg-[#F5F8FC] p-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    Recommended action
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#172B4D]">
                    {latestPanelRisk.recommendation}
                  </p>
                </div>

                <p className="text-[11px] leading-relaxed text-[#64748B]">
                  Note: Rule-based heuristic score is for prototype guidance only — not a verified probability of fraud.
                </p>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#E5EAF0] bg-white p-5">
            <h3 className="text-xs font-semibold text-[#102A43]">Safety guarantee</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
              Paytm Sentinel never asks for your OTP, UPI PIN, CVV, or banking password. This prototype runs locally with simulated data.
            </p>
            <div className="mt-3 flex flex-wrap gap-3 text-xs font-medium">
              <Link to="/payee-verification" className="text-[#0099CC] hover:underline">
                Verify payee →
              </Link>
              <Link to="/complaints" className="text-[#0099CC] hover:underline">
                Track complaints →
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
