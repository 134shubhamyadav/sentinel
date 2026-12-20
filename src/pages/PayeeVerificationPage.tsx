import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { RiskLabel } from '../components/RiskLabel';
import { RiskMeter } from '../components/RiskMeter';
import { useSentinel } from '../context/SentinelContext';
import { analyzePayeeRisk } from '../services/payeeRisk';
import type { Payee, RiskAnalysis, VerificationTier } from '../types';
import { formatINR } from '../utils/format';

const TIER_META: Record<VerificationTier, { color: string; desc: string }> = {
  'Verified identity': {
    color: 'text-[#16A36A]',
    desc: 'Confirmed banking handle with consistent past history.',
  },
  'Known recipient': {
    color: 'text-[#16A36A]',
    desc: 'Recognized contact from prior successful transfers.',
  },
  'Previously used recipient': {
    color: 'text-[#0099CC]',
    desc: 'Paid earlier with zero suspicious reports.',
  },
  'Unverified recipient': {
    color: 'text-[#B45309]',
    desc: 'No verification data or prior history available.',
  },
};

export function PayeeVerificationPage() {
  const { payees, addPayeeCheck } = useSentinel();
  const [recipient, setRecipient] = useState('Ramesh Kumar');
  const [amount, setAmount] = useState('10000');
  const [isOddHour, setIsOddHour] = useState(false);
  const [result, setResult] = useState<(RiskAnalysis & { payee?: Payee }) | null>(() =>
    analyzePayeeRisk(payees, 'Ramesh Kumar', 10000),
  );
  const [extraConfirmChecked, setExtraConfirmChecked] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [prototypeAckMessage, setPrototypeAckMessage] = useState<string | null>(null);

  const runVerification = (name: string, amt: number, oddHour = isOddHour) => {
    const analysis = analyzePayeeRisk(payees, name, amt, { isOddHour: oddHour });
    setResult(analysis);
    setExtraConfirmChecked(false);
    setPrototypeAckMessage(null);
    addPayeeCheck(analysis.subject ?? name, amt, analysis);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const numericAmount = Number(amount);
    if (!recipient.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) return;
    runVerification(recipient.trim(), numericAmount);
  };

  const handleProceedSimulation = () => {
    if (!result) return;
    if (result.requiresExtraConfirmation) {
      setConfirmModalOpen(true);
      return;
    }
    setPrototypeAckMessage(
      `Simulation complete: Verification reviewed for ${result.subject} (${formatINR(result.amount ?? 0)}). No real money transfer is performed in this prototype.`,
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#102A43]">Payee Verification</h1>
        <p className="mt-0.5 text-sm text-[#64748B]">
          Evaluate recipient history, verification indicators, suspicious reports, and transfer amounts before paying.
        </p>
      </div>

      {/* Verification Tier Distinction Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(Object.keys(TIER_META) as VerificationTier[]).map((tier) => (
          <div key={tier} className="rounded-lg border border-[#E5EAF0] bg-white px-4 py-3">
            <p className={`text-xs font-semibold ${TIER_META[tier].color}`}>{tier}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-[#64748B]">
              {TIER_META[tier].desc}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        {/* Form */}
        <section className="rounded-xl border border-[#E5EAF0] bg-white p-6 xl:col-span-5">
          <h2 className="text-sm font-semibold text-[#102A43]">Verify a payment recipient</h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Demo prototype only — no real money transfers are executed.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="payee-recipient" className="block text-xs font-medium text-[#172B4D]">
                Recipient name or UPI ID
              </label>
              <input
                id="payee-recipient"
                type="text"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="e.g. Ramesh Kumar"
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] px-3.5 text-sm text-[#172B4D] focus:border-[#00BAF2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00BAF2]/20"
              />
            </div>

            <div>
              <label htmlFor="payee-amount" className="block text-xs font-medium text-[#172B4D]">
                Amount (INR)
              </label>
              <input
                id="payee-amount"
                type="number"
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] px-3.5 font-mono text-sm text-[#172B4D] tabular-nums focus:border-[#00BAF2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#00BAF2]/20"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {[850, 1500, 4500, 10000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(String(preset))}
                    className="rounded border border-[#E5EAF0] bg-[#F5F8FC] px-2.5 py-1 font-mono text-xs text-[#172B4D] tabular-nums hover:border-[#00BAF2] hover:bg-white"
                  >
                    {formatINR(preset)}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#64748B]">
              <input
                type="checkbox"
                checked={isOddHour}
                onChange={(e) => setIsOddHour(e.target.checked)}
                className="h-4 w-4 rounded border-[#E5EAF0] text-[#00BAF2]"
              />
              <span>Simulate late-night payment timing</span>
            </label>

            <button
              type="submit"
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#00BAF2] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:bg-[#00a6d9]"
            >
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              <span>Check recipient risk</span>
            </button>
          </form>

          <p className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-[#64748B]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0099CC]" aria-hidden="true" />
            <span>
              Being a new recipient never proves someone is a scammer. Sentinel surfaces context so you can verify independently.
            </span>
          </p>
        </section>

        {/* Verification Result */}
        <section className="rounded-xl border border-[#E5EAF0] bg-white p-6 xl:col-span-7">
          {!result ? (
            <div className="py-16 text-center text-sm text-[#64748B]">
              Enter a recipient and amount to verify.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5EAF0] pb-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <RiskLabel category={result.category} score={result.score} />
                    {result.verificationTier && (
                      <span className="text-xs font-medium text-[#64748B]">
                        · {result.verificationTier}
                      </span>
                    )}
                  </div>
                  <h2 className="mt-2 text-xl font-bold text-[#102A43]">
                    {result.subject}
                  </h2>
                  <p className="mt-0.5 font-mono text-xs text-[#64748B] tabular-nums">
                    {result.payee ? `${result.payee.upiId} · ${result.payee.bankLabel}` : 'External / unrecorded UPI handle'} · Amount: {formatINR(result.amount ?? 0)}
                  </p>
                </div>

                <RiskMeter score={result.score} category={result.category} compact />
              </div>

              {/* High-risk prominent warning */}
              {result.category === 'High' && (
                <div className="flex items-start gap-3 rounded-lg border border-[#E5484D]/35 bg-[#E5484D]/8 p-4">
                  <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#E5484D]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#B91C1C]">
                      High-risk warning — additional confirmation required
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[#7F1D1D]">
                      This handle has simulated suspicious activity reports. Never proceed solely on phone call pressure or unknown links.
                    </p>
                  </div>
                </div>
              )}

              <div>
                <h3 className="text-xs font-semibold text-[#102A43]">Verification indicators &amp; warning reasons</h3>
                <ul className="mt-2.5 space-y-2">
                  {result.reasons.map((reason, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs leading-relaxed text-[#172B4D]">
                      {result.category === 'Low' ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A36A]" aria-hidden="true" />
                      ) : (
                        <AlertTriangle
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            result.category === 'High' ? 'text-[#E5484D]' : 'text-[#F59E0B]'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg bg-[#F5F8FC] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                  Recommended next action
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#172B4D]">
                  {result.recommendation}
                </p>
              </div>

              {/* Prototype Acknowledgement Control */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF0] pt-4">
                <span className="text-[11px] text-[#64748B]">
                  Prototype mode: real money transfers are disabled.
                </span>
                <button
                  type="button"
                  onClick={handleProceedSimulation}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                    result.category === 'High'
                      ? 'bg-[#E5484D] text-white hover:bg-[#cc3c41]'
                      : 'bg-[#102A43] text-white hover:bg-[#193b5c]'
                  }`}
                >
                  {result.category === 'High'
                    ? 'Review extra confirmation'
                    : 'Simulate proceed (No transfer)'}
                </button>
              </div>

              {prototypeAckMessage && (
                <div className="flex items-start gap-2 rounded-lg border border-[#16A36A]/30 bg-[#16A36A]/8 px-3.5 py-2.5 text-xs text-[#14532D]">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#16A36A]" aria-hidden="true" />
                  <span>{prototypeAckMessage}</span>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Mock Recipients Directory */}
      <section className="overflow-hidden rounded-xl border border-[#E5EAF0] bg-white">
        <div className="border-b border-[#E5EAF0] px-6 py-4">
          <h2 className="text-sm font-semibold text-[#102A43]">Mock recipient directory</h2>
          <p className="text-xs text-[#64748B]">
            Click any recipient to run a verification check with illustrative amounts
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5EAF0] bg-[#F5F8FC] text-xs font-medium text-[#64748B]">
                <th className="px-6 py-3">Recipient</th>
                <th className="px-4 py-3">Verification status</th>
                <th className="px-4 py-3">Prior history</th>
                <th className="px-4 py-3 text-right">Reports</th>
                <th className="px-4 py-3 text-right">Test amount</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5EAF0]">
              {payees.map((p) => {
                const defaultTestAmt =
                  p.name === 'Ramesh Kumar'
                    ? 10000
                    : p.name === 'Amit Patel'
                      ? 4500
                      : p.name === 'Unknown Merchant'
                        ? 5000
                        : p.lastPaidAmount ?? 1000;
                return (
                  <tr key={p.id} className="hover:bg-[#F5F8FC]/70">
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-[#172B4D]">{p.name}</p>
                      <p className="font-mono text-xs text-[#64748B]">{p.upiId}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`text-xs font-semibold ${TIER_META[p.verificationTier].color}`}>
                        {p.verificationTier}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#64748B]">
                      {p.previouslyPaid
                        ? `Paid ${p.previousTxCount} times · Last ${p.lastPaidDate}`
                        : 'New recipient (no prior history)'}
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums ${
                        p.reportedSuspicious ? 'text-[#E5484D]' : 'text-[#16A36A]'
                      }`}
                    >
                      {p.reportedSuspicious ? `${p.reportCount} suspicious` : '0'}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-[#172B4D] tabular-nums">
                      {formatINR(defaultTestAmt)}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setRecipient(p.name);
                          setAmount(String(defaultTestAmt));
                          runVerification(p.name, defaultTestAmt);
                        }}
                        className="rounded-md border border-[#E5EAF0] bg-white px-3 py-1.5 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#00BAF2] hover:text-[#0099CC] whitespace-nowrap"
                      >
                        Verify
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Extra High-Risk Confirmation Modal */}
      {confirmModalOpen && result && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/50 p-4"
          onClick={() => setConfirmModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="high-risk-confirm-title"
        >
          <div
            className="w-full max-w-md rounded-xl border border-[#E5EAF0] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-[#E5484D]" aria-hidden="true" />
              <div>
                <h2 id="high-risk-confirm-title" className="text-base font-bold text-[#102A43]">
                  Additional confirmation required
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                  <strong className="text-[#172B4D]">{result.subject}</strong> ({formatINR(result.amount ?? 0)}) has been flagged as <strong className="text-[#E5484D]">High risk ({result.score}/100)</strong>. No actual money transfer occurs in this prototype.
                </p>
              </div>
            </div>

            <label className="mt-5 flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] p-3 text-xs text-[#172B4D]">
              <input
                type="checkbox"
                checked={extraConfirmChecked}
                onChange={(e) => setExtraConfirmChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#E5EAF0] text-[#E5484D]"
              />
              <span>
                I understand the suspicious activity warnings and that this step is strictly a simulated safety confirmation.
              </span>
            </label>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmModalOpen(false)}
                className="rounded-lg border border-[#E5EAF0] bg-white px-4 py-2 text-xs font-medium text-[#172B4D] hover:bg-[#F5F8FC]"
              >
                Cancel &amp; stay safe
              </button>
              <button
                type="button"
                disabled={!extraConfirmChecked}
                onClick={() => {
                  setConfirmModalOpen(false);
                  setPrototypeAckMessage(
                    `Extra confirmation recorded for ${result.subject} (prototype only — zero money transferred).`,
                  );
                }}
                className="rounded-lg bg-[#E5484D] px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:bg-[#E5EAF0] disabled:text-[#64748B]"
              >
                Acknowledge (Simulation)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
