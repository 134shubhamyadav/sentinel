import { useState } from 'react';
import { Check, RotateCcw, Shield, Volume2 } from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import type { AppLanguage } from '../types';
import { getLanguageLabel, getSpeechLocaleForLanguage } from '../utils/format';

const LANGUAGE_OPTIONS: Array<{ id: AppLanguage; desc: string }> = [
  { id: 'hinglish', desc: 'Conversational Hindi written in English letters (default).' },
  { id: 'hindi', desc: 'Devanagari Hindi text with hi-IN speech recognition.' },
  { id: 'marathi', desc: 'Marathi responses with mr-IN voice where supported.' },
  { id: 'english', desc: 'Clear Indian English with en-IN voice support.' },
];

export function SettingsPage() {
  const { settings, updateSettings, speakText, resetDemoData } = useSentinel();
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const flashNotice = (text: string) => {
    setSavedNotice(text);
    window.setTimeout(() => setSavedNotice(null), 2600);
  };

  const handleTestVoice = () => {
    const sample =
      settings.language === 'hindi'
        ? 'नमस्ते! पेटीएम सेंटिनल सक्रिय है। पैसे भेजने से पहले मुझसे जांच लें।'
        : settings.language === 'marathi'
          ? 'नमस्कार! पेटीएम सेंटिनल सक्रिय आहे. पैसे पाठवण्यापूर्वी खात्री करा.'
          : settings.language === 'english'
            ? 'Hello! Paytm Sentinel voice guidance is active and ready.'
            : 'Namaste! Paytm Sentinel active hai. Paise bhejne se pehle mujhse pooch lo.';
    speakText(sample);
  };

  const handleConfirmReset = () => {
    resetDemoData();
    setConfirmResetOpen(false);
    flashNotice('Demo data reset to initial baseline.');
  };

  return (
    <div className="max-w-3xl space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#102A43]">Settings</h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            Configure assistant language, voice playback, notifications, and local demo data.
          </p>
        </div>

        {savedNotice && (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#16A36A]/10 px-3 py-1.5 text-xs font-semibold text-[#16A36A]">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            {savedNotice}
          </span>
        )}
      </div>

      {/* Language Preference */}
      <section className="rounded-xl border border-[#E5EAF0] bg-white p-6">
        <h2 className="text-sm font-semibold text-[#102A43]">Language preference</h2>
        <p className="mt-0.5 text-xs text-[#64748B]">
          Controls Paytm Sentinel&apos;s assistant replies and Web Speech API recognition locale.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = settings.language === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  updateSettings({ language: opt.id });
                  flashNotice(`Language set to ${getLanguageLabel(opt.id)}`);
                }}
                className={`rounded-lg border p-4 text-left transition-colors ${
                  active
                    ? 'border-[#00BAF2] bg-[#00BAF2]/8'
                    : 'border-[#E5EAF0] bg-white hover:bg-[#F5F8FC]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#102A43]">
                    {getLanguageLabel(opt.id)}
                  </span>
                  <span className="font-mono text-[11px] text-[#64748B]">
                    {getSpeechLocaleForLanguage(opt.id)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#64748B]">{opt.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Voice Controls */}
      <section className="rounded-xl border border-[#E5EAF0] bg-white p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#102A43]">Voice responses</h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Use browser SpeechSynthesis to read assistant warnings aloud.
            </p>
          </div>
          <label className="relative inline-flex cursor-pointer items-center">
            <input
              type="checkbox"
              checked={settings.voiceResponseEnabled}
              onChange={(e) => updateSettings({ voiceResponseEnabled: e.target.checked })}
              className="peer sr-only"
            />
            <span className="h-6 w-11 rounded-full bg-[#CBD5E1] transition-colors peer-checked:bg-[#00BAF2]" />
            <span className="absolute left-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-5" />
          </label>
        </div>

        <div className="border-t border-[#E5EAF0] pt-4">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="speech-speed" className="font-medium text-[#172B4D]">
              Speech speed
            </label>
            <span className="font-mono font-semibold text-[#102A43] tabular-nums">
              {settings.speechSpeed.toFixed(1)}x
            </span>
          </div>
          <input
            id="speech-speed"
            type="range"
            min={0.7}
            max={1.3}
            step={0.1}
            value={settings.speechSpeed}
            onChange={(e) => updateSettings({ speechSpeed: Number(e.target.value) })}
            className="mt-2 w-full accent-[#00BAF2]"
          />
          <div className="mt-3">
            <button
              type="button"
              disabled={!settings.voiceResponseEnabled}
              onClick={handleTestVoice}
              className="inline-flex items-center gap-2 rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] px-3.5 py-2 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#00BAF2] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              Test voice playback
            </button>
          </div>
        </div>
      </section>

      {/* Notifications */}
      <section className="rounded-xl border border-[#E5EAF0] bg-white p-6">
        <h2 className="text-sm font-semibold text-[#102A43]">Notification preferences</h2>
        <div className="mt-4 divide-y divide-[#E5EAF0]">
          {[
            {
              key: 'scamAlerts' as const,
              label: 'Scam detection alerts',
              desc: 'Create an alert when high or medium risk messages are scanned.',
            },
            {
              key: 'riskyPayments' as const,
              label: 'Risky payment warnings',
              desc: 'Log notifications when a payee verification flags caution.',
            },
            {
              key: 'complaintUpdates' as const,
              label: 'Complaint status updates',
              desc: 'Notify when complaints are registered or advance stages.',
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-0"
            >
              <div>
                <p className="text-sm font-medium text-[#172B4D]">{item.label}</p>
                <p className="text-xs text-[#64748B]">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={settings.notifications[item.key]}
                onChange={(e) =>
                  updateSettings({
                    notifications: {
                      ...settings.notifications,
                      [item.key]: e.target.checked,
                    },
                  })
                }
                className="h-4 w-4 rounded border-[#E5EAF0] accent-[#00BAF2]"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Privacy & Prototype Honesty */}
      <section className="rounded-xl border border-[#E5EAF0] bg-white p-6">
        <div className="flex items-start gap-3">
          <Shield className="mt-0.5 h-5 w-5 shrink-0 text-[#102A43]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-[#102A43]">Privacy &amp; prototype disclosure</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
              Paytm Sentinel is a front-end hackathon prototype demonstrating conversational financial trust. It does not connect to live bank accounts, Paytm ledgers, or external APIs. It never asks for or stores OTPs, UPI PINs, or banking passwords. Heuristic risk scores are rule-based illustrations — not verified fraud probabilities. All user preferences, scans, and complaints stay inside your browser&apos;s LocalStorage.
            </p>
          </div>
        </div>
      </section>

      {/* Demo Data Reset */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E5EAF0] bg-white p-6">
        <div>
          <h2 className="text-sm font-semibold text-[#102A43]">Reset demo data</h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Restores initial mock complaints, scan history, settings, and assistant conversation.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConfirmResetOpen(true)}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E5484D]/40 bg-white px-4 text-xs font-semibold text-[#E5484D] transition-colors hover:bg-[#E5484D]/8"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset demo data
        </button>
      </section>

      {confirmResetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/45 p-4"
          onClick={() => setConfirmResetOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-sm rounded-xl border border-[#E5EAF0] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-[#102A43]">Reset all local demo data?</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
              This will clear your added complaints, scans, payee checks, chat history, and custom settings from LocalStorage.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="rounded-lg border border-[#E5EAF0] px-4 py-2 text-xs font-medium text-[#172B4D] hover:bg-[#F5F8FC]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="rounded-lg bg-[#E5484D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#cc3c41]"
              >
                Yes, reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
