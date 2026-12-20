import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Mic,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ProtectionNetworkVisual } from '../components/graphics/ProtectionNetworkVisual';
import { TrustNetworkGraphic } from '../components/graphics/TrustNetworkGraphic';
import { useSentinel } from '../context/SentinelContext';
import { UI_STRINGS } from '../data/uiStrings';
import { formatINR, getLanguageLabel } from '../utils/format';

export function OverviewPage() {
  const {
    user,
    demoMode,
    setDemoMode,
    metrics,
    settings,
    scamScans,
    transactions,
    complaints,
    communityReports,
    queueAssistantPrompt,
  } = useSentinel();
  const [prompt, setPrompt] = useState('');
  const navigate = useNavigate();
  const t = UI_STRINGS[settings.language] ?? UI_STRINGS.english;

  const firstName = (user.displayName || user.email?.split('@')[0] || 'there').split(' ')[0];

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

  const handleSuggestionClick = (question: string) => {
    queueAssistantPrompt(question, false);
    navigate('/assistant');
  };

  const handleVoiceLaunch = () => {
    queueAssistantPrompt('', true);
    navigate('/assistant');
  };

  const activityItems = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      subtitle: string;
      timestamp: string;
      route: string;
      statusText: string;
      toneColor: string;
    }> = [];

    for (const scan of scamScans.slice(0, 2)) {
      items.push({
        id: scan.id,
        title: `${scan.channel} message analyzed`,
        subtitle: scan.analysis.headline || scan.analysis.reasons[0] || scan.text.slice(0, 72),
        timestamp: scan.timestamp,
        route: '/scam-detection',
        statusText: `${scan.analysis.category} · ${scan.analysis.score}/100`,
        toneColor:
          scan.analysis.category === 'High'
            ? 'text-[#DF4D54]'
            : scan.analysis.category === 'Medium'
              ? 'text-[#B45309]'
              : 'text-[#159B70]',
      });
    }

    for (const cmp of complaints.slice(0, 2)) {
      items.push({
        id: cmp.id,
        title: `Complaint ${cmp.referenceCode}`,
        subtitle: `${cmp.category}${cmp.amount ? ` · ${formatINR(cmp.amount)}` : ''}`,
        timestamp: cmp.updatedAt,
        route: '/complaints',
        statusText: cmp.status,
        toneColor: cmp.status === 'Resolved' ? 'text-[#159B70]' : 'text-[#B45309]',
      });
    }

    for (const tx of transactions.filter((t) => t.status === 'Flagged').slice(0, 2)) {
      items.push({
        id: tx.id,
        title: `Flagged transaction: ${tx.recipient}`,
        subtitle: `${formatINR(tx.amount)} via ${tx.type}`,
        timestamp: tx.txDate,
        route: '/transactions',
        statusText: `${tx.riskCategory} risk`,
        toneColor: 'text-[#DF4D54]',
      });
    }

    return items.slice(0, 6);
  }, [complaints, scamScans, transactions]);

  const riskChartData = useMemo(() => {
    const low =
      scamScans.filter((s) => s.analysis.category === 'Low').length +
      transactions.filter((t) => t.riskCategory === 'Low').length;
    const med =
      scamScans.filter((s) => s.analysis.category === 'Medium').length +
      transactions.filter((t) => t.riskCategory === 'Medium').length;
    const high =
      scamScans.filter((s) => s.analysis.category === 'High').length +
      transactions.filter((t) => t.riskCategory === 'High').length;
    return [
      { label: 'Low', count: low, color: '#159B70' },
      { label: 'Medium', count: med, color: '#E8A23A' },
      { label: 'High', count: high, color: '#DF4D54' },
    ];
  }, [scamScans, transactions]);

  const totalInsightPoints = riskChartData.reduce((acc, item) => acc + item.count, 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-8"
    >
      {/* Editorial Greeting */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-bold tracking-[-0.03em] text-[#102A43]">
            {t.greetingPrefix}, {firstName}.
          </h1>
          <p className="mt-1 text-sm text-[#66788A]">
            {t.overviewSub}
            {demoMode && ` · ${t.demoModeLabel}`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDemoMode(!demoMode)}
          className={`h-9 rounded-lg border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            demoMode
              ? 'border-[#E8A23A]/45 bg-[#E8A23A]/10 text-[#7C4A03]'
              : 'border-[#E4EBF2] bg-white text-[#142C43] hover:bg-[#F4F8FC]'
          }`}
        >
          {demoMode ? 'Exit Demo Mode' : 'Explore Demo Scenarios'}
        </button>
      </div>

      {/* Hero Protection Panel + Subtle Architectural Grid */}
      <section className="sentinel-hero-gradient relative overflow-hidden rounded-2xl border border-[#0B1F33] text-white shadow-[0_24px_60px_-32px_rgba(11,31,51,0.75)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:linear-gradient(to_right,#fff_1px,transparent_1px),linear-gradient(to_bottom,#fff_1px,transparent_1px)] [background-size:52px_52px]"
        />
        <div className="relative z-10 grid grid-cols-1 items-center gap-6 px-7 py-9 lg:grid-cols-12 lg:px-10">
          <div className="space-y-4 lg:col-span-7">
            <div className="flex items-center gap-2 text-xs font-medium text-[#90E0F8]">
              <ShieldCheck className="h-4 w-4 text-[#00BAF2]" aria-hidden="true" />
              <span>{t.heroEyebrow}</span>
              <span aria-hidden="true">·</span>
              <span>English, हिन्दी &amp; मराठी</span>
            </div>

            <h2 className="max-w-xl text-3xl font-bold leading-[1.12] tracking-[-0.025em] sm:text-[34px]">
              {t.heroHeadline}
            </h2>

            <p className="max-w-lg text-sm leading-relaxed text-slate-300">
              {t.heroSubline}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/assistant"
                className="sentinel-accent-gradient inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-[#0B1F33] transition-transform hover:scale-[1.01] active:scale-[0.99] whitespace-nowrap shrink-0"
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
                <span>{t.talkToSentinel}</span>
              </Link>
              <Link
                to="/scam-detection"
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-4 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/12 whitespace-nowrap shrink-0"
              >
                <span>{t.analyzeMessage}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="flex justify-center lg:col-span-5 lg:justify-end">
            <ProtectionNetworkVisual />
          </div>
        </div>
      </section>

      {/* Compact Data-Driven Metrics Strip (No 4 oversized generic boxes) */}
      <section aria-label="Financial safety insights" className="border-y border-[#E4EBF2] bg-white">
        <div className="grid grid-cols-2 divide-y divide-[#E4EBF2] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <Link to="/scam-detection" className="group block px-5 py-4 transition-colors hover:bg-[#F4F8FC]">
            <p className="text-xs text-[#66788A]">Suspicious messages</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#DF4D54] tabular-nums">
              {metrics.suspiciousMessagesCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[#66788A] group-hover:text-[#0095C4]">
              {demoMode ? 'Includes simulated' : 'Analyzed live'} →
            </p>
          </Link>

          <Link to="/payee-verification" className="group block px-5 py-4 transition-colors hover:bg-[#F4F8FC]">
            <p className="text-xs text-[#66788A]">High-risk attempts</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#B45309] tabular-nums">
              {metrics.riskyPaymentsCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[#66788A] group-hover:text-[#0095C4]">
              {metrics.communityReportsCount} reports linked →
            </p>
          </Link>

          <Link to="/complaints" className="group block px-5 py-4 transition-colors hover:bg-[#F4F8FC]">
            <p className="text-xs text-[#66788A]">Active complaints</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#102A43] tabular-nums">
              {metrics.activeComplaintsCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[#66788A] group-hover:text-[#0095C4]">
              Track timeline →
            </p>
          </Link>

          <Link to="/transactions" className="group block px-5 py-4 transition-colors hover:bg-[#F4F8FC]">
            <p className="text-xs text-[#66788A]">Transactions monitored</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[#159B70] tabular-nums">
              {metrics.monitoredTransactionsCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[#66788A] group-hover:text-[#0095C4]">
              Manual or CSV →
            </p>
          </Link>
        </div>
      </section>

      {/* Conversational Assistant Preview */}
      <section className="rounded-2xl border border-[#E4EBF2] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#102A43]">{t.askTitle}</h2>
            <p className="mt-0.5 text-xs text-[#66788A]">
              {getLanguageLabel(settings.language)}
              {!settings.autoDetectLanguage ? ' · Locked' : ' · Auto-detect'}
            </p>
          </div>
          <Link to="/assistant" className="text-xs font-semibold text-[#0095C4] hover:underline">
            Open voice cockpit
          </Link>
        </div>

        <form onSubmit={handleAskSubmit} className="mt-4 flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleVoiceLaunch}
            aria-label="Start voice conversation with Sentinel"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#E4EBF2] bg-[#F4F8FC] text-[#102A43] transition-colors hover:border-[#00BAF2] hover:bg-[#00BAF2]/10 hover:text-[#0095C4]"
          >
            <Mic className="h-5 w-5" aria-hidden="true" />
          </button>
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={t.askPlaceholder}
            aria-label={t.askPlaceholder}
            className="h-12 flex-1 rounded-xl border border-[#E4EBF2] bg-[#F4F8FC] px-4 text-sm text-[#142C43] placeholder:text-[#66788A] focus:border-[#00BAF2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00BAF2]/20"
          />
          <button
            type="submit"
            className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#0B1F33] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#193b5c] whitespace-nowrap shrink-0"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{t.askButton}</span>
          </button>
        </form>

        <div className="mt-4 flex flex-wrap gap-2">
          {t.suggestedQuestions.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => handleSuggestionClick(q)}
              className="rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 py-1.5 text-xs font-medium text-[#142C43] transition-colors hover:border-[#00BAF2] hover:bg-white hover:text-[#0095C4]"
            >
              {q}
            </button>
          ))}
        </div>
      </section>

      {/* Activity Timeline + Fraud Insight Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-[#E4EBF2] bg-white lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#E4EBF2] px-6 py-4">
            <h2 className="text-sm font-semibold text-[#102A43]">Recent activity</h2>
            <Link to="/transactions" className="text-xs font-medium text-[#0095C4] hover:underline">
              View all transactions
            </Link>
          </div>
          {activityItems.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-semibold text-[#102A43]">No activity recorded yet</p>
              <p className="mt-1 max-w-md mx-auto text-xs leading-relaxed text-[#66788A]">
                Scan a suspicious message, verify a UPI payee, log a transaction, or enable Demo Mode to walk through sample scenarios.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E4EBF2]">
              {activityItems.map((item) => (
                <li key={item.id}>
                  <Link
                    to={item.route}
                    className="flex items-start justify-between gap-4 px-6 py-4 transition-colors hover:bg-[#F4F8FC]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#142C43]">{item.title}</p>
                      <p className="mt-0.5 truncate text-xs text-[#66788A]">{item.subtitle}</p>
                      <p className="mt-1 font-mono text-[11px] text-[#66788A] tabular-nums">
                        {item.timestamp}
                      </p>
                    </div>
                    <span className={`shrink-0 text-xs font-semibold tabular-nums ${item.toneColor}`}>
                      {item.statusText}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-5 rounded-xl border border-[#E4EBF2] bg-white p-6 lg:col-span-5">
          <div>
            <h2 className="text-sm font-semibold text-[#102A43]">Risk distribution</h2>
            <p className="mt-0.5 text-xs text-[#66788A]">
              {demoMode ? 'Includes simulated demo records' : 'Derived from your live scans & transactions'}
            </p>
          </div>

          {totalInsightPoints === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-lg bg-[#F4F8FC] px-4 py-10 text-center text-xs text-[#66788A]">
              Not enough data yet. Run a scan or add transactions to view your risk breakdown.
            </div>
          ) : (
            <div className="h-[190px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={riskChartData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#66788A', fontSize: 12 }}
                    axisLine={{ stroke: '#E4EBF2' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#66788A', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F4F8FC' }}
                    contentStyle={{
                      borderRadius: 8,
                      borderColor: '#E4EBF2',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={48}>
                    {riskChartData.map((entry) => (
                      <Cell key={entry.label} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <TrustNetworkGraphic reportCount={communityReports.length} />

          <p className="text-xs leading-relaxed text-[#66788A]">
            Emergency fraud helpline: contact your bank immediately and dial{' '}
            <span className="font-mono font-semibold text-[#102A43]">1930</span>.
          </p>
        </section>
      </div>
    </motion.div>
  );
}
