import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  Radio,
  Shield,
  LogOut,
  LogIn,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function MainLayout({ children }) {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { info } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [offline, setOffline] = React.useState(!navigator.onLine);

  React.useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleLogout = () => {
    logout();
    info('Signed out successfully.');
    navigate('/');
  };

  const navItems = [
    { to: '/', label: 'Home', icon: Home, match: (p) => p === '/' },
    {
      to: '/match/demo',
      label: 'Live Match',
      icon: Radio,
      match: (p) => p.startsWith('/match/'),
    },
    ...(isAdmin
      ? [
          {
            to: '/admin',
            label: 'Admin',
            icon: Shield,
            match: (p) => p.startsWith('/admin'),
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen bg-[#080D18] text-white">
      {/* Subtle background glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -left-40 -top-40 h-96 w-96 rounded-full bg-[#00D09C]/8 blur-[120px]" />
        <div className="absolute -right-40 top-20 h-96 w-96 rounded-full bg-[#38BDF8]/8 blur-[130px]" />
      </div>

      {/* Desktop / Mobile Top Header */}
      <header className="glass-nav sticky top-0 z-40 border-b">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="shrink-0 focus-visible:rounded-lg">
            <Logo />
          </Link>

          {/* Desktop Navigation */}
          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-1 md:flex"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.match(location.pathname);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                    active
                      ? 'bg-[#00D09C]/15 text-[#00D09C] ring-1 ring-[#00D09C]/30'
                      : 'text-[#94A3B8] hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right auth actions */}
          <div className="flex items-center gap-2">
            {offline && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-2.5 py-1 text-xs font-medium text-[#FBBF24]">
                <WifiOff className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Offline</span>
              </span>
            )}

            {isAuthenticated ? (
              <div className="flex items-center gap-2">
                <div className="hidden items-center gap-2 rounded-xl border border-white/10 bg-[#172033] px-3 py-1.5 sm:flex">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#00D09C] to-[#38BDF8] text-xs font-bold text-[#080D18]">
                    {user?.name?.charAt(0)?.toUpperCase() || 'F'}
                  </div>
                  <div className="flex flex-col leading-none">
                    <span className="max-w-[120px] truncate text-xs font-semibold text-white">
                      {user?.name}
                    </span>
                    <span className="text-[10px] font-medium uppercase tracking-wide text-[#00D09C]">
                      {user?.role}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#111827] px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-[#EF4444]/40 hover:bg-[#EF4444]/10 hover:text-red-300"
                  aria-label="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/5 hover:text-white sm:text-sm"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Login</span>
                </Link>
                <Link
                  to="/signup"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#00D09C] px-3.5 py-2 text-xs font-bold text-[#080D18] transition hover:bg-[#00e6ac] sm:text-sm"
                >
                  <UserPlus className="h-4 w-4" />
                  <span className="hidden xs:inline sm:inline">Sign Up</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto w-full max-w-7xl px-4 pb-24 pt-5 sm:px-6 md:pb-12">
        {children}
      </main>

      {/* Footer (desktop) */}
      <footer className="relative z-10 hidden border-t border-white/10 bg-[#080D18]/80 py-6 md:block">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 text-xs text-[#94A3B8]">
          <span>Krikbuzz Live — Every Ball. Every Fan. Every Moment.</span>
          <span>Powered by WebSockets, MongoDB Atlas &amp; Google Gemini</span>
        </div>
      </footer>

      {/* Mobile Compact Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="glass-nav pb-safe fixed inset-x-0 bottom-0 z-40 border-t md:hidden"
      >
        <div className="flex items-center justify-around px-2 pt-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.match(location.pathname);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition ${
                  active ? 'text-[#00D09C]' : 'text-[#94A3B8]'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          {!isAuthenticated ? (
            <Link
              to="/login"
              className={`flex flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition ${
                location.pathname === '/login' || location.pathname === '/signup'
                  ? 'text-[#00D09C]'
                  : 'text-[#94A3B8]'
              }`}
            >
              <LogIn className="h-5 w-5" />
              <span>Account</span>
            </Link>
          ) : null}
        </div>
      </nav>
    </div>
  );
}
