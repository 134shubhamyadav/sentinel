import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  Mic,
  MicOff,
  ScanSearch,
  Volume2,
} from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ScamPipelineGraphic } from '../components/graphics/ScamPipelineGraphic';
import { RiskLabel } from '../components/RiskLabel';
import { RiskMeter } from '../components/RiskMeter';
import { useSentinel } from '../context/SentinelContext';
import {
  getSpeechRecognitionCtor,
  type BrowserSpeechRecognition,
} from '../services/voiceService';
import { UI_STRINGS } from '../data/uiStrings';
import type { RiskAnalysis, ScamScanRecord } from '../types';
import { getSpeechLocaleForLanguage } from '../utils/format';

const CHANNELS: Array<{ id: ScamScanRecord['channel']; label: string }> = [
  { id: 'SMS', label: 'SMS Message' },
  { id: 'WhatsApp', label: 'WhatsApp' },
  { id: 'Phone Call', label: 'Phone Call' },
  { id: 'Voice', label: 'Speak Situation' },
];

function HighlightedEvidence({ text, phrases }: { text: string; phrases: string[] }) {
  const validPhrases = phrases
    .map((p) => p.trim())
    .filter((p) => p.length >= 2)
    .sort((a, b) => b.length - a.length);

  if (validPhrases.length === 0) {
    return <span>{text}</span>;
  }

  const escaped = validPhrases.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, idx) => {
        const isMatch = validPhrases.some((p) => p.toLowerCase() === part.toLowerCase());
        if (isMatch) {
          return (
            <mark
              key={idx}
              className="rounded bg-[#DF4D54]/15 px-1 py-0.5 font-semibold text-[#A3222A]"
            >
              {part}
            </mark>
          );
        }
        return <span key={idx}>{part}</span>;
      })}
    </>
  );
}

export function ScamDetectionPage() {
  const { scamScans, runScamScan, settings, speakText, demoMode } = useSentinel();
  const t = UI_STRINGS[settings.language] ?? UI_STRINGS.english;
  const [channel, setChannel] = useState<ScamScanRecord['channel']>('SMS');
  const [text, setText] = useState('');
  const [analysis, setAnalysis] = useState<RiskAnalysis | null>(null);
  const [analyzedText, setAnalyzedText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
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

  const pieData = useMemo(() => {
    const counts = [
      { name: 'High risk', value: scamScans.filter((s) => s.analysis.category === 'High').length, color: '#DF4D54' },
      { name: 'Medium risk', value: scamScans.filter((s) => s.analysis.category === 'Medium').length, color: '#E8A23A' },
      { name: 'Low risk', value: scamScans.filter((s) => s.analysis.category === 'Low').length, color: '#159B70' },
    ];
    return counts.filter((c) => c.value > 0);
  }, [scamScans]);

  const executeScan = async (inputText: string, activeChannel: ScamScanRecord['channel']) => {
    const cleaned = inputText.trim();
    if (!cleaned) return;
    setBusy(true);
    setError(null);
    try {
      const result = await runScamScan(activeChannel, cleaned);
      setAnalysis(result);
      setAnalyzedText(cleaned);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze message right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void executeScan(text, channel);
  };

  const toggleVoice = () => {
    setError(null);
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
      setError('Speech recognition is unavailable in this browser. Paste or type the message text.');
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
          void executeScan(transcript, 'Voice');
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
        setError('Could not capture audio. Please type or paste the message.');
      };

      recognition.onend = () => setIsListening(false);

      recognitionRef.current = recognition;
      setChannel('Voice');
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setError('Microphone could not start. Please use text input.');
    }
  };

  const signalCount = analysis
    ? Math.max(analysis.evidencePhrases?.length ?? 0, analysis.reasons.length)
    : 0;

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#102A43]">Scam Detection</h1>
        <p className="mt-0.5 text-sm text-[#66788A]">
          Inspect suspicious SMS, WhatsApp messages, or call transcripts with phrase-level evidence highlighting.
        </p>
      </div>

      <ScamPipelineGraphic
        activeCategory={analysis?.category ?? null}
        signalCount={signalCount}
      />

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <section className="space-y-5 rounded-xl border border-[#E4EBF2] bg-white p-6 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#102A43]">Analyze a message or call</h2>
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F4F8FC] p-0.5">
              {CHANNELS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setChannel(c.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    channel === c.id
                      ? 'bg-white text-[#102A43] shadow-xs'
                      : 'text-[#66788A] hover:text-[#142C43]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <textarea
              id="scam-input"
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t.scamInputPlaceholder}
              className="w-full rounded-xl border border-[#E4EBF2] bg-[#F4F8FC] px-4 py-3 text-sm leading-relaxed text-[#142C43] placeholder:text-[#66788A] focus:border-[#00BAF2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00BAF2]/20"
            />

            {error && (
              <p className="text-xs font-medium text-[#DF4D54]" role="alert">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={toggleVoice}
                disabled={busy}
                className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
                  isListening
                    ? 'border-[#DF4D54] bg-[#DF4D54] text-white'
                    : 'border-[#E4EBF2] bg-white text-[#142C43] hover:border-[#00BAF2] hover:text-[#0095C4]'
                }`}
              >
                {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                <span>{isListening ? 'Listening… Stop' : 'Speak situation'}</span>
              </button>

              <button
                type="submit"
                disabled={!text.trim() || busy}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#102A43] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#193b5c] disabled:cursor-not-allowed disabled:bg-[#E4EBF2] disabled:text-[#66788A]"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ScanSearch className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{busy ? 'Analyzing…' : 'Analyze message'}</span>
              </button>
            </div>
          </form>

          {analysis && analyzedText && (
            <div className="border-t border-[#E4EBF2] pt-4">
              <p className="text-xs font-semibold text-[#102A43]">Evidence highlighted in message</p>
              <div className="mt-2 rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-4 py-3 text-sm leading-relaxed text-[#142C43]">
                <HighlightedEvidence
                  text={analyzedText}
                  phrases={analysis.evidencePhrases ?? []}
                />
              </div>
              <p className="mt-2 text-[11px] text-[#66788A]">
                Engine:{' '}
                <span className="font-semibold text-[#102A43]">
                  {analysis.engineSource === 'sentinel-slm'
                    ? 'Sentinel-SLM (Fine-Tuned Model)'
                    : analysis.engineSource === 'slm-service-rules'
                      ? 'Sentinel-SLM Service (Rule Baseline)'
                      : analysis.engineSource === 'groq-free'
                        ? 'Groq Free AI'
                        : analysis.engineSource === 'openrouter-free'
                          ? 'OpenRouter Free AI'
                          : analysis.engineSource === 'openai-fallback'
                            ? 'OpenAI Fallback'
                            : analysis.engineSource === 'gemini-fallback'
                              ? 'Gemini Cloud Fallback'
                              : 'Multilingual Rule-Based Fallback'}
                </span>
                {analysis.needsReview ? ' · Status: Needs review (ambiguous context)' : ''}
                {analysis.promptInjectionDetected ? ' · Embedded prompt-injection ignored' : ''}
                {' · '}Heuristic indicator score, not a guaranteed fraud probability or verified community report.
              </p>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[#E4EBF2] bg-white p-6 xl:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#102A43]">Intelligence breakdown</h2>
            {analysis && (
              <button
                type="button"
                onClick={() =>
                  speakText(analysis.recommendation, {
                    tone: analysis.category === 'High' ? 'protective' : 'friendly',
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0095C4] hover:underline"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                Listen
              </button>
            )}
          </div>

          {!analysis ? (
            <div className="mt-6 rounded-lg bg-[#F4F8FC] px-4 py-12 text-center text-xs text-[#66788A]">
              Submit a message or click Inspect on any scan below to view the risk breakdown.
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              <RiskMeter score={analysis.score} category={analysis.category} />

              <div className="border-t border-[#E4EBF2] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#102A43]">{analysis.headline}</p>
                  <RiskLabel category={analysis.category} />
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[#102A43]">Detected indicators</h3>
                <ul className="mt-2.5 divide-y divide-[#E4EBF2] rounded-lg border border-[#E4EBF2]">
                  {(analysis.matchedPatterns && analysis.matchedPatterns.length > 0
                    ? analysis.matchedPatterns
                    : analysis.reasons.map((r, i) => ({
                        id: `r-${i}`,
                        label: r,
                        weight: 0,
                        detail: '',
                      }))
                  ).map((pattern) => (
                    <li key={pattern.id} className="px-3.5 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-[#142C43]">
                          <AlertTriangle
                            className={`h-3.5 w-3.5 shrink-0 ${
                              analysis.category === 'High'
                                ? 'text-[#DF4D54]'
                                : analysis.category === 'Medium'
                                  ? 'text-[#E8A23A]'
                                  : 'text-[#159B70]'
                            }`}
                            aria-hidden="true"
                          />
                          {pattern.label}
                        </span>
                        {pattern.weight > 0 && (
                          <span className="font-mono text-[11px] font-medium text-[#66788A] tabular-nums">
                            +{pattern.weight}
                          </span>
                        )}
                      </div>
                      {pattern.detail && (
                        <p className="mt-1 text-xs leading-relaxed text-[#66788A]">
                          {pattern.detail}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg bg-[#F4F8FC] p-4">
                <p className="text-[11px] font-semibold text-[#66788A]">Recommended action</p>
                <p className="mt-1 text-xs leading-relaxed text-[#142C43]">
                  {analysis.recommendation}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* History + Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="overflow-hidden rounded-xl border border-[#E4EBF2] bg-white lg:col-span-8">
          <div className="border-b border-[#E4EBF2] px-6 py-4">
            <h2 className="text-sm font-semibold text-[#102A43]">Scan history</h2>
            <p className="text-xs text-[#66788A]">
              {demoMode ? 'Includes simulated demo scans' : 'Synced with Firestore'}
            </p>
          </div>

          {scamScans.length === 0 ? (
            <div className="px-6 py-10 text-center text-xs text-[#66788A]">
              No scans yet. Analyze your first message above.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E4EBF2] bg-[#F4F8FC] text-xs font-medium text-[#66788A]">
                    <th className="px-5 py-3">Channel</th>
                    <th className="px-4 py-3">Excerpt</th>
                    <th className="px-4 py-3">Risk</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4EBF2]">
                  {scamScans.map((scan) => (
                    <tr key={scan.id} className="hover:bg-[#F4F8FC]/70">
                      <td className="whitespace-nowrap px-5 py-3 text-xs font-medium text-[#102A43]">
                        {scan.channel}
                      </td>
                      <td className="max-w-sm truncate px-4 py-3 text-xs text-[#66788A]">
                        {scan.text}
                      </td>
                      <td className="px-4 py-3">
                        <RiskLabel category={scan.analysis.category} score={scan.analysis.score} />
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setChannel(scan.channel);
                            setText(scan.text);
                            setAnalyzedText(scan.text);
                            setAnalysis(scan.analysis);
                          }}
                          className="whitespace-nowrap text-xs font-semibold text-[#0095C4] hover:underline"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[#E4EBF2] bg-white p-5 lg:col-span-4">
          <h2 className="text-sm font-semibold text-[#102A43]">Category split</h2>
          <p className="mt-0.5 text-xs text-[#66788A]">Across {scamScans.length} analyzed messages</p>
          {pieData.length === 0 ? (
            <div className="mt-5 rounded-lg bg-[#F4F8FC] px-4 py-10 text-center text-xs text-[#66788A]">
              Chart appears once scans exist.
            </div>
          ) : (
            <div className="mt-3">
              <div className="h-[180px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={2}
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-[#66788A]">
                {pieData.map((entry) => (
                  <span key={entry.name} className="inline-flex items-center gap-1.5">
                    <span className="font-semibold" style={{ color: entry.color }}>
                      {entry.value}
                    </span>
                    <span>{entry.name}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
