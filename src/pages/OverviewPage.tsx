import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ClipboardList,
  FileWarning,
  Mic,
  ScanSearch,
  Send,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { RiskLabel } from '../components/RiskLabel';
import { useSentinel } from '../context/SentinelContext';
import { JUDGE_DEMO_SCENARIOS } from '../data/testCases';
import { formatINR } from '../utils/format';

export function OverviewPage() {
  const {
    metrics,
    scamScans,
    transactions,
    complaints,
    queueAssistantPrompt,
  } = useSentinel();
  const [prompt, setPrompt] = useState('');
  const [demoOpen, setDemoOpen] = useState(false);
  const navigate = useNavigate();
  const demoRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOutsideClick = (event: MouseEvent) => {
      if (demoRef.current && !demoRef.current.contains(event.target as Node)) {
        setDemoOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const handleAskSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = prompt.trim();
    if (!cleaned) {
      navigate('/assistant');
      return;
    }
    queueAssistantPrompt(cleaned, false);
    navigate('/assistant');
  };

  const handleVoiceLaunch = () => {
    queueAssistantPrompt('', true);
    navigate('/assistant');
  };

  const handleLoadDemo = (scenarioPrompt: string) => {
    setDemoOpen(false);
    queueAssistantPrompt(scenarioPrompt, false);
    navigate('/assistant');
  };

  // Derive recent security activity strictly from live application state
  const activityItems = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      subtitle: string;
      timestamp: string;
      route: string;
      tone: 'danger' | 'warning' | 'info' | 'success';
      badgeText: string;
    }> = [];

    if (scamScans[0]) {
      const topScan = scamScans[0];
      items.push({
        id: topScan.id,
        title: `${topScan.channel} message scanned (${topScan.analysis.category} risk)`,
        subtitle: topScan.analysis.reasons[0] ?? topScan.text.slice(0, 72),
        timestamp: topScan.timestamp,
        route: '/scam-detection',
        tone: topScan.analysis.category === 'High' ? 'danger' : topScan.analysis.category === 'Medium' ? 'warning' : 'success',
        badgeText: `${topScan.analysis.score}/100`,
      });
    }

    const activeComplaint = complaints.find((c) => c.status !== 'Resolved');
    if (activeComplaint) {
      items.push({
        id: activeComplaint.id,
        title: `Complaint ${activeComplaint.id} · ${activeComplaint.status}`,
        subtitle: `${activeComplaint.category}${activeComplaint.amount ? ` · ${formatINR(activeComplaint.amount)}` : ''}`,
        timestamp: activeComplaint.updatedAt,
        route: '/complaints',
        tone: 'warning',
        badgeText: activeComplaint.status,
      });
    }

    const flaggedTxs = transactions.filter((t) => t.status === 'Flagged').slice(0, 2);
    for (const tx of flaggedTxs) {
      items.push({
        id: tx.id,
        title: `Payment flagged: ${tx.recipient}`,
        subtitle: `${formatINR(tx.amount)} via ${tx.type} · ${tx.riskReasons[0]}`,
        timestamp: `${tx.date}, ${tx.time}`,
        route: '/transactions',
        tone: tx.riskCategory === 'High' ? 'danger' : 'warning',
        badgeText: `${tx.riskCategory} risk`,
      });
    }

    const resolvedComplaint = complaints.find((c) => c.status === 'Resolved');
    if (resolvedComplaint) {
      items.push({
        id: resolvedComplaint.id,
        title: `Complaint ${resolvedComplaint.id} resolved`,
        subtitle: `${resolvedComplaint.category}${resolvedComplaint.amount ? ` · ${formatINR(resolvedComplaint.amount)}` : ''} (illustrative)`,
        timestamp: resolvedComplaint.updatedAt,
        route: '/complaints',
        tone: 'success',
        badgeText: 'Resolved',
      });
    }

    return items.slice(0, 5);
  }, [complaints, scamScans, transactions]);

  const toneBar = {
    danger: 'text-[#E5484D] bg-[#E5484D]/10',
    warning: 'text-[#B45309] bg-[#F59E0B]/15',
    info: 'text-[#0099CC] bg-[#00BAF2]/12',
    success: 'text-[#16A36A] bg-[#16A36A]/10',
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Greeting & Discreet Demo Trigger */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#102A43]">
            Good morning, Shubham
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Your financial safety, all in one place.
          </p>
        </div>

        <div ref={demoRef} className="relative">
          <button
            type="button"
            onClick={() => setDemoOpen((prev) => !prev)}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E5EAF0] bg-white px-3.5 text-xs font-semibold text-[#172B4D] transition-colors hover:border-[#00BAF2] hover:text-[#102A43] whitespace-nowrap shrink-0"
          >
            <span>Load Demo Scenario</span>
            <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
          </button>

          {demoOpen && (
            <div className="absolute right-0 z-20 mt-2 w-80 overflow-hidden rounded-xl border border-[#E5EAF0] bg-white shadow-lg">
              <div className="border-b border-[#E5EAF0] bg-[#F5F8FC] px-4 py-2.5">
                <p className="text-[11px] font-semibold text-[#102A43]">
                  Judge Demonstration Mode
                </p>
                <p className="text-[11px] text-[#64748B]">
                  Runs offline rule engines inside Sentinel Assistant
                </p>
              </div>
              <div className="divide-y divide-[#E5EAF0]">
                {JUDGE_DEMO_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => handleLoadDemo(sc.prompt)}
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
      </div>

      {/* Prominent Security Status Section + Live Derived Metrics */}
      <section className="overflow-hidden rounded-xl border border-[#E5EAF0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5EAF0] bg-[#102A43] px-6 py-5 text-white">
          <div className="flex items-start gap-3.5">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#00BAF2]/15 text-[#00BAF2]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-semibold tracking-tight">
                You&apos;re protected with Sentinel
              </h2>
              <p className="mt-0.5 text-xs text-slate-300">
                Scam hone se pehle bolke pucho. Hone ke baad bolke complaint karo.
              </p>
            </div>
          </div>
          <Link
            to="/assistant"
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#00BAF2] px-4 text-xs font-semibold text-[#102A43] transition-colors hover:bg-[#33C8F5] whitespace-nowrap shrink-0"
          >
            <span>Open Assistant</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-2 divide-y divide-[#E5EAF0] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <Link
            to="/scam-detection"
            className="group block px-6 py-5 transition-colors hover:bg-[#F5F8FC]"
          >
            <p className="text-xs font-medium text-[#64748B]">Suspicious messages detected</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-[#E5484D] tabular-nums">
              {metrics.suspiciousMessagesCount}
            </p>
            <p className="mt-1 text-[11px] text-[#64748B] group-hover:text-[#0099CC]">
              Review scanned alerts →
            </p>
          </Link>

          <Link
            to="/payee-verification"
            className="group block px-6 py-5 transition-colors hover:bg-[#F5F8FC]"
          >
            <p className="text-xs font-medium text-[#64748B]">Risky payments flagged</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-[#B45309] tabular-nums">
              {metrics.riskyPaymentsCount}
            </p>
            <p className="mt-1 text-[11px] text-[#64748B] group-hover:text-[#0099CC]">
              Verify recipients →
            </p>
          </Link>

          <Link
            to="/complaints"
            className="group block px-6 py-5 transition-colors hover:bg-[#F5F8FC]"
          >
            <p className="text-xs font-medium text-[#64748B]">Complaints active</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-[#102A43] tabular-nums">
              {metrics.activeComplaintsCount}
            </p>
            <p className="mt-1 text-[11px] text-[#64748B] group-hover:text-[#0099CC]">
              Open live tracker →
            </p>
          </Link>

          <Link
            to="/transactions"
            className="group block px-6 py-5 transition-colors hover:bg-[#F5F8FC]"
          >
            <p className="text-xs font-medium text-[#64748B]">Transactions monitored</p>
            <p className="mt-1.5 font-mono text-2xl font-bold text-[#16A36A] tabular-nums">
              {metrics.monitoredTransactionsCount}
            </p>
            <p className="mt-1 text-[11px] text-[#64748B] group-hover:text-[#0099CC]">
              View history →
            </p>
          </Link>
        </div>
      </section>

      {/* Prominent Conversational CTA */}
      <section className="rounded-xl border border-[#E5EAF0] bg-white p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#102A43]">
              Need help with something?
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Speak or type in Hindi, Hinglish, Marathi, or English.
            </p>
          </div>
          <span className="text-[11px] text-[#64748B]">
            Simulated local prototype · No real account access
          </span>
        </div>

        <form onSubmit={handleAskSubmit} className="mt-4 flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleVoiceLaunch}
            aria-label="Speak with Sentinel"
            title="Start voice input in Sentinel Assistant"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] text-[#102A43] transition-colors hover:border-[#00BAF2] hover:bg-[#00BAF2]/10 hover:text-[#0099CC]"
          >
            <Mic className="h-5 w-5" aria-hidden="true" />
          </button>

          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask Sentinel anything about your money..."
            aria-label="Ask Sentinel anything about your money"
            className="h-11 flex-1 rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] px-4 text-sm text-[#172B4D] placeholder:text-[#64748B] focus:border-[#00BAF2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00BAF2]/20"
          />

          <button
            type="submit"
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#00BAF2] px-5 text-sm font-semibold text-[#102A43] transition-colors hover:bg-[#00a6d9] whitespace-nowrap shrink-0"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Ask</span>
          </button>
        </form>

        {/* Quick Actions */}
        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[#E5EAF0] pt-5 md:grid-cols-3">
          <Link
            to="/scam-detection"
            className="group flex items-start gap-3 rounded-lg border border-[#E5EAF0] bg-[#F5F8FC]/60 p-4 transition-colors hover:border-[#00BAF2] hover:bg-white"
          >
            <ScanSearch className="mt-0.5 h-5 w-5 shrink-0 text-[#0099CC]" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-[#102A43] group-hover:text-[#0099CC]">
                Check a suspicious message
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Paste SMS, WhatsApp, or call details for instant heuristic analysis.
              </p>
            </div>
          </Link>

          <Link
            to="/payee-verification"
            className="group flex items-start gap-3 rounded-lg border border-[#E5EAF0] bg-[#F5F8FC]/60 p-4 transition-colors hover:border-[#00BAF2] hover:bg-white"
          >
            <UserCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#0099CC]" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-[#102A43] group-hover:text-[#0099CC]">
                Verify a payment recipient
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Check history, verification tier, and unusual transfer amounts.
              </p>
            </div>
          </Link>

          <Link
            to="/complaints"
            className="group flex items-start gap-3 rounded-lg border border-[#E5EAF0] bg-[#F5F8FC]/60 p-4 transition-colors hover:border-[#00BAF2] hover:bg-white"
          >
            <FileWarning className="mt-0.5 h-5 w-5 shrink-0 text-[#0099CC]" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-[#102A43] group-hover:text-[#0099CC]">
                Report a transaction problem
              </p>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Register a complaint ID and follow Received → Under Review → Resolved.
              </p>
            </div>
          </Link>
        </div>
      </section>

      {/* Bottom Split: Recent Activity Timeline & High-Attention Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-[#E5EAF0] bg-white lg:col-span-8">
          <div className="flex items-center justify-between border-b border-[#E5EAF0] px-6 py-4">
            <h2 className="text-sm font-semibold text-[#102A43]">Recent security activity</h2>
            <Link to="/transactions" className="text-xs font-medium text-[#0099CC] hover:underline">
              View all transactions
            </Link>
          </div>
          <ul className="divide-y divide-[#E5EAF0]">
            {activityItems.map((item) => (
              <li key={item.id}>
                <Link
                  to={item.route}
                  className="flex items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-[#F5F8FC]"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${toneBar[item.tone]}`}
                    >
                      {item.tone === 'danger' ? (
                        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                      ) : item.tone === 'warning' ? (
                        <ClipboardList className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#172B4D]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#64748B]">
                        {item.subtitle}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-[#64748B] tabular-nums">
                        {item.timestamp}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold whitespace-nowrap shrink-0 tabular-nums ${toneBar[item.tone]}`}
                  >
                    {item.badgeText}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col justify-between rounded-xl border border-[#E5EAF0] bg-white p-6 lg:col-span-4">
          <div>
            <h2 className="text-sm font-semibold text-[#102A43]">Recent flagged transfers</h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Derived from simulated transaction history
            </p>

            <div className="mt-4 divide-y divide-[#E5EAF0]">
              {transactions
                .filter((t) => t.status === 'Flagged')
                .map((tx) => (
                  <Link
                    key={tx.id}
                    to="/transactions"
                    className="block py-3.5 transition-colors first:pt-1 hover:opacity-80"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#172B4D]">
                        {tx.recipient}
                      </span>
                      <span className="font-mono text-sm font-semibold text-[#102A43] tabular-nums">
                        {formatINR(tx.amount)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <RiskLabel category={tx.riskCategory} score={tx.riskScore} />
                      <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                        {tx.date}
                      </span>
                    </div>
                  </Link>
                ))}
            </div>
          </div>

          <div className="mt-5 rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] p-3.5 text-xs leading-relaxed text-[#64748B]">
            <span className="font-semibold text-[#102A43]">Emergency fraud help:</span> For unauthorized transactions, contact your bank immediately and call{' '}
            <span className="font-mono font-semibold text-[#102A43]">1930</span> (National Cybercrime Helpline).
          </div>
        </section>
      </div>
    </div>
  );
}
