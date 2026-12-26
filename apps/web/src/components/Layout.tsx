import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { DEMO_ACCOUNT_TTL_HOURS } from '@canli-quiz/shared';
import { useAuth, useSignOut } from '../lib/auth';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import { Button, Spinner } from './ui';

/** Menüsüz, tam ekran sayfalar (ör. sunucu ekranı) için sadece giriş kontrolü. */
export function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/giris" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

/** Giriş yapılmış sayfaların ortak çerçevesi: üst menü ve içerik alanı. */
export function AppLayout() {
  const { user, loading } = useAuth();
  const signOut = useSignOut();
  const location = useLocation();

  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/giris" replace state={{ from: location.pathname }} />;

  return (
    <div className="bg-app theme-scope min-h-screen">
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/75 backdrop-blur-lg">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
          <div className="contents sm:flex sm:items-center sm:gap-8">
            <Link to="/panel" aria-label="Canlı Quiz paneli" className="rounded-lg">
              <Logo size={30} />
            </Link>
            <nav
              aria-label="Ana menü"
              className="order-last -mx-1 flex w-full gap-1 overflow-x-auto text-sm font-semibold whitespace-nowrap sm:order-none sm:mx-0 sm:w-auto sm:overflow-visible"
            >
              <NavItem to="/panel" icon="📚">
                Quizlerim
              </NavItem>
              <NavItem to="/gecmis" icon="📊">
                Oyun geçmişi
              </NavItem>
              <NavItem to="/hesap" icon="⚙️">
                Hesabım
              </NavItem>
            </nav>
          </div>
          <div className="flex items-center gap-2 text-sm whitespace-nowrap">
            <Link
              to="/hesap"
              className="hidden items-center gap-2 rounded-lg font-medium text-slate-700 hover:text-slate-900 sm:flex"
            >
              <span
                className="bg-brand-gradient grid h-8 w-8 place-items-center rounded-full text-sm font-bold text-white"
                aria-hidden
              >
                {user.displayName.trim().charAt(0).toLocaleUpperCase('tr-TR')}
              </span>
              {user.displayName}
            </Link>
            <ThemeToggle />
            <Button variant="ghost" size="sm" onClick={() => signOut('/')}>
              Çıkış yap
            </Button>
          </div>
        </div>
      </header>
      {user.isDemo && (
        <div className="border-b border-amber-200 bg-amber-50">
          <p className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm text-amber-900">
            <span>
              <strong className="font-semibold">🚀 Demo hesabındasın.</strong> İstediğin gibi dene;
              hesap ve içindekiler {DEMO_ACCOUNT_TTL_HOURS} saat sonra silinir.
            </span>
            <button
              type="button"
              className="font-semibold underline underline-offset-4 hover:text-amber-950"
              onClick={() => signOut('/kayit')}
            >
              Kalıcı hesap aç →
            </button>
          </p>
        </div>
      )}
      <main className="mx-auto max-w-5xl px-4 py-8 sm:py-10">
        <Outlet />
      </main>
      <footer className="mx-auto max-w-5xl px-4 pb-8 text-center text-xs text-slate-500">
        <Link to="/gizlilik" className="transition hover:text-slate-600">
          Gizlilik
        </Link>
      </footer>
    </div>
  );
}

function NavItem({ to, icon, children }: { to: string; icon: string; children: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition sm:px-3 pointer-coarse:min-h-11 ${isActive ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-100' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`
      }
    >
      {/* Telefonda üç öğe yan yana sığsın diye simgeler gizlenir. */}
      <span aria-hidden className="hidden sm:inline">
        {icon}
      </span>
      {children}
    </NavLink>
  );
}
