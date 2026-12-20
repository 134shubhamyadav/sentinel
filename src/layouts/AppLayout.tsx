import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Bell,
  BookOpen,
  ClipboardList,
  CreditCard,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  ScanSearch,
  Settings,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { SentinelLogo } from '../components/SentinelLogo';
import { VoiceAssistantDock } from '../components/voice/VoiceAssistantDock';
import { useSentinel } from '../context/SentinelContext';
import { UI_STRINGS } from '../data/uiStrings';
import { getLanguageLabel } from '../utils/format';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/assistant', label: 'Sentinel Assistant', icon: MessageSquareText, end: false },
  { to: '/scam-detection', label: 'Scam Detection', icon: ScanSearch, end: false },
  { to: '/payee-verification', label: 'Payee Verification', icon: UserCheck, end: false },
  { to: '/complaints', label: 'Complaints & Tracking', icon: ClipboardList, end: false },
  { to: '/transactions', label: 'Transaction History', icon: CreditCard, end: false },
  { to: '/education', label: 'Security Education', icon: BookOpen, end: false },
  { to: '/settings', label: 'Settings', icon: Settings, end: false },
];

export function AppLayout() {
  const {
    user,
    settings,
    metrics,
    scamScans,
    complaints,
    transactions,
    demoMode,
    setDemoMode,
    signOutUser,
    pendingNavigationRoute,
    clearPendingNavigation,
  } = useSentinel();
  const t = UI_STRINGS[settings.language] ?? UI_STRINGS.english;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setDrawerOpen(false);
    setNotifOpen(false);
  }, [location.pathname]);

  // Execute validated server-dispatched voice navigation across all screens (including /assistant)
  useEffect(() => {
    if (!pendingNavigationRoute) return;
    const target = pendingNavigationRoute;
    clearPendingNavigation();
    if (location.pathname !== target) {
      navigate(target);
    }
  }, [clearPendingNavigation, location.pathname, navigate, pendingNavigationRoute]);

  useEffect(() => {
    if (!notifOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [notifOpen]);

  const notifications = useMemo(() => {
    const list: Array<{ id: string; title: string; detail: string; to: string }> = [];
    for (const s of scamScans.filter((x) => x.analysis.category === 'High').slice(0, 2)) {
      list.push({
        id: `n-s-${s.id}`,
        title: `High-risk ${s.channel} scan`,
        detail: `${s.analysis.score}/100 · ${s.analysis.headline || 'Suspicious pattern detected'}`,
        to: '/scam-detection',
      });
    }
    for (const t of transactions.filter((x) => x.status === 'Flagged').slice(0, 2)) {
      list.push({
        id: `n-t-${t.id}`,
        title: `Flagged payment to ${t.recipient}`,
        detail: `${t.riskCategory} risk · ${t.txDate}`,
        to: '/transactions',
      });
    }
    for (const c of complaints.filter((x) => x.status !== 'Resolved').slice(0, 2)) {
      list.push({
        id: `n-c-${c.id}`,
        title: `Complaint ${c.referenceCode} is ${c.status}`,
        detail: c.category,
        to: '/complaints',
      });
    }
    return list.slice(0, 5);
  }, [complaints, scamScans, transactions]);

  const firstName = (user.displayName || user.email?.split('@')[0] || 'User').split(' ')[0];
  const initial = firstName.charAt(0).toUpperCase();

  const mobileQuickLinks = [
    NAV_ITEMS[0],
    NAV_ITEMS[1],
    NAV_ITEMS[2],
    NAV_ITEMS[3],
    NAV_ITEMS[4],
  ];

  return (
    <div className="min-h-screen bg-[#F4F8FC] text-[#142C43]">
      <div className="flex min-h-screen">
        {/* Desktop Compact Fixed Sidebar */}
        <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col border-r border-[#E4EBF2] bg-white lg:flex">
          <div className="flex h-16 items-center border-b border-[#E4EBF2] px-5">
            <NavLink to="/" aria-label="Paytm Sentinel home">
              <SentinelLogo />
            </NavLink>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-5" aria-label="Primary navigation">
            <ul className="space-y-0.5">
              {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      `relative flex items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'text-[#102A43]'
                          : 'text-[#66788A] hover:bg-[#F4F8FC] hover:text-[#142C43]'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <motion.span
                            layoutId="sentinel-nav-active"
                            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                            className="absolute inset-0 rounded-xl bg-[#0B1F33]/[0.06] border border-[#00BAF2]/25"
                          />
                        )}
                        <span className="relative z-10 flex items-center gap-2.5">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#0095C4]' : 'text-[#66788A]'}`}
                            aria-hidden="true"
                          />
                          <span>{label}</span>
                        </span>
                        {to === '/complaints' && metrics.activeComplaintsCount > 0 && (
                          <span className="relative z-10 font-mono text-[11px] font-semibold text-[#B45309] tabular-nums">
                            {metrics.activeComplaintsCount}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className="space-y-3 border-t border-[#E4EBF2] px-5 py-4">
            <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-medium text-[#142C43]">
              <span>Demo Mode</span>
              <input
                type="checkbox"
                checked={demoMode}
                onChange={(e) => setDemoMode(e.target.checked)}
                className="h-4 w-4 accent-[#00BAF2]"
              />
            </label>
            <p className="text-[11px] leading-relaxed text-[#66788A]">
              {demoMode
                ? 'Showing simulated scenarios alongside your live account.'
                : 'Connected to live records. Helpline: '}
              {!demoMode && <span className="font-mono font-semibold text-[#102A43]">1930</span>}
            </p>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#66788A] transition-colors hover:text-[#DF4D54]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </aside>

        {/* Mobile Collapsible Drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-[#0B1F33]/45"
              onClick={() => setDrawerOpen(false)}
              aria-hidden="true"
            />
            <div className="relative flex w-68 max-w-[82vw] flex-col bg-white shadow-xl">
              <div className="flex h-16 items-center justify-between border-b border-[#E4EBF2] px-5">
                <SentinelLogo />
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-2 text-[#66788A] hover:bg-[#F4F8FC] hover:text-[#142C43]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto p-3" aria-label="Mobile navigation">
                <ul className="space-y-1">
                  {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                    <li key={to}>
                      <NavLink
                        to={to}
                        end={end}
                        className={({ isActive }) =>
                          `flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium ${
                            isActive
                              ? 'bg-[#00BAF2]/10 text-[#102A43]'
                              : 'text-[#66788A] hover:bg-[#F4F8FC] hover:text-[#142C43]'
                          }`
                        }
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>{label}</span>
                        </span>
                        {to === '/complaints' && metrics.activeComplaintsCount > 0 && (
                          <span className="font-mono text-xs font-semibold text-[#B45309] tabular-nums">
                            {metrics.activeComplaintsCount}
                          </span>
                        )}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </nav>
              <div className="space-y-3 border-t border-[#E4EBF2] p-4">
                <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-[#142C43]">
                  <span>Demo Mode</span>
                  <input
                    type="checkbox"
                    checked={demoMode}
                    onChange={(e) => setDemoMode(e.target.checked)}
                    className="h-4 w-4 accent-[#00BAF2]"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="inline-flex items-center gap-2 text-xs font-semibold text-[#DF4D54]"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E4EBF2] bg-white/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open menu"
                className="rounded-lg p-2 text-[#142C43] hover:bg-[#F4F8FC] lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="lg:hidden">
                <SentinelLogo />
              </div>
              <div className="hidden items-center gap-2 text-xs text-[#66788A] lg:flex whitespace-nowrap">
                <ShieldCheck className="h-4 w-4 text-[#159B70]" aria-hidden="true" />
                <span className="font-semibold text-[#102A43]">
                  {demoMode ? t.demoModeLabel : t.protectedLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span>{t.brandTagline}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {/* Single read-only link pointing to unified Settings & Profile */}
              <Link
                to="/settings"
                title={t.settingsLinkHint}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E4EBF2] bg-[#F4F8FC] px-2.5 text-xs font-medium text-[#142C43] transition-colors hover:border-[#00BAF2] hover:bg-white whitespace-nowrap shrink-0"
              >
                <Globe className="h-3.5 w-3.5 text-[#0095C4]" aria-hidden="true" />
                <span>{getLanguageLabel(settings.language)}</span>
              </Link>

              {/* Functional Notifications Popover */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-label="Security notifications"
                  className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#E4EBF2] bg-white text-[#142C43] transition-colors hover:bg-[#F4F8FC]"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {notifications.length > 0 && (
                    <span className="absolute right-1.5 top-1.5 font-mono text-[9px] font-bold leading-none text-[#DF4D54]">
                      {notifications.length}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-[#E4EBF2] bg-white p-3 shadow-lg">
                    <div className="flex items-center justify-between border-b border-[#E4EBF2] pb-2">
                      <span className="text-xs font-semibold text-[#102A43]">Safety alerts</span>
                      <span className="text-[11px] text-[#66788A] tabular-nums">
                        {notifications.length} item{notifications.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="py-5 text-center text-xs text-[#66788A]">
                        No active warnings right now.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#E4EBF2]">
                        {notifications.map((item) => (
                          <li key={item.id}>
                            <Link
                              to={item.to}
                              onClick={() => setNotifOpen(false)}
                              className="block rounded-lg px-2 py-2.5 transition-colors hover:bg-[#F4F8FC]"
                            >
                              <p className="text-xs font-semibold text-[#102A43]">{item.title}</p>
                              <p className="mt-0.5 text-[11px] text-[#66788A]">{item.detail}</p>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <NavLink
                to="/settings"
                className="flex items-center gap-2 rounded-lg border border-[#E4EBF2] bg-white px-2 py-1.5 transition-colors hover:bg-[#F4F8FC] whitespace-nowrap shrink-0"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#102A43] text-[11px] font-semibold text-white">
                  {initial}
                </span>
                <span className="hidden text-xs font-semibold text-[#142C43] sm:inline">
                  {firstName}
                </span>
              </NavLink>
            </div>
          </header>

          {demoMode && (
            <div className="border-b border-[#E8A23A]/30 bg-[#E8A23A]/10 px-4 py-2 text-center text-xs font-medium text-[#7C4A03] sm:px-6 lg:px-8">
              Simulated Demo Mode is active — sample scans, payees, and complaint CMP1023 are shown for walkthroughs. Live Firestore records remain separate.
            </div>
          )}

          <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:pb-12">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Bottom quick navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-[#E4EBF2] bg-white px-1 lg:hidden"
      >
        {mobileQuickLinks.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-md px-2 py-1 text-[10px] font-medium ${
                isActive ? 'text-[#0095C4]' : 'text-[#66788A]'
              }`
            }
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span className="max-w-[60px] truncate">{label.split(' ')[0]}</span>
          </NavLink>
        ))}
      </nav>
      <VoiceAssistantDock />
    </div>
  );
}
