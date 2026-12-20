import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  LifeBuoy,
  MessageSquareWarning,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import { SECURITY_EDUCATION_TOPICS } from '../data/educationContent';

export function EducationPage() {
  const { queueAssistantPrompt } = useSentinel();
  const navigate = useNavigate();
  const [activeId, setActiveId] = useState(SECURITY_EDUCATION_TOPICS[0].id);

  const active =
    SECURITY_EDUCATION_TOPICS.find((t) => t.id === activeId) ?? SECURITY_EDUCATION_TOPICS[0];

  const handleTryScenario = (prompt: string) => {
    queueAssistantPrompt(prompt, false);
    navigate('/assistant');
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#102A43]">Security Education</h1>
          <p className="mt-1 text-sm text-[#66788A]">
            {SECURITY_EDUCATION_TOPICS.length} practical guides on recognizing and stopping common
            Indian payment scams.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Topic Selector */}
        <nav
          aria-label="Security education topics"
          className="overflow-hidden rounded-xl border border-[#E4EBF2] bg-white lg:col-span-4"
        >
          <div className="border-b border-[#E4EBF2] px-5 py-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#66788A]">
              Scam Library ({SECURITY_EDUCATION_TOPICS.length})
            </h2>
          </div>
          <ul className="divide-y divide-[#E4EBF2]">
            {SECURITY_EDUCATION_TOPICS.map((topic, idx) => {
              const selected = topic.id === active.id;
              return (
                <li key={topic.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(topic.id)}
                    className={`block w-full px-5 py-3.5 text-left transition-colors ${
                      selected ? 'bg-[#00BAF2]/8' : 'hover:bg-[#F4F8FC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#0077A3]">
                        {topic.riskTag}
                      </span>
                      <span className="font-mono text-[10px] text-[#94A3B8] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <p
                      className={`mt-0.5 text-sm font-semibold ${
                        selected ? 'text-[#102A43]' : 'text-[#142C43]'
                      }`}
                    >
                      {topic.title}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-[#66788A]">{topic.subtitle}</p>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Active Guide Content */}
        <article className="space-y-6 rounded-xl border border-[#E4EBF2] bg-white p-6 lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4EBF2] pb-5">
            <div>
              <p className="text-xs font-semibold text-[#0077A3]">{active.riskTag}</p>
              <h2 className="mt-1 text-xl font-bold tracking-tight text-[#102A43]">
                {active.title}
              </h2>
              <p className="mt-1 text-sm text-[#66788A]">{active.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => handleTryScenario(active.testPrompt)}
              className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#102A43] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#193b5c]"
            >
              <span>Try this scenario with Sentinel</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* 3-Step Visual Storytelling Strip */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E4EBF2] bg-[#F4F8FC] p-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[#0077A3]">
                <MessageSquareWarning className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider">
                  1. Bait / Trigger
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#142C43]">
                {active.warningSigns[0] || active.subtitle}
              </p>
            </div>
            <div className="space-y-1.5 border-t border-[#E4EBF2] pt-3 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
              <div className="flex items-center gap-2 text-[#B45309]">
                <Zap className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider">
                  2. Pressure Tactic
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#142C43]">
                {active.warningSigns[1] || 'Urgency pushes you to act before checking facts.'}
              </p>
            </div>
            <div className="space-y-1.5 border-t border-[#E4EBF2] pt-3 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
              <div className="flex items-center gap-2 text-[#159B70]">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider">
                  3. Safe Action
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#142C43]">
                {active.howToStaySafe[0] || 'Pause, verify officially, and never share OTP or PIN.'}
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#102A43]">How the scam works</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#142C43]">{active.howItWorks}</p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-[#E4EBF2] bg-[#F4F8FC] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#DF4D54]">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <span>Warning signs</span>
              </div>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#142C43]">
                {active.warningSigns.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#DF4D54]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-[#E4EBF2] bg-[#F4F8FC] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#159B70]">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>How to stay safe</span>
              </div>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#142C43]">
                {active.howToStaySafe.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#159B70]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-xl border border-[#00BAF2]/25 bg-[#00BAF2]/6 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#102A43]">
              <LifeBuoy className="h-4 w-4 text-[#0082B3]" aria-hidden="true" />
              <span>What to do if affected</span>
            </div>
            <ol className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#142C43]">
              {active.ifAffected.map((step, idx) => (
                <li key={idx}>
                  <span className="font-mono font-semibold text-[#102A43] tabular-nums">
                    {idx + 1}.
                  </span>{' '}
                  {step}
                </li>
              ))}
            </ol>
          </div>
        </article>
      </div>
    </div>
  );
}
