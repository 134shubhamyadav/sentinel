import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Loader2,
  Lock,
  PhoneCall,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useSentinel } from '../context/SentinelContext';
import type { ComplaintHistoryItem, ComplaintStatus } from '../types';
import { COMPLAINT_CATEGORIES } from '../utils/constants';
import { formatINR } from '../utils/format';

const STEPS: ComplaintStatus[] = ['Received', 'Under Review', 'Resolved'];

const STEP_DESCRIPTIONS: Record<ComplaintStatus, string> = {
  Received: 'Logged with unique reference ID',
  'Under Review': 'Evidence & UTR verification in progress',
  Resolved: 'Closed and locked on audit trail',
};

interface ComplaintPrefill {
  category?: string;
  description?: string;
  amount?: number | null;
  transactionId?: string;
  recipient?: string;
}

export function ComplaintsPage() {
  const { complaints, createComplaint, advanceComplaint, loadComplaintEvents } = useSentinel();
  const location = useLocation();
  const prefill = (location.state as { prefill?: ComplaintPrefill } | null)?.prefill;

  const [selectedId, setSelectedId] = useState<string | null>(complaints[0]?.id ?? null);
  const [events, setEvents] = useState<ComplaintHistoryItem[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [advancing, setAdvancing] = useState(false);

  // New complaint form
  const [showNewForm, setShowNewForm] = useState(Boolean(prefill));
  const [category, setCategory] = useState(prefill?.category || COMPLAINT_CATEGORIES[0]);
  const [transactionId, setTransactionId] = useState(prefill?.transactionId || '');
  const [recipient, setRecipient] = useState(prefill?.recipient || '');
  const [amount, setAmount] = useState(prefill?.amount ? String(prefill.amount) : '');
  const [description, setDescription] = useState(prefill?.description || '');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedId && complaints.length > 0) {
      setSelectedId(complaints[0].id);
    } else if (selectedId && complaints.length > 0 && !complaints.some((c) => c.id === selectedId)) {
      setSelectedId(complaints[0].id);
    }
  }, [complaints, selectedId]);

  const active = complaints.find((c) => c.id === selectedId) ?? complaints[0] ?? null;
  const isDemoRecord = active?.ownerId === 'demo';

  useEffect(() => {
    if (!active) {
      setEvents([]);
      return;
    }
    if (active.ownerId === 'demo') {
      setLoadingEvents(false);
      setEvents(active.events);
      return;
    }
    let cancelled = false;
    setLoadingEvents(true);
    void loadComplaintEvents(active.id)
      .then((list) => {
        if (!cancelled) setEvents(list);
      })
      .finally(() => {
        if (!cancelled) setLoadingEvents(false);
      });
    return () => {
      cancelled = true;
    };
  }, [active?.id, active?.ownerId, active?.status, active?.events, loadComplaintEvents]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!description.trim()) {
      setFormError('Please describe the payment or fraud issue.');
      return;
    }
    const numericAmt = amount.trim() ? Number(amount.replace(/[₹,\s]/g, '')) : null;
    if (numericAmt !== null && (!Number.isFinite(numericAmt) || numericAmt <= 0)) {
      setFormError('Enter a valid amount or leave it blank.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createComplaint({
        category,
        description: description.trim(),
        amount: numericAmt,
        transactionId: transactionId.trim(),
        recipient: recipient.trim(),
      });
      setSelectedId(created.id);
      setShowNewForm(false);
      setTransactionId('');
      setRecipient('');
      setAmount('');
      setDescription('');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to register complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdvance = async () => {
    if (!active || active.status === 'Resolved') return;
    setAdvancing(true);
    try {
      await advanceComplaint(active.id);
    } finally {
      setAdvancing(false);
    }
  };

  const statusTextColor = (status: ComplaintStatus) => {
    if (status === 'Resolved') return 'text-[#159B70]';
    if (status === 'Under Review') return 'text-[#B45309]';
    return 'text-[#0077A3]';
  };

  const activeStepIndex = active ? STEPS.indexOf(active.status) : -1;
  const progressPercent = activeStepIndex <= 0 ? 0 : activeStepIndex === 1 ? 50 : 100;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#102A43]">
            Complaints &amp; Tracking
          </h1>
          <p className="mt-1 text-sm text-[#66788A]">
            Register payment disputes and follow a forward-only three-step resolution timeline.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setShowNewForm((v) => !v);
          }}
          className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#102A43] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#193b5c]"
        >
          {showNewForm ? (
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{showNewForm ? 'Close form' : 'New complaint'}</span>
        </button>
      </div>

      {/* Official Helpline Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#00BAF2]/25 bg-[#00BAF2]/6 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#0082B3] shadow-sm">
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="text-xs leading-relaxed text-[#142C43]">
            For active financial cyber fraud in India, immediately call the National Cyber Crime
            Helpline{' '}
            <span className="font-mono font-bold text-[#102A43] tabular-nums">1930</span> or file at{' '}
            <span className="font-semibold text-[#0077A3]">cybercrime.gov.in</span> alongside your
            bank dispute.
          </p>
        </div>
      </div>

      {/* Register new complaint form */}
      {showNewForm && (
        <motion.section
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="rounded-xl border border-[#E4EBF2] bg-white p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#102A43]">Register a Payment Dispute</h2>
              <p className="mt-0.5 text-xs text-[#66788A]">
                Saved privately to your Sentinel record with a unique{' '}
                <span className="font-mono text-[#142C43]">CMP####</span> reference.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreate} className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="cmp-cat" className="block text-xs font-semibold text-[#142C43]">
                Category
              </label>
              <select
                id="cmp-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 text-sm text-[#142C43] focus:border-[#00BAF2] focus:bg-white focus:outline-none"
              >
                {COMPLAINT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cmp-amt" className="block text-xs font-semibold text-[#142C43]">
                Amount in INR (optional)
              </label>
              <input
                id="cmp-amt"
                type="number"
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 5000"
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 font-mono text-sm text-[#142C43] tabular-nums placeholder:font-sans placeholder:text-[#66788A] focus:border-[#00BAF2] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cmp-txid" className="block text-xs font-semibold text-[#142C43]">
                Transaction / UTR ID (optional)
              </label>
              <input
                id="cmp-txid"
                type="text"
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
                placeholder="e.g. UTR40982133"
                maxLength={64}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 font-mono text-sm text-[#142C43] placeholder:font-sans placeholder:text-[#66788A] focus:border-[#00BAF2] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="cmp-rec" className="block text-xs font-semibold text-[#142C43]">
                Recipient / Merchant (optional)
              </label>
              <input
                id="cmp-rec"
                type="text"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="e.g. Merchant name or UPI ID"
                maxLength={120}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 text-sm text-[#142C43] placeholder:text-[#66788A] focus:border-[#00BAF2] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="cmp-desc" className="block text-xs font-semibold text-[#142C43]">
                Describe what happened
              </label>
              <textarea
                id="cmp-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Include when the payment happened and what was requested…"
                maxLength={2000}
                className="mt-1.5 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 py-2.5 text-sm text-[#142C43] placeholder:text-[#66788A] focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                required
              />
            </div>

            {formError && (
              <div className="rounded-lg border border-[#DF4D54]/30 bg-[#DF4D54]/8 px-3.5 py-2.5 text-xs font-medium text-[#DF4D54] md:col-span-2">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 md:col-span-2">
              <button
                type="button"
                onClick={() => setShowNewForm(false)}
                className="h-9 rounded-lg border border-[#E4EBF2] px-4 text-xs font-semibold text-[#66788A] hover:bg-[#F4F8FC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#102A43] px-4 text-xs font-semibold text-white hover:bg-[#193b5c] disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>Submit complaint</span>
              </button>
            </div>
          </form>
        </motion.section>
      )}

      {/* Main split workspace */}
      {complaints.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-xl border border-[#E4EBF2] bg-white px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F4F8FC] text-[#00BAF2]">
            <ClipboardList className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-sm font-semibold text-[#102A43]">No complaints filed yet</h2>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#66788A]">
            File a payment issue here or describe it naturally to Sentinel Assistant. Every complaint
            receives a unique reference ID and forward-only resolution timeline.
          </p>
          <button
            type="button"
            onClick={() => setShowNewForm(true)}
            className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#102A43] px-4 text-xs font-semibold text-white hover:bg-[#193b5c]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Register first complaint</span>
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Complaint list */}
          <section className="overflow-hidden rounded-xl border border-[#E4EBF2] bg-white lg:col-span-4">
            <div className="flex items-center justify-between border-b border-[#E4EBF2] px-5 py-3.5">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#66788A]">
                Complaints ({complaints.length})
              </h2>
            </div>
            <ul className="divide-y divide-[#E4EBF2]">
              {complaints.map((cmp) => {
                const isSelected = cmp.id === active?.id;
                const isDemo = cmp.ownerId === 'demo';
                return (
                  <li key={cmp.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(cmp.id)}
                      className={`block w-full px-5 py-4 text-left transition-colors ${
                        isSelected ? 'bg-[#00BAF2]/8' : 'hover:bg-[#F4F8FC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#102A43] tabular-nums">
                          {cmp.referenceCode || cmp.id.slice(0, 8)}
                        </span>
                        <span className={`text-[11px] font-semibold ${statusTextColor(cmp.status)}`}>
                          {cmp.status}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-[#142C43]">{cmp.category}</p>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[#66788A]">
                        <span className="truncate">
                          {cmp.recipient}
                          {isDemo ? ' · Simulated' : ''}
                        </span>
                        {cmp.amount !== null && (
                          <span className="ml-2 shrink-0 font-mono font-semibold text-[#102A43] tabular-nums">
                            {formatINR(cmp.amount)}
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Detail workspace */}
          {active && (
            <section className="space-y-6 rounded-xl border border-[#E4EBF2] bg-white p-6 lg:col-span-8">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4EBF2] pb-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-sm font-bold text-[#102A43] tabular-nums">
                      {active.referenceCode}
                    </span>
                    <span className={`text-xs font-semibold ${statusTextColor(active.status)}`}>
                      {active.status}
                    </span>
                    {isDemoRecord && (
                      <span className="text-[11px] font-medium text-[#B45309]">
                        Simulated Demo
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-[#102A43]">{active.category}</h2>
                  <p className="mt-0.5 text-xs text-[#66788A]">Filed {active.createdAt}</p>
                </div>

                {active.status !== 'Resolved' ? (
                  <button
                    type="button"
                    onClick={() => void handleAdvance()}
                    disabled={advancing}
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#00BAF2] px-3.5 text-xs font-semibold text-[#0B1F33] transition-colors hover:bg-[#00a6d9] disabled:opacity-60"
                  >
                    {advancing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      Mark {active.status === 'Received' ? 'Under Review' : 'Resolved'}
                    </span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#159B70]">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Resolved &amp; locked</span>
                  </span>
                )}
              </div>

              {/* Connected Animated 3-Step Progress Timeline */}
              <div className="py-1">
                <div className="relative">
                  {/* Connector track */}
                  <div
                    className="absolute left-4 right-4 top-4 h-0.5 bg-[#E4EBF2]"
                    aria-hidden="true"
                  />
                  <motion.div
                    className="absolute left-4 top-4 h-0.5 origin-left bg-gradient-to-r from-[#00BAF2] to-[#159B70]"
                    initial={false}
                    animate={{ width: `calc((100% - 2rem) * ${progressPercent / 100})` }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    aria-hidden="true"
                  />

                  <div className="relative grid grid-cols-3 gap-3">
                    {STEPS.map((step, idx) => {
                      const completed = idx <= activeStepIndex;
                      const isCurrent = idx === activeStepIndex;
                      const isResolvedStep = step === 'Resolved' && completed;

                      return (
                        <div key={step} className="flex flex-col items-start">
                          <motion.div
                            initial={false}
                            animate={{
                              scale: isCurrent ? 1.08 : 1,
                            }}
                            transition={{ duration: 0.25 }}
                            className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 ${
                              isResolvedStep
                                ? 'border-[#159B70] bg-[#159B70] text-white'
                                : completed
                                  ? 'border-[#00BAF2] bg-[#00BAF2] text-white'
                                  : 'border-[#E4EBF2] bg-white text-[#94A3B8]'
                            }`}
                          >
                            {isResolvedStep ? (
                              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                            ) : completed ? (
                              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </motion.div>

                          <p
                            className={`mt-2.5 text-xs ${
                              isCurrent
                                ? 'font-bold text-[#102A43]'
                                : completed
                                  ? 'font-semibold text-[#142C43]'
                                  : 'font-medium text-[#94A3B8]'
                            }`}
                          >
                            {step}
                          </p>
                          <p className="mt-0.5 text-[11px] leading-snug text-[#66788A]">
                            {STEP_DESCRIPTIONS[step]}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <p className="mt-4 text-[11px] text-[#66788A]">
                  {isDemoRecord
                    ? 'Demo progression runs locally in your browser and never modifies live records.'
                    : 'Transitions only move forward (Received → Under Review → Resolved). Resolved complaints are locked.'}
                </p>
              </div>

              {/* Key facts */}
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#E4EBF2] bg-[#F4F8FC] p-4 sm:grid-cols-3">
                <div>
                  <p className="text-[11px] font-medium text-[#66788A]">Amount</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-[#102A43] tabular-nums">
                    {active.amount !== null ? formatINR(active.amount) : 'Not specified'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#66788A]">Transaction / UTR</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-[#102A43]">
                    {active.transactionId || 'Not provided'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#66788A]">Recipient / Merchant</p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-[#102A43]">
                    {active.recipient}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#66788A]">
                  Issue description
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#142C43]">
                  {active.description}
                </p>
              </div>

              {/* Immutable audit timeline */}
              <div>
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#66788A]">
                  Status history
                </h3>
                {loadingEvents ? (
                  <div className="mt-3 flex items-center gap-2 text-xs text-[#66788A]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Loading audit events…</span>
                  </div>
                ) : events.length === 0 ? (
                  <p className="mt-2 text-xs text-[#66788A]">No events recorded yet.</p>
                ) : (
                  <ol className="relative mt-4 space-y-4 pl-6">
                    <div
                      className="absolute bottom-2 left-[5px] top-2 w-px bg-[#E4EBF2]"
                      aria-hidden="true"
                    />
                    {events.map((evt) => (
                      <li key={evt.id} className="relative">
                        <span
                          className={`absolute -left-[22px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white ${
                            evt.status === 'Resolved'
                              ? 'bg-[#159B70]'
                              : evt.status === 'Under Review'
                                ? 'bg-[#E8A23A]'
                                : 'bg-[#00BAF2]'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-[#102A43]">{evt.status}</span>
                          <span className="font-mono text-[11px] text-[#66788A] tabular-nums">
                            {evt.timestamp}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#142C43]">{evt.note}</p>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
