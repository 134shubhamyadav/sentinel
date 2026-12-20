import { useState } from 'react';
import { Lock, MessageSquareText, ScanSearch, ShieldCheck, UserCheck } from 'lucide-react';
import { SentinelLogo } from './SentinelLogo';

interface AuthScreenProps {
  onSignIn: () => Promise<void>;
  error: string | null;
}

export function AuthScreen({ onSignIn, error }: AuthScreenProps) {
  const [signingIn, setSigningIn] = useState(false);

  const handleClick = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#F5F8FC] text-[#172B4D]">
      <header className="border-b border-[#E5EAF0] bg-white px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <SentinelLogo />
          <span className="text-xs font-medium text-[#64748B]">
            Your Money. Your Safety. Your Voice.
          </span>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-5xl grid-cols-1 items-center gap-10 px-6 py-12 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <h1 className="text-3xl font-bold tracking-tight text-[#102A43] sm:text-4xl">
            Live conversational protection for every payment.
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-[#64748B]">
            Verify suspicious messages before you pay, and file tracked complaints if something goes wrong. Sign in with Google to save scans, check crowdsourced UPI fraud reports, and talk safely in English, Hindi, or Marathi.
          </p>

          <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
            <div className="rounded-lg border border-[#E5EAF0] bg-white p-4">
              <ScanSearch className="h-5 w-5 text-[#0099CC]" aria-hidden="true" />
              <p className="mt-2 text-xs font-semibold text-[#102A43]">Live Scam Analysis</p>
              <p className="mt-0.5 text-[11px] text-[#64748B]">
                Real-time contextual AI evaluation on every message.
              </p>
            </div>
            <div className="rounded-lg border border-[#E5EAF0] bg-white p-4">
              <UserCheck className="h-5 w-5 text-[#0099CC]" aria-hidden="true" />
              <p className="mt-2 text-xs font-semibold text-[#102A43]">Community Reports</p>
              <p className="mt-0.5 text-[11px] text-[#64748B]">
                Crowdsourced suspicious UPI flags stored live in Firestore.
              </p>
            </div>
            <div className="rounded-lg border border-[#E5EAF0] bg-white p-4">
              <MessageSquareText className="h-5 w-5 text-[#0099CC]" aria-hidden="true" />
              <p className="mt-2 text-xs font-semibold text-[#102A43]">Synced Complaints</p>
              <p className="mt-0.5 text-[11px] text-[#64748B]">
                Private real-time grievance tracking and timeline history.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#E5EAF0] bg-white p-7 shadow-sm lg:col-span-5">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[#102A43]">
            <ShieldCheck className="h-5 w-5 text-[#16A36A]" aria-hidden="true" />
            <span>Sign in to Paytm Sentinel</span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
            Your complaints, scans, payee checks, and imported transactions are strictly isolated to your authenticated Google account.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-[#E5484D]/30 bg-[#E5484D]/8 px-3.5 py-2.5 text-xs text-[#B91C1C]"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={handleClick}
            className="mt-6 flex h-11 w-full items-center justify-center gap-2.5 rounded-lg bg-[#102A43] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#193b5c] disabled:opacity-60"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#FFFFFF"
                d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.5c-.2 1.2-.9 2.3-2 3v2.5h3.2c1.9-1.7 3.1-4.3 3.1-7.4Z"
              />
              <path
                fill="#34D399"
                d="M12 22c2.7 0 5-.9 6.7-2.4l-3.2-2.5c-.9.6-2.1 1-3.5 1-2.7 0-4.9-1.8-5.7-4.2H2.9v2.6C4.6 19.8 8 22 12 22Z"
              />
              <path
                fill="#FBBF24"
                d="M6.3 13.9c-.2-.6-.3-1.2-.3-1.9s.1-1.3.3-1.9V7.5H2.9C2.3 8.9 2 10.4 2 12s.3 3.1.9 4.5l3.4-2.6Z"
              />
              <path
                fill="#00BAF2"
                d="M12 5.9c1.5 0 2.8.5 3.9 1.5l2.9-2.9C17 2.9 14.7 2 12 2 8 2 4.6 4.2 2.9 7.5l3.4 2.6c.8-2.4 3-4.2 5.7-4.2Z"
              />
            </svg>
            <span>{signingIn ? 'Signing in…' : 'Continue with Google'}</span>
          </button>

          <div className="mt-5 flex items-start gap-2 rounded-lg bg-[#F5F8FC] p-3 text-[11px] leading-relaxed text-[#64748B]">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#64748B]" aria-hidden="true" />
            <span>
              We never ask for OTPs, UPI PINs, CVVs, or banking passwords. This app does not connect to private Paytm bank ledgers.
            </span>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#E5EAF0] bg-white px-6 py-4 text-center text-[11px] text-[#64748B]">
        National Cybercrime Helpline (India): <strong className="font-mono text-[#102A43]">1930</strong> · cybercrime.gov.in
      </footer>
    </div>
  );
}
