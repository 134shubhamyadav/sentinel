import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Globe,
  Loader2,
  LogOut,
  Pause,
  Play,
  ShieldCheck,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import { UI_STRINGS } from '../data/uiStrings';
import {
  inspectBrowserVoiceSupport,
  isBrowserTTSAvailable,
  isSpeechRecognitionAvailable,
  SENTINEL_VOICES,
  type LocaleVoiceAvailability,
} from '../services/voiceService';
import type { AppLanguage, SentinelVoiceId } from '../types';
import { formatINR } from '../utils/format';

const LANGUAGES: Array<{ value: AppLanguage; label: string; nativeSub: string; sample: string }> = [
  {
    value: 'english',
    label: 'English',
    nativeSub: 'Indian English · en-IN',
    sample:
      'Hello, I am Paytm Sentinel, your financial safety assistant. Always check suspicious messages or payment requests with me first.',
  },
  {
    value: 'hindi',
    label: 'हिन्दी',
    nativeSub: 'Hindi · hi-IN',
    sample:
      'नमस्ते, मैं पेटीएम सेंटिनल हूँ। अगर आपको कोई संदिग्ध कॉल या संदेश आए, तो भुगतान करने से पहले मुझसे पूछ लें।',
  },
  {
    value: 'marathi',
    label: 'मराठी',
    nativeSub: 'Marathi · mr-IN',
    sample:
      'नमस्कार, मी पेटीएम सेंटिनल आहे. कोणताही संशयास्पद मेसेज किंवा कॉल आला, तर पैसे पाठवण्यापूर्वी मला विचारा.',
  },
];

export function SettingsPage() {
  const {
    user,
    settings,
    liveAiConfigured,
    voiceHealth,
    activeEngine,
    demoMode,
    setDemoMode,
    activeVoiceProvider,
    activeBrowserVoice,
    voiceFallbackNotice,
    updateSettings,
    speakText,
    pauseSpeaking,
    resumeSpeaking,
    stopSpeaking,
    isSpeaking,
    isSpeechPaused,
    clearAllMyRecords,
    signOutUser,
  } = useSentinel();

  const [typicalSpendInput, setTypicalSpendInput] = useState(String(settings.typicalSpend));
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [voiceSupport, setVoiceSupport] = useState<LocaleVoiceAvailability[]>(() =>
    inspectBrowserVoiceSupport(),
  );
  const t = UI_STRINGS[settings.language] ?? UI_STRINGS.english;
  const sttSupported = isSpeechRecognitionAvailable();
  const ttsSupported = isBrowserTTSAvailable();

  useEffect(() => {
    setTypicalSpendInput(String(settings.typicalSpend));
  }, [settings.typicalSpend]);

  useEffect(() => {
    const refresh = () => setVoiceSupport(inspectBrowserVoiceSupport());
    refresh();
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
    window.speechSynthesis.addEventListener('voiceschanged', refresh);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', refresh);
    };
  }, []);

  const showSaved = (msg: string) => {
    setSavedNotice(msg);
    window.setTimeout(() => setSavedNotice(null), 2600);
  };

  const handleSaveBaseline = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(typicalSpendInput.replace(/[₹,\s]/g, ''));
    if (!Number.isFinite(numeric) || numeric < 100) return;
    await updateSettings({ typicalSpend: Math.round(numeric) });
    showSaved(`Spend baseline updated to ${formatINR(Math.round(numeric))}.`);
  };

  const handleTestVoice = () => {
    if (isSpeaking) {
      stopSpeaking();
      return;
    }
    const langObj = LANGUAGES.find((l) => l.value === settings.language) ?? LANGUAGES[0];
    speakText(langObj.sample, {
      language: settings.language,
      voice: settings.voiceId,
      tone: 'friendly',
    });
  };

  const handleClearAll = async () => {
    setClearing(true);
    try {
      await clearAllMyRecords();
      setShowClearModal(false);
      showSaved('Your scans, payee checks, logged transactions, and chat history were cleared.');
    } finally {
      setClearing(false);
    }
  };

  const displayName = user.displayName || user.email?.split('@')[0] || 'User';
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-[#102A43]">
            {t.settingsTitle}
          </h1>
          <p className="mt-1 text-sm text-[#66788A]">{t.settingsSubtitle}</p>
        </div>
        {savedNotice && (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#159B70]/30 bg-[#159B70]/10 px-3 py-1.5 text-xs font-semibold text-[#159B70]">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{savedNotice}</span>
          </div>
        )}
      </div>

      {/* Unified Profile & Session Banner */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#102A43]/10 bg-[#0B1F33] p-6 text-white">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#00BAF2] to-[#007CA3] text-base font-bold text-[#0B1F33]">
            {initial}
          </div>
          <div>
            <p className="text-base font-bold tracking-tight text-white">{displayName}</p>
            <p className="text-xs text-slate-300">{user.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void signOutUser()}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 text-xs font-semibold text-white transition-colors hover:bg-[#DF4D54] hover:border-[#DF4D54]"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Single Source of Truth: Language & Voice Identity */}
        <section className="space-y-5 rounded-2xl border border-[#E4EBF2] bg-white p-6">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-[#0095C4]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#102A43]">{t.preferredLangLabel}</h2>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Preferred language">
            {LANGUAGES.map((l) => {
              const active = settings.language === l.value;
              return (
                <button
                  key={l.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    void updateSettings({ language: l.value, autoDetectLanguage: false });
                    showSaved(`Language set to ${l.label}`);
                  }}
                  className={`rounded-xl border px-3.5 py-3 text-left transition-all ${
                    active
                      ? 'border-[#00BAF2] bg-[#0B1F33] text-white shadow-sm'
                      : 'border-[#E4EBF2] bg-[#F4F8FC] text-[#102A43] hover:border-[#00BAF2]/50 hover:bg-white'
                  }`}
                >
                  <p className="text-sm font-bold">{l.label}</p>
                  <p className={`mt-0.5 text-[11px] ${active ? 'text-[#7CE3FF]' : 'text-[#66788A]'}`}>
                    {l.nativeSub}
                  </p>
                </button>
              );
            })}
          </div>

          <p className="text-[11px] leading-relaxed text-[#66788A]">{t.preferredLangNote}</p>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E4EBF2] bg-[#F4F8FC] px-3.5 py-3">
            <div>
              <p className="text-xs font-semibold text-[#102A43]">Strict language lock (recommended)</p>
              <p className="text-[11px] text-[#66788A]">
                When ON, replies and voice always stay strictly in your chosen language (e.g. Marathi).
              </p>
            </div>
            <input
              type="checkbox"
              checked={!settings.autoDetectLanguage}
              onChange={(e) => void updateSettings({ autoDetectLanguage: !e.target.checked })}
              className="h-4 w-4 accent-[#00BAF2]"
            />
          </label>

          {/* Voice Engine Info */}
          <div className="border-t border-[#E4EBF2] pt-4">
            <p className="text-xs font-semibold text-[#142C43]">Voice engine</p>
            <div className="mt-2 grid grid-cols-1 gap-2">
              {SENTINEL_VOICES.map((voice) => {
                const active = settings.voiceId === voice.id;
                return (
                  <button
                    key={voice.id}
                    type="button"
                    onClick={() => {
                      void updateSettings({ voiceId: voice.id as SentinelVoiceId });
                      showSaved(`Selected voice: ${voice.name}`);
                    }}
                    className={`rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-[#00BAF2] bg-[#00BAF2]/8'
                        : 'border-[#E4EBF2] bg-[#F4F8FC] hover:bg-white'
                    }`}
                  >
                    <p className="text-xs font-semibold text-[#102A43]">{voice.name}</p>
                    <p className="mt-0.5 text-[11px] text-[#66788A]">{voice.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="speech-speed" className="font-semibold text-[#142C43]">
                  Speed
                </label>
                <span className="font-mono font-semibold text-[#102A43] tabular-nums">
                  {settings.speechSpeed.toFixed(1)}×
                </span>
              </div>
              <input
                id="speech-speed"
                type="range"
                min={0.7}
                max={1.4}
                step={0.1}
                value={settings.speechSpeed}
                onChange={(e) => void updateSettings({ speechSpeed: Number(e.target.value) })}
                className="mt-2 w-full accent-[#00BAF2]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="speech-volume" className="font-semibold text-[#142C43]">
                  Volume
                </label>
                <span className="font-mono font-semibold text-[#102A43] tabular-nums">
                  {Math.round(settings.voiceVolume * 100)}%
                </span>
              </div>
              <input
                id="speech-volume"
                type="range"
                min={0.1}
                max={1.0}
                step={0.05}
                value={settings.voiceVolume}
                onChange={(e) => void updateSettings({ voiceVolume: Number(e.target.value) })}
                className="mt-2 w-full accent-[#00BAF2]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#142C43]">
              <input
                type="checkbox"
                checked={settings.voiceResponseEnabled}
                onChange={(e) => void updateSettings({ voiceResponseEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#00BAF2]"
              />
              <span>Speak replies automatically</span>
            </label>

            <div className="flex items-center gap-2">
              {isSpeaking && (
                <button
                  type="button"
                  onClick={isSpeechPaused ? resumeSpeaking : pauseSpeaking}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4EBF2] bg-white px-3 text-xs font-semibold text-[#102A43] hover:border-[#00BAF2]"
                >
                  {isSpeechPaused ? (
                    <>
                      <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                      <span>Resume</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-3 w-3 fill-current" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={handleTestVoice}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#102A43] px-3.5 text-xs font-semibold text-white hover:bg-[#193b5c]"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isSpeaking ? 'Stop preview' : 'Preview voice'}</span>
              </button>
            </div>
          </div>

          {voiceFallbackNotice && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-[#E8A23A]/45 bg-[#E8A23A]/10 px-3 py-2 text-[11px] text-[#92400E]"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{voiceFallbackNotice}</span>
            </div>
          )}

          {activeVoiceProvider !== 'none' && (
            <p className="text-[11px] text-[#66788A]">
              Last voice output:{' '}
              <span className="font-medium text-[#102A43]">
                Browser SpeechSynthesis (zero-cost)
                {activeBrowserVoice?.voiceName ? ` · ${activeBrowserVoice.voiceName}` : ''}
              </span>
            </p>
          )}

          {/* Dynamic Browser Voice Availability (en-IN, hi-IN, mr-IN) */}
          <div className="rounded-xl border border-[#E4EBF2] bg-[#F4F8FC] p-3.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-[#102A43]">Browser Voice Availability</p>
              <span className="font-semibold text-[#159B70]">Zero-cost · No API key</span>
            </div>
            <div className="mt-2 space-y-2">
              {voiceSupport.map((entry) => {
                const badgeColor =
                  entry.matchType === 'exact'
                    ? 'bg-[#159B70]/12 text-[#117A58]'
                    : entry.matchType === 'prefix'
                      ? 'bg-[#00BAF2]/12 text-[#007CA3]'
                      : entry.matchType === 'hindi-for-marathi' || entry.matchType === 'fallback'
                        ? 'bg-[#E8A23A]/15 text-[#92400E]'
                        : 'bg-[#DF4D54]/12 text-[#B42318]';
                const badgeLabel =
                  entry.matchType === 'exact'
                    ? 'Exact'
                    : entry.matchType === 'prefix'
                      ? 'Prefix'
                      : entry.matchType === 'hindi-for-marathi' || entry.matchType === 'fallback'
                        ? 'Fallback'
                        : 'Missing';

                return (
                  <div
                    key={entry.locale}
                    className="rounded-lg border border-[#E4EBF2] bg-white px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-[#102A43]">{entry.label}</span>
                        <span className="ml-1.5 font-mono text-[10px] text-[#66788A]">
                          {entry.locale}
                        </span>
                      </div>
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${badgeColor}`}>
                        {badgeLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] text-[#66788A]">
                      {entry.voiceName
                        ? `${entry.voiceName} (${entry.voiceLang || 'unknown locale'})`
                        : 'No voice installed in this browser'}
                    </p>
                    {entry.notice && (
                      <p className="mt-1 text-[10px] text-[#92400E]">{entry.notice}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pipeline Readiness */}
          <div className="rounded-xl border border-[#E4EBF2] bg-[#F4F8FC] p-3.5 text-[11px]">
            <p className="font-semibold text-[#102A43]">Voice &amp; Optional Free Text AI Status</p>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#66788A]">Voice Input (Web Speech)</span>
                <span className={sttSupported ? 'font-semibold text-[#159B70]' : 'font-semibold text-[#B45309]'}>
                  {sttSupported ? 'Ready (free)' : 'Use Chrome/Edge'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#66788A]">Voice Output (SpeechSynthesis)</span>
                <span className={ttsSupported ? 'font-semibold text-[#159B70]' : 'font-semibold text-[#B45309]'}>
                  {ttsSupported ? 'Ready (free)' : 'Unavailable'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#66788A]">Groq Free Text AI</span>
                <span className={voiceHealth?.groqConfigured ? 'font-semibold text-[#159B70]' : 'font-semibold text-[#66788A]'}>
                  {voiceHealth?.groqConfigured ? 'Ready' : 'Optional (not set)'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#66788A]">OpenRouter Free Text AI</span>
                <span className={voiceHealth?.openrouterConfigured ? 'font-semibold text-[#159B70]' : 'font-semibold text-[#66788A]'}>
                  {voiceHealth?.openrouterConfigured ? 'Ready' : 'Optional (not set)'}
                </span>
              </div>
            </div>
            <p className="mt-2 text-[10px] text-[#66788A]">
              Voice input and output require no API key and never send raw audio to our backend. Text AI falls back to deterministic multilingual rules if Groq/OpenRouter are unavailable.
            </p>
          </div>
        </section>

        {/* Threshold, Notifications & Demo Mode */}
        <section className="space-y-4 rounded-xl border border-[#E4EBF2] bg-white p-5">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#0095C4]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#102A43]">Safety Threshold &amp; Modes</h2>
          </div>

          <form onSubmit={(e) => void handleSaveBaseline(e)} className="space-y-2">
            <label htmlFor="typical-spend" className="block text-xs font-semibold text-[#142C43]">
              Typical payment amount (INR)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="typical-spend"
                type="number"
                min={100}
                step={100}
                value={typicalSpendInput}
                onChange={(e) => setTypicalSpendInput(e.target.value)}
                className="h-10 flex-1 rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 font-mono text-sm tabular-nums focus:border-[#00BAF2] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                className="h-10 rounded-lg bg-[#102A43] px-4 text-xs font-semibold text-white hover:bg-[#193b5c]"
              >
                Save
              </button>
            </div>
            <p className="text-[11px] text-[#66788A]">
              Used as your unusual-amount baseline before importing or logging transactions.
            </p>
          </form>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-[#E8A23A]/35 bg-[#E8A23A]/8 px-3.5 py-3">
            <div>
              <p className="text-xs font-semibold text-[#102A43]">Demo Mode (Simulated Data)</p>
              <p className="text-[11px] text-[#66788A]">
                Adds sample scans, payees, and complaint CMP1023 for walkthroughs without altering your live Firestore records.
              </p>
            </div>
            <input
              type="checkbox"
              checked={demoMode}
              onChange={(e) => setDemoMode(e.target.checked)}
              className="h-4 w-4 accent-[#E8A23A]"
            />
          </label>

          <div className="space-y-2 pt-1">
            {(
              [
                { key: 'scamAlerts', title: 'Scam alert highlights', desc: 'Emphasize phrase-level fraud warnings.' },
                { key: 'riskyPayments', title: 'Risky payee warnings', desc: 'Show extra acknowledgement for high-risk checks.' },
                { key: 'complaintUpdates', title: 'Complaint status notices', desc: 'Display timeline updates in notifications.' },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3.5 py-2.5"
              >
                <div>
                  <p className="text-xs font-semibold text-[#102A43]">{item.title}</p>
                  <p className="text-[11px] text-[#66788A]">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.notifications[item.key]}
                  onChange={(e) =>
                    void updateSettings({
                      notifications: {
                        ...settings.notifications,
                        [item.key]: e.target.checked,
                      },
                    })
                  }
                  className="h-4 w-4 accent-[#00BAF2]"
                />
              </label>
            ))}
          </div>
        </section>
      </div>

      {/* Privacy & Data Management */}
      <section className="rounded-xl border border-[#E4EBF2] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#159B70]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#102A43]">Data &amp; Privacy</h2>
            </div>
            <p className="text-xs leading-relaxed text-[#66788A]">
              Scans, payee checks, complaints, transactions, and messages stay scoped to your Google account ID. Community reports omit reporter emails. Paytm Sentinel never asks for or stores OTPs, UPI PINs, CVVs, or passwords.
            </p>
            <p className="text-[11px] text-[#66788A]">
              Scam analysis engine:{' '}
              <span className="font-semibold text-[#102A43]">
                {activeEngine === 'sentinel-slm'
                  ? 'Sentinel-SLM (Fine-Tuned LoRA Connected)'
                  : activeEngine === 'slm-service-rules'
                    ? 'Sentinel-SLM API (Rule Baseline Mode)'
                    : activeEngine === 'groq-free'
                      ? 'Groq Free AI (openai/gpt-oss-20b)'
                      : activeEngine === 'openrouter-free'
                        ? 'OpenRouter Free AI (openrouter/free)'
                        : activeEngine === 'openai-fallback'
                          ? 'OpenAI Fallback'
                          : activeEngine === 'gemini-fallback'
                            ? 'Gemini Cloud Fallback'
                            : 'Deterministic Multilingual Rule Fallback'}
              </span>
              {' · '}Optional Text AI key:{' '}
              <span className={liveAiConfigured ? 'font-semibold text-[#159B70]' : 'font-semibold text-[#B45309]'}>
                {liveAiConfigured ? 'Connected' : 'Not set (rules active)'}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowClearModal(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DF4D54]/30 bg-white px-3.5 text-xs font-semibold text-[#DF4D54] hover:bg-[#DF4D54]/5 whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear my records</span>
          </button>
        </div>
      </section>

      {showClearModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F33]/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-[#E4EBF2] bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-[#102A43]">Clear personal activity records?</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#66788A]">
              This deletes your saved scam scans, payee checks, logged transactions, and assistant messages. Registered complaint records and community reports remain intact.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowClearModal(false)}
                className="h-9 rounded-lg border border-[#E4EBF2] px-4 text-xs font-semibold text-[#66788A]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={() => void handleClearAll()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DF4D54] px-4 text-xs font-semibold text-white disabled:opacity-60"
              >
                {clearing && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>Clear records</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
