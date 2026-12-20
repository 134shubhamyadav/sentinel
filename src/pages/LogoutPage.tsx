import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, LogIn, ShieldCheck } from 'lucide-react';
import { SentinelLogo } from '../components/SentinelLogo';
import { UI_STRINGS } from '../data/uiStrings';
import type { AppLanguage } from '../types';

interface LogoutPageProps {
  language?: AppLanguage;
  onSignIn: () => Promise<void>;
  error?: string | null;
}

export function LogoutPage({ language = 'english', onSignIn, error }: LogoutPageProps) {
  const [signingIn, setSigningIn] = useState(false);
  const t = UI_STRINGS[language] ?? UI_STRINGS.english;

  const handleSignBackIn = async () => {
    setSigningIn(true);
    try {
      await onSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-[#0B1F33] text-white">
      {/* Subtle editorial grid + radial cyan glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_72%_18%,rgba(0,186,242,0.20),transparent_42%),radial-gradient(circle_at_18%_82%,rgba(21,155,112,0.14),transparent_40%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.06] [background-image:linear-gradient(to_right,#fff_1px,transparent_1px),linear-gradient(to_bottom,#fff_1px,transparent_1px)] [background-size:64px_64px]"
      />

      <header className="relative z-10 border-b border-white/10 px-6 py-5">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <div className="rounded-lg bg-white/95 px-2.5 py-1.5">
            <SentinelLogo />
          </div>
          <span className="hidden text-xs font-medium text-slate-300 sm:inline">
            {t.brandTagline}
          </span>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-5xl px-6 py-14">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12"
        >
          <div className="space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2 border-b border-[#00BAF2]/40 pb-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#7CE3FF]">
              <CheckCircle2 className="h-4 w-4 text-[#159B70]" aria-hidden="true" />
              <span>Session Ended</span>
            </div>

            <h1 className="text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl">
              {t.logoutTitle}
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              {t.logoutSubtitle}
            </p>

            {error && (
              <div
                role="alert"
                className="max-w-md rounded-xl border border-[#DF4D54]/45 bg-[#DF4D54]/15 px-4 py-3 text-xs text-rose-100"
              >
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleSignBackIn()}
                className="sentinel-accent-gradient inline-flex h-12 items-center gap-2.5 rounded-xl px-6 text-sm font-semibold text-[#0B1F33] shadow-[0_14px_34px_-12px_rgba(0,186,242,0.55)] transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-60"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>{signingIn ? 'Signing in…' : t.signBackIn}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs text-slate-400">{t.stayOnSignOutNote}</p>
          </div>

          <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-7 backdrop-blur-md lg:col-span-5">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
              <ShieldCheck className="h-5 w-5 text-[#00BAF2]" aria-hidden="true" />
              <span>{t.logoutSafetyTitle}</span>
            </div>

            <ul className="mt-5 divide-y divide-white/10">
              {t.logoutSafetyTips.map((tip, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3 py-3.5 text-xs leading-relaxed text-slate-200 first:pt-0 last:pb-0"
                >
                  <span className="mt-0.5 font-mono text-[11px] font-bold text-[#7CE3FF] tabular-nums">
                    0{idx + 1}
                  </span>
                  <span>{tip}</span>
                </li>
              ))}
            </ul>

            <div className="mt-6 border-t border-white/10 pt-4 text-[11px] text-slate-300">
              National Cybercrime Helpline (India):{' '}
              <strong className="font-mono text-sm font-bold text-white tabular-nums">1930</strong>
              <span className="mx-2 text-slate-500">·</span>
              <span>cybercrime.gov.in</span>
            </div>
          </div>
        </motion.div>
      </main>

      <footer className="relative z-10 border-t border-white/10 px-6 py-4 text-center text-[11px] text-slate-400">
        Paytm Sentinel · Protected session shutdown
      </footer>
    </div>
  );
}
