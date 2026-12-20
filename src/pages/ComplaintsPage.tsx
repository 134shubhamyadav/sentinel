import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FilePlus2,
  PhoneCall,
  Search,
  X,
} from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import { COMPLAINT_CATEGORIES } from '../services/complaintService';
import type { ComplaintStatus } from '../types';
import { formatINR } from '../utils/format';

const STAGES: ComplaintStatus[] = ['Received', 'Under Review', 'Resolved'];

const STATUS_STYLE: Record<ComplaintStatus, string> = {
  Received: 'text-[#0099CC]',
  'Under Review': 'text-[#B45309]',
  Resolved: 'text-[#16A36A]',
};

export function ComplaintsPage() {
  const { complaints, createComplaint, advanceComplaint } = useSentinel();
  const location = useLocation();
  const routePrefill = (location.state as {
    prefill?: { transactionId?: string; amount?: number; recipient?: string; description?: string; category?: string };
  } | null)?.prefill;

  const [selectedId, setSelectedId] = useState<string | null>(() => complaints[0]?.id ?? null);
  const [filterStatus, setFilterStatus] = useState<'All' | ComplaintStatus>('All');
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(Boolean(routePrefill));

  // New complaint form state
  const [category, setCategory] = useState(routePrefill?.category ?? COMPLAINT_CATEGORIES[0]);
  const [amount, setAmount] = useState(routePrefill?.amount ? String(routePrefill.amount) : '');
  const [txId, setTxId] = useState(routePrefill?.transactionId ?? '');
  const [recipient, setRecipient] = useState(routePrefill?.recipient ?? '');
  const [description, setDescription] = useState(routePrefill?.description ?? '');
  const [step, setStep] = useState<'form' | 'confirm'>('form');

  useEffect(() => {
    if (routePrefill) {
      setCategory(routePrefill.category ?? COMPLAINT_CATEGORIES[0]);
      setAmount(routePrefill.amount ? String(routePrefill.amount) : '');
      setTxId(routePrefill.transactionId ?? '');
      setRecipient(routePrefill.recipient ?? '');
      setDescription(routePrefill.description ?? '');
      setStep('form');
      setModalOpen(true);
    }
  }, [routePrefill]);

  const filtered = complaints.filter((c) => {
    const matchesStatus = filterStatus === 'All' || c.status === filterStatus;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      c.id.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q) ||
      c.recipient.toLowerCase().includes(q) ||
      (c.transactionId?.toLowerCase().includes(q) ?? false);
    return matchesStatus && matchesQuery;
  });

  const active =
    filtered.find((c) => c.id === selectedId) ??
    complaints.find((c) => c.id === selectedId) ??
    filtered[0] ??
    null;

  const activeStageIndex = active ? STAGES.indexOf(active.status) : -1;

  const resetModal = () => {
    setStep('form');
    setCategory(COMPLAINT_CATEGORIES[0]);
    setAmount('');
    setTxId('');
    setRecipient('');
    setDescription('');
    setModalOpen(false);
  };

  const handleConfirmRegister = () => {
    const numAmt = amount.trim() ? Number(amount) : null;
    const created = createComplaint({
      category,
      description: description.trim(),
      amount: numAmt && Number.isFinite(numAmt) && numAmt > 0 ? numAmt : null,
      transactionId: txId.trim() || null,
      recipient: recipient.trim() || 'Reported Merchant / Payee',
    });
    setSelectedId(created.id);
    resetModal();
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#102A43]">
            Complaints &amp; Tracking
          </h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            Register transaction disputes and track status history persisted in LocalStorage.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setStep('form');
            setModalOpen(true);
          }}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#00BAF2] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:bg-[#00a6d9]"
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          <span>Register complaint</span>
        </button>
      </div>

      {/* Prominent Official Cybercrime Helpline Banner */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-[#E5484D]/30 bg-[#E5484D]/6 px-5 py-4">
        <div className="flex items-start gap-3">
          <PhoneCall className="mt-0.5 h-5 w-5 shrink-0 text-[#E5484D]" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-[#102A43]">
              Unauthorized transaction or financial fraud?
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-[#64748B]">
              Immediately contact your bank or payment provider to block compromised instruments, and report on India&apos;s official National Cybercrime Portal (<strong className="text-[#172B4D]">cybercrime.gov.in</strong>) or call <strong className="font-mono text-[#E5484D]">1930</strong>.
            </p>
          </div>
        </div>
        <span className="font-mono text-xs font-semibold text-[#B91C1C]">
          Prototype tracker only
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-white p-1 border border-[#E5EAF0]">
          {(['All', 'Received', 'Under Review', 'Resolved'] as const).map((tab) => {
            const count =
              tab === 'All'
                ? complaints.length
                : complaints.filter((c) => c.status === tab).length;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterStatus(tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                  filterStatus === tab
                    ? 'bg-[#102A43] text-white'
                    : 'text-[#64748B] hover:text-[#172B4D]'
                }`}
              >
                {tab} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ID, category, TXN..."
            aria-label="Search complaints"
            className="h-9 w-full rounded-lg border border-[#E5EAF0] bg-white pr-3 pl-9 text-xs text-[#172B4D] placeholder:text-[#64748B] focus:border-[#00BAF2] focus:outline-none"
          />
        </div>
      </div>

      {/* Master-Detail View */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <section className="overflow-hidden rounded-xl border border-[#E5EAF0] bg-white xl:col-span-5">
          <div className="border-b border-[#E5EAF0] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#102A43]">Registered complaints</h2>
          </div>

          {filtered.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-[#172B4D]">No complaints match</p>
              <p className="mt-1 text-xs text-[#64748B]">
                Adjust filters or register a new grievance.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E5EAF0]">
              {filtered.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`block w-full px-5 py-4 text-left transition-colors ${
                      active?.id === item.id ? 'bg-[#00BAF2]/8' : 'hover:bg-[#F5F8FC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#102A43] tabular-nums">
                        {item.id}
                      </span>
                      <span className={`text-xs font-semibold ${STATUS_STYLE[item.status]}`}>
                        {item.status}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-[#172B4D]">{item.category}</p>
                    <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                      {[
                        item.amount ? formatINR(item.amount) : null,
                        item.transactionId,
                        item.updatedAt,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-[#E5EAF0] bg-white p-6 xl:col-span-7">
          {!active ? (
            <div className="py-16 text-center text-sm text-[#64748B]">
              Select a complaint to inspect details and tracking timeline.
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5EAF0] pb-5">
                <div>
                  <p className="font-mono text-xs text-[#64748B] tabular-nums">
                    {active.id}
                    {active.transactionId ? ` · ${active.transactionId}` : ''}
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-[#102A43]">{active.category}</h2>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Recipient: {active.recipient} · Submitted {active.createdAt}
                  </p>
                </div>

                <div className="text-right">
                  <p className={`text-sm font-bold ${STATUS_STYLE[active.status]}`}>
                    {active.status}
                  </p>
                  {active.amount !== null && (
                    <p className="mt-1 font-mono text-lg font-bold text-[#102A43] tabular-nums">
                      {formatINR(active.amount)}
                    </p>
                  )}
                </div>
              </div>

              {/* 3-Step Visual Timeline */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#102A43]">Tracking timeline</h3>
                  {active.status !== 'Resolved' && (
                    <button
                      type="button"
                      onClick={() => advanceComplaint(active.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] px-3 py-1.5 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#00BAF2] hover:text-[#0099CC]"
                    >
                      <span>Simulate next stage (Demo)</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-3 gap-3">
                  {STAGES.map((stage, idx) => {
                    const done = idx <= activeStageIndex;
                    const current = idx === activeStageIndex;
                    return (
                      <div key={stage} className="space-y-2">
                        <div
                          className={`h-2 w-full rounded-full transition-all duration-300 ${
                            done
                              ? stage === 'Resolved'
                                ? 'bg-[#16A36A]'
                                : 'bg-[#00BAF2]'
                              : 'bg-[#E5EAF0]'
                          }`}
                        />
                        <div className="flex items-center gap-1.5">
                          {done ? (
                            <CheckCircle2
                              className={`h-3.5 w-3.5 shrink-0 ${
                                stage === 'Resolved' ? 'text-[#16A36A]' : 'text-[#0099CC]'
                              }`}
                              aria-hidden="true"
                            />
                          ) : (
                            <Clock className="h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
                          )}
                          <span
                            className={`text-xs ${
                              current
                                ? 'font-bold text-[#102A43]'
                                : done
                                  ? 'font-medium text-[#172B4D]'
                                  : 'text-[#64748B]'
                            }`}
                          >
                            {stage}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <p className="mt-3 text-[11px] text-[#64748B]">
                  Estimated resolution window: <strong className="text-[#172B4D]">{active.estimatedResolution}</strong>
                </p>
              </div>

              <div className="rounded-lg bg-[#F5F8FC] p-4">
                <p className="text-xs font-semibold text-[#102A43]">Complaint description</p>
                <p className="mt-1 text-sm leading-relaxed text-[#172B4D]">{active.description}</p>
              </div>

              {/* Status History Log */}
              <div>
                <h3 className="text-sm font-semibold text-[#102A43]">Status history</h3>
                <ol className="mt-3 space-y-3">
                  {active.history
                    .slice()
                    .reverse()
                    .map((ev, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-3 border-b border-[#E5EAF0] pb-3 last:border-b-0 last:pb-0"
                      >
                        <div
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                            ev.status === 'Resolved' ? 'bg-[#16A36A]' : 'bg-[#00BAF2]'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#102A43]">
                              {ev.status}
                              {ev.simulated ? ' · Simulated' : ''}
                            </span>
                            <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                              {ev.timestamp}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs leading-relaxed text-[#64748B]">
                            {ev.note}
                          </p>
                        </div>
                      </li>
                    ))}
                </ol>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Registration Modal with Confirmation Step */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/45 p-4"
          onClick={resetModal}
          role="dialog"
          aria-modal="true"
          aria-labelledby="cmp-modal-title"
        >
          <div
            className="w-full max-w-lg rounded-xl border border-[#E5EAF0] bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5EAF0] px-6 py-4">
              <h2 id="cmp-modal-title" className="text-base font-bold text-[#102A43]">
                {step === 'form' ? 'Register a complaint' : 'Confirm complaint summary'}
              </h2>
              <button
                type="button"
                onClick={resetModal}
                aria-label="Close modal"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F5F8FC] hover:text-[#172B4D]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {step === 'form' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!description.trim()) return;
                  setStep('confirm');
                }}
                className="space-y-4 px-6 py-5"
              >
                <div>
                  <label htmlFor="cmp-cat" className="block text-xs font-medium text-[#172B4D]">
                    Category
                  </label>
                  <select
                    id="cmp-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] px-3 text-sm text-[#172B4D] focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                  >
                    {COMPLAINT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cmp-amt" className="block text-xs font-medium text-[#172B4D]">
                      Amount (₹)
                    </label>
                    <input
                      id="cmp-amt"
                      type="number"
                      min={0}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="e.g. 5000"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] px-3 font-mono text-sm tabular-nums focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="cmp-txid" className="block text-xs font-medium text-[#172B4D]">
                      Transaction ID (optional)
                    </label>
                    <input
                      id="cmp-txid"
                      type="text"
                      value={txId}
                      onChange={(e) => setTxId(e.target.value)}
                      placeholder="e.g. TXN904218"
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] px-3 font-mono text-sm focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="cmp-recipient" className="block text-xs font-medium text-[#172B4D]">
                    Merchant / recipient (optional)
                  </label>
                  <input
                    id="cmp-recipient"
                    type="text"
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    placeholder="e.g. Unknown Merchant"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] px-3 text-sm focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="cmp-desc" className="block text-xs font-medium text-[#172B4D]">
                    Description
                  </label>
                  <textarea
                    id="cmp-desc"
                    rows={3}
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe what happened in Hindi, Hinglish, Marathi, or English..."
                    className="mt-1.5 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] px-3 py-2 text-sm focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={resetModal}
                    className="rounded-lg border border-[#E5EAF0] px-4 py-2 text-xs font-medium text-[#64748B] hover:bg-[#F5F8FC]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!description.trim()}
                    className="rounded-lg bg-[#00BAF2] px-4 py-2 text-xs font-semibold text-[#102A43] hover:bg-[#00a6d9] disabled:bg-[#E5EAF0] disabled:text-[#64748B]"
                  >
                    Review summary
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4 px-6 py-5">
                <div className="space-y-2 rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] p-4 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#64748B]">Category</span>
                    <span className="font-semibold text-[#102A43]">{category}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#64748B]">Amount</span>
                    <span className="font-mono font-semibold text-[#102A43] tabular-nums">
                      {amount ? formatINR(Number(amount)) : 'Not specified'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#64748B]">Transaction ID</span>
                    <span className="font-mono font-semibold text-[#102A43]">
                      {txId || 'Not provided'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#64748B]">Recipient</span>
                    <span className="font-semibold text-[#102A43]">
                      {recipient || 'Reported Merchant / Payee'}
                    </span>
                  </div>
                  <div className="border-t border-[#E5EAF0] pt-2 text-[#172B4D]">
                    {description}
                  </div>
                </div>

                <div className="flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStep('form')}
                    className="rounded-lg border border-[#E5EAF0] px-4 py-2 text-xs font-medium text-[#172B4D] hover:bg-[#F5F8FC]"
                  >
                    Edit details
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmRegister}
                    className="rounded-lg bg-[#102A43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#193b5c]"
                  >
                    Confirm &amp; submit
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
