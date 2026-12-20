import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Info,
  Mic,
  MicOff,
  ScanSearch,
  Volume2,
} from 'lucide-react';
import { RiskLabel } from '../components/RiskLabel';
import { RiskMeter } from '../components/RiskMeter';
import { useSentinel } from '../context/SentinelContext';
import { SCAM_SAMPLE_MESSAGES } from '../data/testCases';
import { analyzeScamMessage } from '../services/scamDetection';
import {
  getSpeechRecognitionCtor,
  type BrowserSpeechRecognition,
} from '../services/voiceService';
import type { RiskAnalysis, ScamScanRecord } from '../types';
import { getSpeechLocaleForLanguage } from '../utils/format';

const CHANNELS: Array<{ id: ScamScanRecord['channel']; label: string }> = [
  { id: 'SMS', label: 'SMS Message' },
  { id: 'WhatsApp', label: 'WhatsApp' },
  { id: 'Phone Call', label: 'Phone Call' },
  { id: 'Voice', label: 'Speak Situation' },
];

export function ScamDetectionPage() {
  const { scamScans, addScamScan, settings, speakText } = useSentinel();
  const [channel, setChannel] = useState<ScamScanRecord['channel']>('Phone Call');
  const [text, setText] = useState(SCAM_SAMPLE_MESSAGES[0].text);
  const [analysis, setAnalysis] = useState<RiskAnalysis | null>(() =>
    analyzeScamMessage(SCAM_SAMPLE_MESSAGES[0].text, settings.language),
  );
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
    };
  }, []);

  const runAnalysis = (inputText: string, activeChannel: ScamScanRecord['channel']) => {
    const cleaned = inputText.trim();
    if (!cleaned) return;
    const result = analyzeScamMessage(cleaned, settings.language);
    setAnalysis(result);
    addScamScan(activeChannel, cleaned, result);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    runAnalysis(text, channel);
  };

  const toggleVoice = () => {
    setVoiceError(null);
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError('Speech recognition is unavailable in this browser. Please type or paste the message.');
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = getSpeechLocaleForLanguage(settings.language);
      recognition.continuous = false;
      recognition.interimResults = true;

      recognition.onresult = (e) => {
        const latest = e.results[e.results.length - 1];
        if (!latest) return;
        const transcript = latest[0]?.transcript?.trim() ?? '';
        setText(transcript);
        if (latest.isFinal && transcript) {
          setIsListening(false);
          runAnalysis(transcript, 'Voice');
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
        setVoiceError('Could not capture audio. Please paste or type the message text.');
      };

      recognition.onend = () => setIsListening(false);

      recognitionRef.current = recognition;
      setChannel('Voice');
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceError('Microphone could not start. Please use text input.');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#102A43]">Scam Detection</h1>
        <p className="mt-0.5 text-sm text-[#64748B]">
          Weighted rule-based analysis for SMS, WhatsApp, suspicious phone calls, and spoken descriptions in Hindi, Hinglish, Marathi, or English.
        </p>
      </div>

      {/* Prototype Honesty Disclosure */}
      <div className="flex items-start gap-2.5 rounded-lg border border-[#E5EAF0] bg-white px-4 py-3 text-xs text-[#64748B]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0099CC]" aria-hidden="true" />
        <p>
          <strong className="text-[#172B4D]">Heuristic prototype notice:</strong> Scores (0–100) are calculated using transparent weighted rules on keywords and pressure patterns. They are <strong className="text-[#172B4D]">not</strong> verified statistical probabilities of fraud.
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        {/* Analyzer Input */}
        <section className="rounded-xl border border-[#E5EAF0] bg-white p-6 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#102A43]">Analyze a suspicious situation</h2>
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F5F8FC] p-0.5">
              {CHANNELS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setChannel(c.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    channel === c.id
                      ? 'bg-white text-[#102A43] shadow-xs'
                      : 'text-[#64748B] hover:text-[#172B4D]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label htmlFor="scam-input" className="sr-only">
                Suspicious message or call description
              </label>
              <textarea
                id="scam-input"
                rows={5}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Paste SMS, WhatsApp text, or describe what the caller asked you to do..."
                className="w-full rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] px-4 py-3 text-sm leading-relaxed text-[#172B4D] placeholder:text-[#64748B] focus:border-[#00BAF2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00BAF2]/20"
              />
            </div>

            {voiceError && (
              <p className="text-xs text-[#B45309]" role="alert">
                {voiceError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={toggleVoice}
                className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
                  isListening
                    ? 'border-[#E5484D] bg-[#E5484D] text-white'
                    : 'border-[#E5EAF0] bg-white text-[#172B4D] hover:border-[#00BAF2] hover:text-[#0099CC]'
                }`}
              >
                {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                <span>{isListening ? 'Listening… Stop' : 'Describe with voice'}</span>
              </button>

              <button
                type="submit"
                disabled={!text.trim()}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#00BAF2] px-5 text-sm font-semibold text-[#102A43] transition-colors hover:bg-[#00a6d9] disabled:cursor-not-allowed disabled:bg-[#E5EAF0] disabled:text-[#64748B]"
              >
                <ScanSearch className="h-4 w-4" aria-hidden="true" />
                <span>Analyze risk</span>
              </button>
            </div>
          </form>

          {/* Sample Messages */}
          <div className="mt-6 border-t border-[#E5EAF0] pt-4">
            <p className="text-xs font-medium text-[#64748B]">Quick test samples</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {SCAM_SAMPLE_MESSAGES.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => {
                    setChannel(sample.channel);
                    setText(sample.text);
                    runAnalysis(sample.text, sample.channel);
                  }}
                  className="rounded-md border border-[#E5EAF0] bg-[#F5F8FC] px-2.5 py-1.5 text-xs font-medium text-[#172B4D] transition-colors hover:border-[#00BAF2] hover:bg-white hover:text-[#0099CC]"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Risk Meter & Indicators */}
        <section className="rounded-xl border border-[#E5EAF0] bg-white p-6 xl:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#102A43]">Analysis result</h2>
            {analysis && (
              <button
                type="button"
                onClick={() => speakText(analysis.recommendation)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0099CC] hover:underline"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                Read advice
              </button>
            )}
          </div>

          {!analysis ? (
            <div className="mt-6 rounded-lg bg-[#F5F8FC] px-4 py-12 text-center text-xs text-[#64748B]">
              Paste a message and click Analyze risk to view indicators.
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              <RiskMeter score={analysis.score} category={analysis.category} />

              <div className="border-t border-[#E5EAF0] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#102A43]">{analysis.headline}</p>
                  <RiskLabel category={analysis.category} />
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[#102A43]">Detected indicators</h3>
                {analysis.matchedPatterns && analysis.matchedPatterns.length > 0 ? (
                  <ul className="mt-2.5 divide-y divide-[#E5EAF0] rounded-lg border border-[#E5EAF0]">
                    {analysis.matchedPatterns.map((pattern) => (
                      <li key={pattern.id} className="px-3.5 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-xs font-semibold text-[#172B4D]">
                            <AlertTriangle
                              className={`h-3.5 w-3.5 shrink-0 ${
                                analysis.category === 'High' ? 'text-[#E5484D]' : 'text-[#F59E0B]'
                              }`}
                              aria-hidden="true"
                            />
                            {pattern.label}
                          </span>
                          <span className="font-mono text-[11px] font-medium text-[#64748B] tabular-nums">
                            +{pattern.weight} pts
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                          {pattern.detail}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-[#64748B]">
                    No suspicious patterns matched our prototype rule set.
                  </p>
                )}
              </div>

              <div className="rounded-lg bg-[#F5F8FC] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  Recommended action
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#172B4D]">
                  {analysis.recommendation}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Scan History */}
      <section className="overflow-hidden rounded-xl border border-[#E5EAF0] bg-white">
        <div className="border-b border-[#E5EAF0] px-6 py-4">
          <h2 className="text-sm font-semibold text-[#102A43]">Recent message scan history</h2>
          <p className="text-xs text-[#64748B]">
            Stored locally in your browser · feeds Overview suspicious message metrics
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5EAF0] bg-[#F5F8FC] text-xs font-medium text-[#64748B]">
                <th className="px-6 py-3">Channel</th>
                <th className="px-4 py-3">Excerpt</th>
                <th className="px-4 py-3">Risk</th>
                <th className="px-4 py-3 text-right">Scanned</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAF0]">
              {scamScans.map((scan) => (
                <tr key={scan.id} className="hover:bg-[#F5F8FC]/70">
                  <td className="px-6 py-3.5 text-xs font-medium text-[#102A43] whitespace-nowrap">
                    {scan.channel}
                  </td>
                  <td className="max-w-md truncate px-4 py-3.5 text-xs text-[#64748B]">
                    {scan.text}
                  </td>
                  <td className="px-4 py-3.5">
                    <RiskLabel category={scan.analysis.category} score={scan.analysis.score} />
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-[11px] text-[#64748B] tabular-nums whitespace-nowrap">
                    {scan.timestamp}
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setChannel(scan.channel);
                        setText(scan.text);
                        setAnalysis(scan.analysis);
                      }}
                      className="text-xs font-semibold text-[#0099CC] hover:underline whitespace-nowrap"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
