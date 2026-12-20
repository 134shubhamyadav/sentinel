import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  BookOpen,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  ScanSearch,
  Settings,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { SentinelLogo } from '../components/SentinelLogo';
import { useSentinel } from '../context/SentinelContext';
import type { AppLanguage } from '../types';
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

const LANGUAGES: AppLanguage[] = ['hinglish', 'hindi', 'marathi', 'english'];

export function AppLayout() {
  const {
    settings,
    setLanguage,
    notifications,
    unreadNotificationsCount,
    markAllNotificationsRead,
    metrics,
  } = useSentinel();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const mobileQuickLinks = [
    NAV_ITEMS[0],
    NAV_ITEMS[1],
    NAV_ITEMS[2],
    NAV_ITEMS[3],
    NAV_ITEMS[4],
  ];

  return (
    <div className="min-h-screen bg-[#F5F8FC] text-[#172B4D]">
      <div className="flex min-h-screen">
        {/* Compact Desktop Sidebar */}
        <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col border-r border-[#E5EAF0] bg-white lg:flex">
          <div className="flex h-16 items-center border-b border-[#E5EAF0] px-5">
            <NavLink to="/" aria-label="Paytm Sentinel home">
              <SentinelLogo />
            </NavLink>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Primary navigation">
            <ul className="space-y-1">
              {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      `flex items-center justify-between rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#00BAF2]/10 text-[#102A43]'
                          : 'text-[#64748B] hover:bg-[#F5F8FC] hover:text-[#172B4D]'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span className="flex items-center gap-2.5">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#00BAF2]' : 'text-[#64748B]'}`}
                            aria-hidden="true"
                          />
                          <span>{label}</span>
                        </span>
                        {to === '/complaints' && metrics.activeComplaintsCount > 0 && (
                          <span className="font-mono text-[11px] font-semibold text-[#B45309] tabular-nums">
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

          <div className="border-t border-[#E5EAF0] px-5 py-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#102A43]">
              <ShieldCheck className="h-4 w-4 text-[#16A36A]" aria-hidden="true" />
              <span>Sentinel Active</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#64748B]">
              Prototype using simulated data. National cybercrime helpline: <span className="font-mono font-semibold text-[#172B4D]">1930</span>.
            </p>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-[#102A43]/40"
              onClick={() => setDrawerOpen(false)}
              aria-hidden="true"
            />
            <div className="relative flex w-64 max-w-[82vw] flex-col bg-white shadow-xl">
              <div className="flex h-16 items-center justify-between border-b border-[#E5EAF0] px-5">
                <SentinelLogo />
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F5F8FC] hover:text-[#172B4D]"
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
                              : 'text-[#64748B] hover:bg-[#F5F8FC] hover:text-[#172B4D]'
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
            </div>
          </div>
        )}

        {/* Main Content Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Header */}
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#E5EAF0] bg-white px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open menu"
                className="rounded-lg p-2 text-[#172B4D] hover:bg-[#F5F8FC] lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="lg:hidden">
                <SentinelLogo />
              </div>
              <div className="hidden items-center gap-2 text-xs text-[#64748B] lg:flex">
                <ShieldCheck className="h-4 w-4 text-[#16A36A]" aria-hidden="true" />
                <span className="font-medium text-[#172B4D]">Protected</span>
                <span aria-hidden="true">·</span>
                <span>Your Money. Your Safety. Your Voice.</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              {/* Language Selector */}
              <label className="sr-only" htmlFor="header-language-select">
                Language preference
              </label>
              <select
                id="header-language-select"
                value={settings.language}
                onChange={(e) => setLanguage(e.target.value as AppLanguage)}
                className="h-9 rounded-lg border border-[#E5EAF0] bg-[#F5F8FC] px-2.5 text-xs font-medium text-[#172B4D] focus:border-[#00BAF2] focus:bg-white focus:outline-none"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {getLanguageLabel(lang)}
                  </option>
                ))}
              </select>

              {/* Notification Popover */}
              <div ref={notifRef} className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  aria-label="Notifications"
                  className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5EAF0] bg-white text-[#172B4D] transition-colors hover:bg-[#F5F8FC]"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unreadNotificationsCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E5484D] px-1 font-mono text-[10px] font-semibold text-white tabular-nums">
                      {unreadNotificationsCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-xl border border-[#E5EAF0] bg-white shadow-lg">
                    <div className="flex items-center justify-between border-b border-[#E5EAF0] px-4 py-3">
                      <span className="text-xs font-semibold text-[#102A43]">Security alerts</span>
                      {unreadNotificationsCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="text-xs font-medium text-[#00BAF2] hover:underline"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <ul className="max-h-72 divide-y divide-[#E5EAF0] overflow-y-auto">
                      {notifications.map((n) => (
                        <li key={n.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              navigate(n.route);
                            }}
                            className={`block w-full px-4 py-3 text-left transition-colors hover:bg-[#F5F8FC] ${
                              n.read ? 'bg-white' : 'bg-[#00BAF2]/5'
                            }`}
                          >
                            <p className="text-xs font-semibold text-[#172B4D]">{n.title}</p>
                            <p className="mt-0.5 text-xs text-[#64748B]">{n.detail}</p>
                            <p className="mt-1 font-mono text-[10px] text-[#64748B] tabular-nums">
                              {n.timestamp}
                            </p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* User Profile */}
              <NavLink
                to="/settings"
                className="flex items-center gap-2 rounded-lg border border-[#E5EAF0] bg-white px-2 py-1.5 transition-colors hover:bg-[#F5F8FC] whitespace-nowrap shrink-0"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#102A43] text-[11px] font-semibold text-white">
                  S
                </span>
                <span className="hidden text-xs font-semibold text-[#172B4D] sm:inline">
                  Shubham
                </span>
              </NavLink>
            </div>
          </header>

          {/* Page Outlet */}
          <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Compact Mobile Bottom Navigation */}
      <nav
        aria-label="Bottom quick navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-[#E5EAF0] bg-white px-1 lg:hidden"
      >
        {mobileQuickLinks.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 rounded-md px-2 py-1.5 text-[10px] font-medium ${
                isActive ? 'text-[#00BAF2]' : 'text-[#64748B]'
              }`
            }
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span className="max-w-[60px] truncate">{label.split(' ')[0]}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
