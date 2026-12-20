import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  FileSpreadsheet,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { RiskLabel } from '../components/RiskLabel';
import { useSentinel } from '../context/SentinelContext';
import { parseTransactionsCsv } from '../services/csvParser';
import type { Transaction, TransactionStatus, TransactionType } from '../types';
import { formatINR } from '../utils/format';

type FilterTab = 'All' | 'Flagged' | 'High' | 'Completed' | 'Pending' | 'Failed';

const TX_TYPES: TransactionType[] = ['UPI', 'Merchant QR', 'Bill Pay', 'Bank Transfer'];
const TX_STATUSES: TransactionStatus[] = ['Completed', 'Pending', 'Failed', 'Flagged'];

export function TransactionsPage() {
  const { transactions, addManualTransaction, importCsvTransactions, deleteTransaction } =
    useSentinel();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [filter, setFilter] = useState<FilterTab>('All');
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [importing, setImporting] = useState(false);

  // Add manual transaction modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [recipient, setRecipient] = useState('');
  const [upiId, setUpiId] = useState('');
  const [amount, setAmount] = useState('');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [referenceId, setReferenceId] = useState('');
  const [type, setType] = useState<TransactionType>('UPI');
  const [status, setStatus] = useState<TransactionStatus>('Completed');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filter === 'Flagged' && tx.status !== 'Flagged') return false;
      if (filter === 'High' && tx.riskCategory !== 'High') return false;
      if (filter === 'Completed' && tx.status !== 'Completed') return false;
      if (filter === 'Pending' && tx.status !== 'Pending') return false;
      if (filter === 'Failed' && tx.status !== 'Failed') return false;
      if (dateFilter && !tx.txDate.startsWith(dateFilter)) return false;
      if (!q) return true;
      return (
        tx.recipient.toLowerCase().includes(q) ||
        tx.upiId.toLowerCase().includes(q) ||
        tx.referenceId.toLowerCase().includes(q) ||
        tx.note.toLowerCase().includes(q)
      );
    });
  }, [dateFilter, filter, search, transactions]);

  const riskChartData = useMemo(() => {
    const counts = { Low: 0, Medium: 0, High: 0 };
    transactions.forEach((tx) => {
      counts[tx.riskCategory] = (counts[tx.riskCategory] ?? 0) + 1;
    });
    return [
      { name: 'Low Risk', count: counts.Low, color: '#159B70' },
      { name: 'Medium', count: counts.Medium, color: '#E8A23A' },
      { name: 'High Risk', count: counts.High, color: '#DF4D54' },
    ];
  }, [transactions]);

  const totalVolume = useMemo(
    () => transactions.reduce((sum, tx) => sum + tx.amount, 0),
    [transactions],
  );
  const flaggedCount = useMemo(
    () => transactions.filter((tx) => tx.status === 'Flagged' || tx.riskCategory === 'High').length,
    [transactions],
  );

  const selected: Transaction | null =
    transactions.find((t) => t.id === selectedId) ?? filtered[0] ?? null;

  const handleCsvChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBanner(null);
    setImporting(true);
    try {
      const content = await file.text();
      const rows = parseTransactionsCsv(content);
      const importedCount = await importCsvTransactions(rows);
      setBanner({
        type: 'ok',
        text: `Imported ${importedCount} transaction(s) from ${file.name} and screened against live community fraud signals.`,
      });
    } catch (error) {
      setBanner({
        type: 'err',
        text: error instanceof Error ? error.message : 'Unable to import CSV file.',
      });
    } finally {
      setImporting(false);
    }
  };

  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    const numericAmt = Number(amount.replace(/[₹,\s]/g, ''));
    if (!recipient.trim() || !Number.isFinite(numericAmt) || numericAmt <= 0) {
      setBanner({ type: 'err', text: 'Enter a valid recipient name and amount.' });
      return;
    }

    setSaving(true);
    try {
      const created = await addManualTransaction({
        referenceId: referenceId.trim() || `MAN-${Date.now().toString().slice(-6)}`,
        recipient: recipient.trim(),
        upiId: upiId.trim(),
        amount: Math.round(numericAmt),
        txDate: txDate || new Date().toISOString().slice(0, 10),
        type,
        status,
        note: note.trim(),
      });
      setSelectedId(created.id);
      setShowAddModal(false);
      setRecipient('');
      setUpiId('');
      setAmount('');
      setReferenceId('');
      setNote('');
      setBanner({
        type: 'ok',
        text: `Transaction saved (${created.riskCategory} risk score ${created.riskScore}/100).`,
      });
    } catch (error) {
      setBanner({
        type: 'err',
        text: error instanceof Error ? error.message : 'Could not save transaction.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReportIssue = (tx: Transaction) => {
    navigate('/complaints', {
      state: {
        prefill: {
          category:
            tx.status === 'Failed'
              ? 'Failed Payment Deduction'
              : tx.riskCategory === 'High'
                ? 'Unauthorized Transaction'
                : 'Other Payment Issue',
          transactionId: tx.referenceId,
          amount: tx.amount,
          recipient: tx.recipient,
          description: `Issue with ${tx.type} payment of ${formatINR(tx.amount)} to ${tx.recipient}${tx.upiId ? ` (${tx.upiId})` : ''} on ${tx.txDate}.`,
        },
      },
    });
  };

  const statusTextColor = (s: TransactionStatus) => {
    switch (s) {
      case 'Completed':
        return 'text-[#159B70]';
      case 'Flagged':
      case 'Failed':
        return 'text-[#DF4D54]';
      case 'Pending':
        return 'text-[#B45309]';
    }
  };

  const filterTabs: FilterTab[] = ['All', 'Flagged', 'High', 'Completed', 'Pending', 'Failed'];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#102A43]">Transaction History</h1>
          <p className="mt-1 text-sm text-[#66788A]">
            Log payments manually or upload a UPI/bank CSV statement to screen risk against live
            fraud reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => void handleCsvChange(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#E4EBF2] bg-white px-3.5 text-xs font-semibold text-[#102A43] transition-colors hover:bg-[#F4F8FC] disabled:opacity-60"
          >
            {importing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Import CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#102A43] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#193b5c]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add transaction</span>
          </button>
        </div>
      </div>

      {/* Transparency note */}
      <div className="flex items-start gap-2.5 rounded-xl border border-[#E4EBF2] bg-white px-4 py-3 text-xs text-[#66788A]">
        <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-[#00BAF2]" aria-hidden="true" />
        <p className="leading-relaxed">
          No external bank or wallet ledger API is connected. Entries shown here are records you add
          manually or import from your own CSV export (
          <span className="font-mono text-[#102A43]">date, recipient, upi_id, amount, ref, status</span>
          ). Each entry is automatically checked against community fraud reports and your spend
          baseline.
        </p>
      </div>

      {banner && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs font-medium ${
            banner.type === 'ok'
              ? 'border-[#159B70]/30 bg-[#159B70]/8 text-[#102A43]'
              : 'border-[#DF4D54]/30 bg-[#DF4D54]/8 text-[#DF4D54]'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-[#66788A] hover:text-[#102A43]"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Risk overview summary & chart (shown only when real/demo data exists) */}
      {transactions.length > 0 && (
        <section className="grid grid-cols-1 gap-6 rounded-xl border border-[#E4EBF2] bg-white p-5 lg:grid-cols-12">
          <div className="flex flex-col justify-between gap-4 lg:col-span-5">
            <div>
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#66788A]">
                Risk Overview
              </h2>
              <p className="mt-1 text-sm text-[#142C43]">
                Breakdown of your {transactions.length} monitored transaction
                {transactions.length === 1 ? '' : 's'}.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4 border-t border-[#E4EBF2] pt-4">
              <div>
                <p className="text-[11px] font-medium text-[#66788A]">Total Volume</p>
                <p className="mt-0.5 font-mono text-lg font-bold text-[#102A43] tabular-nums">
                  {formatINR(totalVolume)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#66788A]">Flagged / High Risk</p>
                <p
                  className={`mt-0.5 font-mono text-lg font-bold tabular-nums ${
                    flaggedCount > 0 ? 'text-[#DF4D54]' : 'text-[#159B70]'
                  }`}
                >
                  {flaggedCount}
                </p>
              </div>
            </div>
          </div>

          <div className="h-36 lg:col-span-7">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={riskChartData}
                layout="vertical"
                margin={{ top: 4, right: 20, bottom: 4, left: 10 }}
              >
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#66788A' }}
                  axisLine={{ stroke: '#E4EBF2' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={76}
                  tick={{ fontSize: 11, fill: '#142C43', fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F4F8FC' }}
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #E4EBF2',
                    fontSize: 12,
                    color: '#102A43',
                  }}
                />
                <Bar dataKey="count" radius={[0, 4, 4, 0]} barSize={18}>
                  {riskChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Filters, Date & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterTabs.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`h-8 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filter === tab
                  ? 'bg-[#102A43] text-white'
                  : 'border border-[#E4EBF2] bg-white text-[#66788A] hover:text-[#102A43]'
              }`}
            >
              {tab === 'High' ? 'High Risk' : tab}
            </button>
          ))}
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative flex-1 sm:flex-none">
            <Calendar
              className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#66788A]"
              aria-hidden="true"
            />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter transactions by date"
              className="h-8 w-full rounded-lg border border-[#E4EBF2] bg-white pl-8 pr-2 text-xs text-[#142C43] focus:border-[#00BAF2] focus:outline-none sm:w-40"
            />
          </div>
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="h-8 rounded-lg border border-[#E4EBF2] bg-white px-2 text-[11px] font-semibold text-[#66788A] hover:text-[#102A43]"
              aria-label="Clear date filter"
            >
              Clear
            </button>
          )}
          <div className="relative w-full sm:w-60">
            <Search
              className="pointer-events-none absolute left-3 top-2 h-3.5 w-3.5 text-[#66788A]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search recipient, UPI, ref…"
              className="h-8 w-full rounded-lg border border-[#E4EBF2] bg-white pl-8 pr-3 text-xs text-[#142C43] placeholder:text-[#66788A] focus:border-[#00BAF2] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Main Content */}
      {transactions.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-xl border border-[#E4EBF2] bg-white px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F4F8FC] text-[#00BAF2]">
            <FileSpreadsheet className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-sm font-semibold text-[#102A43]">No transactions logged yet</h2>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#66788A]">
            Add a single payment manually or import a CSV statement from your bank/UPI app. Sentinel
            saves it privately and flags any risk signals.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#E4EBF2] bg-white px-4 text-xs font-semibold text-[#102A43] hover:bg-[#F4F8FC]"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload CSV statement</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#102A43] px-4 text-xs font-semibold text-white hover:bg-[#193b5c]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add manual entry</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Table */}
          <section className="overflow-hidden rounded-xl border border-[#E4EBF2] bg-white lg:col-span-8">
            {filtered.length === 0 ? (
              <div className="px-5 py-12 text-center text-xs text-[#66788A]">
                No transactions match the current filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E4EBF2] bg-[#F4F8FC] text-[11px] font-semibold uppercase tracking-wider text-[#66788A]">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Recipient</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Risk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4EBF2]">
                    {filtered.map((tx) => {
                      const isActive = tx.id === selected?.id;
                      const isDemo = tx.ownerId === 'demo';
                      return (
                        <tr
                          key={tx.id}
                          onClick={() => setSelectedId(tx.id)}
                          className={`cursor-pointer transition-colors ${
                            isActive ? 'bg-[#00BAF2]/8' : 'hover:bg-[#F4F8FC]'
                          }`}
                        >
                          <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-[#66788A] tabular-nums">
                            {tx.txDate}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#102A43]">{tx.recipient}</p>
                            <p className="text-[11px] text-[#66788A]">
                              {tx.type}
                              {tx.upiId ? ` · ${tx.upiId}` : ''}
                              {isDemo ? ' · Simulated' : ''}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold text-[#102A43] tabular-nums">
                            {formatINR(tx.amount)}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`font-semibold ${statusTextColor(tx.status)}`}>
                              {tx.status}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <RiskLabel
                              category={tx.riskCategory}
                              score={tx.riskScore}
                              showIcon={false}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Detail panel */}
          {selected && (
            <section className="space-y-4 rounded-xl border border-[#E4EBF2] bg-white p-5 lg:col-span-4">
              <div className="flex items-start justify-between gap-2 border-b border-[#E4EBF2] pb-4">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-[#102A43]">
                    {selected.recipient}
                  </h2>
                  <p className="mt-0.5 font-mono text-xs text-[#66788A]">
                    {selected.referenceId}
                    {selected.ownerId === 'demo' ? ' · Simulated' : ''}
                  </p>
                </div>
                <RiskLabel category={selected.riskCategory} score={selected.riskScore} />
              </div>

              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#66788A]">Amount</span>
                <span className="font-mono text-xl font-bold text-[#102A43] tabular-nums">
                  {formatINR(selected.amount)}
                </span>
              </div>

              <dl className="space-y-2.5 border-t border-[#E4EBF2] pt-3 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#66788A]">Date</dt>
                  <dd className="font-mono text-[#142C43] tabular-nums">{selected.txDate}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#66788A]">Type</dt>
                  <dd className="font-medium text-[#142C43]">{selected.type}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#66788A]">Status</dt>
                  <dd className={`font-semibold ${statusTextColor(selected.status)}`}>
                    {selected.status}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#66788A]">UPI ID</dt>
                  <dd className="truncate font-mono text-[#142C43]">{selected.upiId || '—'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#66788A]">Source</dt>
                  <dd className="font-semibold uppercase text-[#0077A3]">
                    {selected.ownerId === 'demo' ? 'Demo' : selected.source}
                  </dd>
                </div>
              </dl>

              {selected.riskReasons.length > 0 && (
                <div className="rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#66788A]">
                    Screening notes
                  </p>
                  <ul className="mt-1.5 space-y-1.5 text-xs leading-relaxed text-[#142C43]">
                    {selected.riskReasons.map((r, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        {selected.riskCategory === 'High' && (
                          <AlertTriangle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DF4D54]"
                            aria-hidden="true"
                          />
                        )}
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {selected.note && (
                <p className="text-xs leading-relaxed text-[#66788A]">
                  <span className="font-semibold text-[#142C43]">Note:</span> {selected.note}
                </p>
              )}

              <div className="space-y-2 border-t border-[#E4EBF2] pt-4">
                <button
                  type="button"
                  onClick={() => handleReportIssue(selected)}
                  className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#102A43] text-xs font-semibold text-white hover:bg-[#193b5c]"
                >
                  <span>Report issue</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                {confirmDeleteId === selected.id ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#DF4D54]/30 bg-[#DF4D54]/8 px-3 py-2">
                    <span className="text-[11px] font-medium text-[#DF4D54]">
                      {selected.ownerId === 'demo' ? 'Hide demo entry?' : 'Delete entry?'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded px-2 py-1 text-[11px] font-semibold text-[#66788A] hover:bg-white"
                      >
                        No
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void deleteTransaction(selected.id);
                          setConfirmDeleteId(null);
                          setSelectedId(null);
                        }}
                        className="rounded bg-[#DF4D54] px-2 py-1 text-[11px] font-semibold text-white"
                      >
                        {selected.ownerId === 'demo' ? 'Hide' : 'Delete'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selected.id)}
                    className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[#E4EBF2] text-xs font-semibold text-[#66788A] hover:border-[#DF4D54]/30 hover:text-[#DF4D54]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{selected.ownerId === 'demo' ? 'Hide simulated row' : 'Remove entry'}</span>
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Manual Transaction Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F33]/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-tx-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-[#E4EBF2] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 id="add-tx-title" className="text-base font-bold text-[#102A43]">
                Log a Transaction
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-[#66788A] hover:text-[#102A43]"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={handleAddTransaction}
              className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2"
            >
              <div className="sm:col-span-2">
                <label htmlFor="tx-recipient" className="block text-xs font-semibold text-[#142C43]">
                  Recipient / Merchant
                </label>
                <input
                  id="tx-recipient"
                  type="text"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="e.g. BigBasket"
                  required
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 text-sm focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="tx-upi" className="block text-xs font-semibold text-[#142C43]">
                  UPI ID (optional)
                </label>
                <input
                  id="tx-upi"
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="merchant@upi"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 font-mono text-xs focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="tx-amt" className="block text-xs font-semibold text-[#142C43]">
                  Amount (INR)
                </label>
                <input
                  id="tx-amt"
                  type="number"
                  min={1}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="1200"
                  required
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 font-mono text-sm tabular-nums focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="tx-date" className="block text-xs font-semibold text-[#142C43]">
                  Date
                </label>
                <input
                  id="tx-date"
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 text-xs focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="tx-ref" className="block text-xs font-semibold text-[#142C43]">
                  Reference / UTR (optional)
                </label>
                <input
                  id="tx-ref"
                  type="text"
                  value={referenceId}
                  onChange={(e) => setReferenceId(e.target.value)}
                  placeholder="Auto-generated if empty"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 font-mono text-xs focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="tx-type" className="block text-xs font-semibold text-[#142C43]">
                  Mode
                </label>
                <select
                  id="tx-type"
                  value={type}
                  onChange={(e) => setType(e.target.value as TransactionType)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 text-xs focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                >
                  {TX_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="tx-status" className="block text-xs font-semibold text-[#142C43]">
                  Status
                </label>
                <select
                  id="tx-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TransactionStatus)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 text-xs focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                >
                  {TX_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="tx-note" className="block text-xs font-semibold text-[#142C43]">
                  Note (optional)
                </label>
                <input
                  id="tx-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional remark"
                  className="mt-1 h-9 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 text-xs focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="mt-2 flex items-center justify-end gap-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="h-9 rounded-lg border border-[#E4EBF2] px-4 text-xs font-semibold text-[#66788A] hover:bg-[#F4F8FC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#102A43] px-4 text-xs font-semibold text-white hover:bg-[#193b5c] disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  <span>Save transaction</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
