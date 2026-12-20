import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, LifeBuoy } from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import { SECURITY_EDUCATION_TOPICS } from '../data/educationContent';

export function EducationPage() {
  const { queueAssistantPrompt } = useSentinel();
  const navigate = useNavigate();
  const [activeId, setActiveId] = useState(SECURITY_EDUCATION_TOPICS[0].id);

  const active =
    SECURITY_EDUCATION_TOPICS.find((t) => t.id === activeId) ?? SECURITY_EDUCATION_TOPICS[0];

  const handleTestInAssistant = (prompt: string) => {
    queueAssistantPrompt(prompt, false);
    navigate('/assistant');
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#102A43]">Security Education</h1>
        <p className="mt-0.5 text-sm text-[#64748B]">
          Practical, bite-sized guides on recognizing and stopping common Indian payment scams.
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Topic Selector List */}
        <nav
          aria-label="Security education topics"
          className="overflow-hidden rounded-xl border border-[#E5EAF0] bg-white lg:col-span-4"
        >
          <ul className="divide-y divide-[#E5EAF0]">
            {SECURITY_EDUCATION_TOPICS.map((topic) => {
              const selected = topic.id === active.id;
              return (
                <li key={topic.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(topic.id)}
                    className={`block w-full px-5 py-4 text-left transition-colors ${
                      selected ? 'bg-[#00BAF2]/10' : 'hover:bg-[#F5F8FC]'
                    }`}
                  >
                    <p className="text-[11px] font-medium text-[#0099CC]">{topic.riskTag}</p>
                    <p className={`mt-0.5 text-sm font-semibold ${selected ? 'text-[#102A43]' : 'text-[#172B4D]'}`}>
                      {topic.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[#64748B]">{topic.subtitle}</p>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Active Guide Content */}
        <article className="space-y-6 rounded-xl border border-[#E5EAF0] bg-white p-6 lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5EAF0] pb-5">
            <div>
              <p className="text-xs font-semibold text-[#0099CC]">{active.riskTag}</p>
              <h2 className="mt-1 text-xl font-bold text-[#102A43]">{active.title}</h2>
              <p className="mt-1 text-sm text-[#64748B]">{active.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => handleTestInAssistant(active.testPrompt)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#102A43] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#193b5c] whitespace-nowrap shrink-0"
            >
              <span>Test example in Assistant</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#102A43]">How the scam works</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#172B4D]">{active.howItWorks}</p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#E5484D]">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                <span>Warning signs</span>
              </div>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#172B4D]">
                {active.warningSigns.map((item, idx) => (
                  <li key={idx}>• {item}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#16A36A]">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>How to stay safe</span>
              </div>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#172B4D]">
                {active.howToStaySafe.map((item, idx) => (
                  <li key={idx}>• {item}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-lg border border-[#00BAF2]/30 bg-[#00BAF2]/6 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#102A43]">
              <LifeBuoy className="h-4 w-4 text-[#0099CC]" aria-hidden="true" />
              <span>What to do if affected</span>
            </div>
            <ol className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#172B4D]">
              {active.ifAffected.map((step, idx) => (
                <li key={idx}>
                  <span className="font-mono font-semibold text-[#102A43]">{idx + 1}.</span> {step}
                </li>
              ))}
            </ol>
          </div>
        </article>
      </div>
    </div>
  );
}
