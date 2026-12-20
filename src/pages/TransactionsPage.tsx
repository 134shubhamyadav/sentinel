import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileWarning, Info, Search } from 'lucide-react';
import { RiskLabel } from '../components/RiskLabel';
import { useSentinel } from '../context/SentinelContext';
import type { RiskCategory, Transaction, TransactionStatus } from '../types';
import { formatINR } from '../utils/format';

const STATUS_STYLE: Record<TransactionStatus, string> = {
  Completed: 'text-[#16A36A]',
  Pending: 'text-[#B45309]',
  Failed: 'text-[#64748B]',
  Flagged: 'text-[#E5484D]',
};

export function TransactionsPage() {
  const { transactions } = useSentinel();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState<'All' | RiskCategory>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | TransactionStatus>('All');
  const [selected, setSelected] = useState<Transaction | null>(transactions[0] ?? null);

  const filtered = transactions.filter((tx) => {
    const matchesRisk = riskFilter === 'All' || tx.riskCategory === riskFilter;
    const matchesStatus = statusFilter === 'All' || tx.status === statusFilter;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      tx.recipient.toLowerCase().includes(q) ||
      tx.id.toLowerCase().includes(q) ||
      tx.upiId.toLowerCase().includes(q) ||
      tx.type.toLowerCase().includes(q);
    return matchesRisk && matchesStatus && matchesQuery;
  });

  const handleReportTransaction = (tx: Transaction) => {
    navigate('/complaints', {
      state: {
        prefill: {
          transactionId: tx.id,
          amount: tx.amount,
          recipient: tx.recipient,
          category:
            tx.status === 'Failed'
              ? 'Failed Payment Deduction'
              : 'Unauthorized Transaction',
          description: `Issue reported for transaction ${tx.id} (${formatINR(tx.amount)} to ${tx.recipient} on ${tx.date}).`,
        },
      },
    });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#102A43]">Transaction History</h1>
        <p className="mt-0.5 text-sm text-[#64748B]">
          Simulated Indian payment activity with explainable Sentinel risk indicators.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-[#E5EAF0] bg-white px-4 py-3 text-xs text-[#64748B]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0099CC]" aria-hidden="true" />
        <p>
          These records are <strong className="text-[#172B4D]">realistic mock data</strong> for demonstration. Paytm Sentinel is not connected to actual Paytm accounts or banking ledgers.
        </p>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search merchant, UPI ID, TXN ID..."
            aria-label="Search transactions"
            className="h-9 w-full rounded-lg border border-[#E5EAF0] bg-white pr-3 pl-9 text-xs text-[#172B4D] placeholder:text-[#64748B] focus:border-[#00BAF2] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by risk category"
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as 'All' | RiskCategory)}
            className="h-9 rounded-lg border border-[#E5EAF0] bg-white px-3 text-xs font-medium text-[#172B4D] focus:border-[#00BAF2] focus:outline-none"
          >
            <option value="All">All risk levels</option>
            <option value="High">High risk</option>
            <option value="Medium">Medium risk</option>
            <option value="Low">Low risk</option>
          </select>

          <select
            aria-label="Filter by payment status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | TransactionStatus)}
            className="h-9 rounded-lg border border-[#E5EAF0] bg-white px-3 text-xs font-medium text-[#172B4D] focus:border-[#00BAF2] focus:outline-none"
          >
            <option value="All">All statuses</option>
            <option value="Flagged">Flagged</option>
            <option value="Completed">Completed</option>
            <option value="Pending">Pending</option>
            <option value="Failed">Failed</option>
          </select>
        </div>
      </div>

      {/* Table + Detail Drawer */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <section className="overflow-hidden rounded-xl border border-[#E5EAF0] bg-white xl:col-span-8">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5EAF0] bg-[#F5F8FC] text-xs font-medium text-[#64748B]">
                  <th className="px-5 py-3">Merchant / Recipient</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Risk</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF0]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-sm text-[#64748B]">
                      No transactions match your search or filters.
                    </td>
                  </tr>
                ) : (
                  filtered.map((tx) => {
                    const isActive = selected?.id === tx.id;
                    return (
                      <tr
                        key={tx.id}
                        onClick={() => setSelected(tx)}
                        className={`cursor-pointer transition-colors ${
                          isActive ? 'bg-[#00BAF2]/8' : 'hover:bg-[#F5F8FC]'
                        }`}
                      >
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-[#172B4D]">{tx.recipient}</p>
                          <p className="font-mono text-[11px] text-[#64748B]">{tx.id}</p>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                          {tx.date}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#64748B] whitespace-nowrap">
                          {tx.type}
                        </td>
                        <td className={`px-4 py-3.5 text-xs font-semibold whitespace-nowrap ${STATUS_STYLE[tx.status]}`}>
                          {tx.status}
                        </td>
                        <td className="px-4 py-3.5">
                          <RiskLabel category={tx.riskCategory} score={tx.riskScore} />
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-sm font-semibold text-[#102A43] tabular-nums whitespace-nowrap">
                          {formatINR(tx.amount)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Transaction Details & Risk Explanation */}
        <aside className="rounded-xl border border-[#E5EAF0] bg-white p-6 xl:col-span-4">
          <h2 className="text-sm font-semibold text-[#102A43]">Transaction details</h2>

          {!selected ? (
            <p className="mt-4 text-xs text-[#64748B]">
              Click any transaction row to inspect metadata and risk explanations.
            </p>
          ) : (
            <div className="mt-4 space-y-5">
              <div className="border-b border-[#E5EAF0] pb-4">
                <p className="text-base font-bold text-[#102A43]">{selected.recipient}</p>
                <p className="font-mono text-xs text-[#64748B]">{selected.upiId}</p>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className="font-mono text-2xl font-bold text-[#102A43] tabular-nums">
                    {formatINR(selected.amount)}
                  </span>
                  <span className={`text-xs font-bold ${STATUS_STYLE[selected.status]}`}>
                    {selected.status}
                  </span>
                </div>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748B]">Transaction ID</dt>
                  <dd className="font-mono font-medium text-[#172B4D]">{selected.id}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748B]">Reference (UTR)</dt>
                  <dd className="font-mono font-medium text-[#172B4D]">{selected.referenceId}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748B]">Date &amp; time</dt>
                  <dd className="font-mono text-[#172B4D] tabular-nums">
                    {selected.date}, {selected.time}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748B]">Payment type</dt>
                  <dd className="font-medium text-[#172B4D]">{selected.type}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748B]">Location</dt>
                  <dd className="text-[#172B4D]">{selected.location}</dd>
                </div>
              </dl>

              <div className="rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#102A43]">Risk explanation</span>
                  <RiskLabel category={selected.riskCategory} score={selected.riskScore} />
                </div>
                <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#172B4D]">
                  {selected.riskReasons.map((reason, idx) => (
                    <li key={idx}>• {reason}</li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => handleReportTransaction(selected)}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#E5EAF0] bg-white px-4 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#E5484D] hover:text-[#E5484D]"
              >
                <FileWarning className="h-4 w-4" aria-hidden="true" />
                <span>Report issue with this transaction</span>
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
