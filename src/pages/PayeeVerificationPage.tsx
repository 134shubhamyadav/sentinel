import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flag,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { PayeeNetworkGraphic } from '../components/graphics/PayeeNetworkGraphic';
import { TrustNetworkGraphic } from '../components/graphics/TrustNetworkGraphic';
import { RiskLabel } from '../components/RiskLabel';
import { RiskMeter } from '../components/RiskMeter';
import { useSentinel } from '../context/SentinelContext';
import type { RiskAnalysis } from '../types';
import { PAYEE_REPORT_CATEGORIES } from '../utils/constants';
import { formatINR } from '../utils/format';

export function PayeeVerificationPage() {
  const {
    user,
    payeeChecks,
    communityReports,
    transactions,
    settings,
    runPayeeCheck,
    submitPayeeReport,
    deleteOwnPayeeReport,
  } = useSentinel();

  const [recipientName, setRecipientName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [amount, setAmount] = useState('');
  const [isOddHour, setIsOddHour] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [result, setResult] = useState<RiskAnalysis | null>(null);
  const [checkedMeta, setCheckedMeta] = useState<{
    name: string;
    upi: string;
    amount: number;
    prevTxCount: number;
  } | null>(null);

  // Payment safety checklist
  const [safetyChecks, setSafetyChecks] = useState({
    verifiedName: false,
    noPressure: false,
    noPinForReceive: false,
  });

  // High-risk confirmation modal (never executes any real payment)
  const [showHighRiskModal, setShowHighRiskModal] = useState(false);
  const [ackChecked, setAckChecked] = useState(false);
  const [acknowledgedHighRisk, setAcknowledgedHighRisk] = useState(false);

  // Report suspicious payee form
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportName, setReportName] = useState('');
  const [reportUpi, setReportUpi] = useState('');
  const [reportCategory, setReportCategory] = useState(PAYEE_REPORT_CATEGORIES[0]);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reportMessage, setReportMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [reportSearch, setReportSearch] = useState('');
  const [deletingReportId, setDeletingReportId] = useState<string | null>(null);

  const averageSpend = useMemo(() => {
    if (transactions.length === 0) return settings.typicalSpend;
    return Math.round(transactions.reduce((acc, t) => acc + t.amount, 0) / transactions.length);
  }, [settings.typicalSpend, transactions]);

  const filteredReports = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    if (!q) return communityReports;
    return communityReports.filter(
      (r) =>
        r.recipientName.toLowerCase().includes(q) ||
        r.upiIdNormalized.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q),
    );
  }, [communityReports, reportSearch]);

  const liveMatchCount = useMemo(() => {
    const nName = recipientName.trim().toLowerCase();
    const nUpi = upiId.trim().toLowerCase();
    if (!nName && !nUpi) return 0;
    return communityReports.filter(
      (r) =>
        (nUpi && r.upiIdNormalized === nUpi) ||
        (nName && r.recipientName.toLowerCase().includes(nName)),
    ).length;
  }, [communityReports, recipientName, upiId]);

  const livePriorTxCount = useMemo(() => {
    const nName = recipientName.trim().toLowerCase();
    const nUpi = upiId.trim().toLowerCase();
    if (!nName && !nUpi) return 0;
    return transactions.filter(
      (t) =>
        (nUpi && t.upiId.toLowerCase() === nUpi) ||
        (nName && t.recipient.toLowerCase() === nName),
    ).length;
  }, [recipientName, transactions, upiId]);

  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckError(null);
    setAcknowledgedHighRisk(false);
    setSafetyChecks({ verifiedName: false, noPressure: false, noPinForReceive: false });
    const trimmedName = recipientName.trim();
    const numericAmount = Number(amount.replace(/[₹,\s]/g, ''));

    if (!trimmedName) {
      setCheckError('Please enter a recipient or merchant name.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setCheckError('Please enter a valid payment amount in INR.');
      return;
    }

    setChecking(true);
    try {
      const analysis = await runPayeeCheck({
        recipientName: trimmedName,
        upiId: upiId.trim(),
        amount: Math.round(numericAmount),
        isOddHour,
      });
      setResult(analysis);
      setCheckedMeta({
        name: trimmedName,
        upi: upiId.trim(),
        amount: Math.round(numericAmount),
        prevTxCount: livePriorTxCount,
      });
    } catch (error) {
      setCheckError(error instanceof Error ? error.message : 'Unable to run payee verification.');
    } finally {
      setChecking(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportMessage(null);
    const trimmedName = reportName.trim();
    const trimmedUpi = reportUpi.trim();
    const trimmedReason = reportReason.trim();

    if (!trimmedName || !trimmedReason) {
      setReportMessage({ type: 'err', text: 'Recipient name and reason are required.' });
      return;
    }

    setReporting(true);
    try {
      await submitPayeeReport({
        recipientName: trimmedName,
        upiId: trimmedUpi,
        category: reportCategory,
        reason: trimmedReason,
      });
      setReportName('');
      setReportUpi('');
      setReportReason('');
      setShowReportForm(false);
      setReportMessage({
        type: 'ok',
        text: 'Signal published live to Community Payee Reports. Your email is never exposed.',
      });
    } catch (error) {
      setReportMessage({
        type: 'err',
        text: error instanceof Error ? error.message : 'Could not submit report.',
      });
    } finally {
      setReporting(false);
    }
  };

  const handleDeleteReport = async (id: string) => {
    setDeletingReportId(id);
    try {
      await deleteOwnPayeeReport(id);
    } finally {
      setDeletingReportId(null);
    }
  };

  const allChecklistDone =
    safetyChecks.verifiedName && safetyChecks.noPressure && safetyChecks.noPinForReceive;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#102A43]">Payee Verification</h1>
          <p className="mt-0.5 text-sm text-[#66788A]">
            Check recipient history, community fraud signals, and spend baseline before paying.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowReportForm((v) => !v);
            setReportMessage(null);
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DF4D54]/30 bg-white px-3.5 text-xs font-semibold text-[#DF4D54] transition-colors hover:bg-[#DF4D54]/5 whitespace-nowrap shrink-0"
        >
          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{showReportForm ? 'Close report form' : 'Report suspicious payee'}</span>
        </button>
      </div>

      {reportMessage && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs font-medium ${
            reportMessage.type === 'ok'
              ? 'border-[#159B70]/30 bg-[#159B70]/10 text-[#102A43]'
              : 'border-[#DF4D54]/30 bg-[#DF4D54]/10 text-[#DF4D54]'
          }`}
        >
          <span>{reportMessage.text}</span>
          <button type="button" onClick={() => setReportMessage(null)} className="text-[#66788A] hover:text-[#102A43]">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {showReportForm && (
        <section className="rounded-xl border border-[#DF4D54]/30 bg-white p-5">
          <h2 className="text-sm font-semibold text-[#102A43]">Publish a Community Fraud Signal</h2>
          <p className="mt-0.5 text-xs text-[#66788A]">
            Shared anonymously with Sentinel users. Never include OTPs, UPI PINs, or personal bank details.
          </p>
          <form onSubmit={handleSubmitReport} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="report-name" className="block text-xs font-semibold text-[#142C43]">
                Recipient / Merchant name
              </label>
              <input
                id="report-name"
                type="text"
                value={reportName}
                onChange={(e) => setReportName(e.target.value)}
                placeholder="e.g. Fake KYC Support"
                maxLength={120}
                className="mt-1 h-10 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 text-sm text-[#142C43] focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                required
              />
            </div>
            <div>
              <label htmlFor="report-upi" className="block text-xs font-semibold text-[#142C43]">
                UPI ID / Handle (optional)
              </label>
              <input
                id="report-upi"
                type="text"
                value={reportUpi}
                onChange={(e) => setReportUpi(e.target.value)}
                placeholder="e.g. scammer@upi"
                maxLength={120}
                className="mt-1 h-10 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 font-mono text-sm focus:border-[#00BAF2] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="report-cat" className="block text-xs font-semibold text-[#142C43]">
                Pattern category
              </label>
              <select
                id="report-cat"
                value={reportCategory}
                onChange={(e) => setReportCategory(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 text-sm focus:border-[#00BAF2] focus:bg-white focus:outline-none"
              >
                {PAYEE_REPORT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="report-reason" className="block text-xs font-semibold text-[#142C43]">
                What happened?
              </label>
              <input
                id="report-reason"
                type="text"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Briefly describe the suspicious request"
                maxLength={600}
                className="mt-1 h-10 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 text-sm focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                required
              />
            </div>
            <div className="flex items-center justify-end gap-2 md:col-span-2">
              <button
                type="button"
                onClick={() => setShowReportForm(false)}
                className="h-9 rounded-lg border border-[#E4EBF2] px-4 text-xs font-semibold text-[#66788A] hover:bg-[#F4F8FC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reporting}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#DF4D54] px-4 text-xs font-semibold text-white hover:bg-[#c83d44] disabled:opacity-60"
              >
                {reporting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>Publish report</span>
              </button>
            </div>
          </form>
        </section>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-[#E4EBF2] bg-white p-5 lg:col-span-5">
          <div className="mb-4 flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-[#0095C4]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#102A43]">Check Before Paying</h2>
          </div>

          <form onSubmit={handleCheck} className="space-y-4">
            <div>
              <label htmlFor="payee-name" className="block text-xs font-semibold text-[#142C43]">
                Recipient or merchant name
              </label>
              <input
                id="payee-name"
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="e.g. Ramesh Kumar"
                className="mt-1 h-10 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 text-sm text-[#142C43] focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                required
              />
            </div>
            <div>
              <label htmlFor="payee-upi" className="block text-xs font-semibold text-[#142C43]">
                UPI ID (recommended)
              </label>
              <input
                id="payee-upi"
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="e.g. name@paytm"
                className="mt-1 h-10 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 font-mono text-sm focus:border-[#00BAF2] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="payee-amount" className="block text-xs font-semibold text-[#142C43]">
                Amount (INR)
              </label>
              <input
                id="payee-amount"
                type="number"
                min={1}
                step={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 10000"
                className="mt-1 h-10 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3 font-mono text-sm tabular-nums focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                required
              />
              <p className="mt-1 text-[11px] text-[#66788A]">
                Spend baseline:{' '}
                <span className="font-mono font-medium text-[#102A43] tabular-nums">
                  {formatINR(averageSpend)}
                </span>
              </p>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#142C43]">
              <input
                type="checkbox"
                checked={isOddHour}
                onChange={(e) => setIsOddHour(e.target.checked)}
                className="h-4 w-4 accent-[#00BAF2]"
              />
              <span>Unusual or late-night transfer (11 PM – 5 AM)</span>
            </label>

            {checkError && (
              <div className="rounded-lg border border-[#DF4D54]/30 bg-[#DF4D54]/10 px-3 py-2 text-xs font-medium text-[#DF4D54]">
                {checkError}
              </div>
            )}

            <button
              type="submit"
              disabled={checking}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#102A43] text-sm font-semibold text-white hover:bg-[#193b5c] disabled:opacity-60"
            >
              {checking ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Verifying recipient…</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Verify Recipient</span>
                </>
              )}
            </button>
          </form>

          <p className="mt-4 border-t border-[#E4EBF2] pt-3 text-[11px] leading-relaxed text-[#66788A]">
            Sentinel never executes real transfers. Being a new recipient alone never proves someone is a scammer.
          </p>
        </section>

        <section className="space-y-5 rounded-xl border border-[#E4EBF2] bg-white p-6 lg:col-span-7">
          <PayeeNetworkGraphic
            previousTxCount={checkedMeta?.prevTxCount ?? livePriorTxCount}
            communityReports={result?.communityReportCount ?? liveMatchCount}
            category={result?.category ?? null}
          />

          {!result ? (
            <div className="rounded-lg bg-[#F4F8FC] px-4 py-8 text-center text-xs text-[#66788A]">
              Enter a recipient and amount to inspect verification tier, history, and community signals ({communityReports.length} active report{communityReports.length === 1 ? '' : 's'}).
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4EBF2] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-[#102A43]">
                      {checkedMeta?.name ?? result.subject ?? 'Recipient'}
                    </h2>
                    <RiskLabel category={result.category} score={result.score} />
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#66788A]">
                    {checkedMeta?.upi && <span className="font-mono">{checkedMeta.upi}</span>}
                    {checkedMeta && (
                      <span className="font-mono font-semibold text-[#102A43] tabular-nums">
                        {formatINR(checkedMeta.amount)}
                      </span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#0095C4]">
                      {result.verificationTier ?? 'Unverified recipient'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {result.communityReportCount ?? 0} community signal(s)
                    </span>
                  </div>
                </div>
                <RiskMeter score={result.score} category={result.category} compact />
              </div>

              {result.category === 'High' && (
                <div className="rounded-lg border border-[#DF4D54]/30 bg-[#DF4D54]/8 p-4">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#DF4D54]" aria-hidden="true" />
                    <div className="flex-1">
                      <p className="text-xs font-bold text-[#DF4D54]">High-risk payment alert</p>
                      <p className="mt-1 text-xs leading-relaxed text-[#142C43]">
                        Pause and verify this recipient independently before sending any funds.
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {!acknowledgedHighRisk ? (
                          <button
                            type="button"
                            onClick={() => {
                              setAckChecked(false);
                              setShowHighRiskModal(true);
                            }}
                            className="h-8 rounded-lg bg-[#DF4D54] px-3 text-xs font-semibold text-white hover:bg-[#c83d44]"
                          >
                            Review extra warning
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#159B70]">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Warning acknowledged</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <h3 className="text-xs font-semibold text-[#102A43]">Verification indicators</h3>
                <ul className="mt-2 space-y-2">
                  {result.reasons.map((reason, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2.5 rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-3.5 py-2.5 text-xs leading-relaxed text-[#142C43]"
                    >
                      {result.category === 'Low' ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#159B70]" aria-hidden="true" />
                      ) : (
                        <AlertTriangle
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            result.category === 'High' ? 'text-[#DF4D54]' : 'text-[#E8A23A]'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] p-4">
                <p className="text-xs font-semibold text-[#102A43]">Final payment safety checklist</p>
                <div className="mt-2.5 space-y-2 text-xs text-[#142C43]">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={safetyChecks.verifiedName}
                      onChange={(e) => setSafetyChecks((s) => ({ ...s, verifiedName: e.target.checked }))}
                      className="h-4 w-4 accent-[#00BAF2]"
                    />
                    <span>I confirmed the recipient&apos;s real name or phone number independently.</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={safetyChecks.noPressure}
                      onChange={(e) => setSafetyChecks((s) => ({ ...s, noPressure: e.target.checked }))}
                      className="h-4 w-4 accent-[#00BAF2]"
                    />
                    <span>Nobody is threatening account blocking or rushing this transfer.</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={safetyChecks.noPinForReceive}
                      onChange={(e) => setSafetyChecks((s) => ({ ...s, noPinForReceive: e.target.checked }))}
                      className="h-4 w-4 accent-[#00BAF2]"
                    />
                    <span>I am sending money — not entering my UPI PIN to receive a refund.</span>
                  </label>
                </div>
                {allChecklistDone && (
                  <p className="mt-2.5 text-[11px] font-semibold text-[#159B70]">
                    Checklist completed. No money transfer is executed in Sentinel.
                  </p>
                )}
              </div>

              <div className="rounded-lg border border-[#00BAF2]/30 bg-[#00BAF2]/6 p-4">
                <p className="text-[11px] font-semibold text-[#0095C4]">Recommended next action</p>
                <p className="mt-1 text-xs leading-relaxed text-[#102A43]">
                  {result.recommendation}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Community Reports & History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-[#E4EBF2] bg-white lg:col-span-7">
          <div className="space-y-3 border-b border-[#E4EBF2] px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[#102A43]">
                Community Fraud Reports ({communityReports.length})
              </h2>
              <div className="relative w-full sm:w-52">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#66788A]" aria-hidden="true" />
                <input
                  type="search"
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  placeholder="Search UPI or name…"
                  className="h-8 w-full rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] pl-8 pr-3 text-xs focus:border-[#00BAF2] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
            <TrustNetworkGraphic reportCount={communityReports.length} />
          </div>

          {filteredReports.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[#66788A]">
              No matching community fraud signals yet.
            </div>
          ) : (
            <ul className="divide-y divide-[#E4EBF2]">
              {filteredReports.map((report) => {
                const isOwn = report.ownerId === user.uid;
                return (
                  <li key={report.id} className="flex items-start justify-between gap-4 px-5 py-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-[#102A43]">
                          {report.recipientName}
                        </span>
                        <span className="font-mono text-[11px] text-[#66788A]">
                          {report.upiIdNormalized}
                        </span>
                        <span className="text-[11px] font-semibold text-[#DF4D54]">
                          {report.category}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#142C43]">{report.reason}</p>
                      <p className="mt-1 text-[11px] text-[#66788A]">
                        {report.createdAt} · {isOwn ? 'Submitted by you' : 'Anonymized signal'}
                      </p>
                    </div>
                    {isOwn && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteReport(report.id)}
                        disabled={deletingReportId === report.id}
                        className="shrink-0 rounded-lg p-1.5 text-[#66788A] hover:bg-[#DF4D54]/10 hover:text-[#DF4D54] disabled:opacity-50"
                        aria-label={`Delete report for ${report.recipientName}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-[#E4EBF2] bg-white lg:col-span-5">
          <div className="border-b border-[#E4EBF2] px-5 py-4">
            <h2 className="text-sm font-semibold text-[#102A43]">
              Recent Payee Checks ({payeeChecks.length})
            </h2>
            <p className="text-[11px] text-[#66788A]">Saved verification history</p>
          </div>
          {payeeChecks.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-[#66788A]">
              No payees checked yet.
            </div>
          ) : (
            <ul className="divide-y divide-[#E4EBF2]">
              {payeeChecks.slice(0, 10).map((chk) => (
                <li key={chk.id} className="px-5 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#102A43]">
                        {chk.recipientName}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#66788A]">
                        <span className="font-mono font-medium text-[#142C43] tabular-nums">
                          {formatINR(chk.amount)}
                        </span>
                        {chk.upiId ? ` · ${chk.upiId}` : ''} · {chk.timestamp}
                      </p>
                    </div>
                    <RiskLabel category={chk.analysis.category} score={chk.analysis.score} showIcon={false} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {showHighRiskModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F33]/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-[#E4EBF2] bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#DF4D54]/10 text-[#DF4D54]">
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#102A43]">Confirm safety acknowledgement</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#66788A]">
                  Sentinel flagged <strong className="text-[#142C43]">{checkedMeta?.name}</strong> (
                  {formatINR(checkedMeta?.amount ?? 0)}) as High Risk.
                </p>
              </div>
            </div>
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] p-3 text-xs text-[#142C43]">
              <input
                type="checkbox"
                checked={ackChecked}
                onChange={(e) => setAckChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#DF4D54]"
              />
              <span>
                I understand the risk indicators and will independently verify this recipient before entering my UPI PIN anywhere.
              </span>
            </label>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowHighRiskModal(false)}
                className="h-9 rounded-lg border border-[#E4EBF2] px-4 text-xs font-semibold text-[#66788A]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!ackChecked}
                onClick={() => {
                  setAcknowledgedHighRisk(true);
                  setShowHighRiskModal(false);
                }}
                className="h-9 rounded-lg bg-[#102A43] px-4 text-xs font-semibold text-white disabled:opacity-40"
              >
                Acknowledge warning
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
