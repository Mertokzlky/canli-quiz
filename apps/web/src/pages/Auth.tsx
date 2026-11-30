import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { loginSchema, registerSchema } from '@canli-quiz/shared';
import { DemoButton } from '../components/DemoButton';
import { StageDecor } from '../components/StageDecor';
import { Logo } from '../components/Logo';
import { Alert, Button, TextField } from '../components/ui';
import { ApiRequestError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useFeatures } from '../lib/features';
import { zodFieldErrors } from '../lib/errors';

type Mode = 'login' | 'register';

export function AuthPage({ mode }: { mode: Mode }) {
  const { user, login, register, sessionExpired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/panel';

  const [form, setForm] = useState({ email: '', password: '', displayName: '' });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const features = useFeatures(mode === 'login');

  if (user) return <Navigate to={from} replace />;

  const isRegister = mode === 'register';
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = isRegister ? registerSchema.safeParse(form) : loginSchema.safeParse(form);
    if (!parsed.success) {
      setFields(zodFieldErrors(parsed.error));
      return;
    }
    setFields({});
    setSubmitting(true);
    try {
      if (isRegister) await register(registerSchema.parse(form));
      else await login(loginSchema.parse(form));
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setError(err.message);
        setFields(err.fields);
      } else {
        setError('Beklenmeyen bir hata oluştu');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-dvh">
      <aside className="bg-stage relative isolate hidden w-[44%] max-w-xl flex-col justify-between overflow-hidden p-10 text-white lg:flex">
        <StageDecor />
        <Link to="/" aria-label="Ana sayfa" className="self-start rounded-lg">
          <Logo tone="light" size={36} />
        </Link>
        <div className="flex flex-col gap-6">
          <h2 className="text-4xl font-extrabold tracking-tight text-balance">
            Quizini hazırla, salonu coştur.
          </h2>
          <ul className="flex flex-col gap-3 text-brand-100">
            <li className="flex items-center gap-3">
              <Feature icon="⚡" /> 14 kategoride 700'den fazla hazır soru
            </li>
            <li className="flex items-center gap-3">
              <Feature icon="📱" /> Oyuncular telefondan, hesap açmadan katılır
            </li>
            <li className="flex items-center gap-3">
              <Feature icon="📊" /> Her oyundan sonra soru bazında istatistikler
            </li>
          </ul>
        </div>
        <p className="text-sm text-brand-200">Tamamen ücretsiz.</p>
      </aside>

      <main className="bg-app theme-scope flex flex-1 items-center justify-center px-4 py-12">
        <div className="flex w-full max-w-sm flex-col gap-8">
          <Link to="/" aria-label="Ana sayfa" className="self-center rounded-lg lg:hidden">
            <Logo size={38} />
          </Link>
          <form
            onSubmit={onSubmit}
            noValidate
            className="shadow-card flex flex-col gap-5 rounded-3xl bg-white p-6 ring-1 ring-slate-200/70 sm:p-8"
          >
            <div className="flex flex-col gap-1">
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                {isRegister ? 'Hesap oluştur' : 'Tekrar hoş geldin'}
              </h1>
              <p className="text-sm text-slate-500">
                {isRegister
                  ? 'Birkaç saniyede kendi quizlerini hazırlamaya başla.'
                  : 'Quizlerine ulaşmak için giriş yap.'}
              </p>
            </div>

            {sessionExpired && !error && (
              <p
                role="status"
                className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800"
              >
                Oturumun sona erdi, lütfen tekrar giriş yap.
              </p>
            )}
            {error && <Alert>{error}</Alert>}

            {isRegister && (
              <TextField
                id="displayName"
                label="Adınız"
                autoComplete="name"
                value={form.displayName}
                onChange={set('displayName')}
                error={fields.displayName}
              />
            )}
            <TextField
              id="email"
              label="E-posta"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={set('email')}
              error={fields.email}
            />
            <TextField
              id="password"
              label="Şifre"
              type="password"
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              value={form.password}
              onChange={set('password')}
              error={fields.password}
            />
            {!isRegister && features?.passwordReset && (
              <Link
                to="/sifremi-unuttum"
                className="-mt-3 self-end text-sm font-medium text-brand-600 hover:text-brand-800"
              >
                Şifremi unuttum
              </Link>
            )}

            <Button type="submit" size="lg" disabled={submitting}>
              {submitting ? 'Lütfen bekleyin...' : isRegister ? 'Kayıt ol' : 'Giriş yap'}
            </Button>

            <p className="text-center text-sm text-slate-600">
              {isRegister ? 'Zaten hesabınız var mı? ' : 'Hesabınız yok mu? '}
              <Link
                to={isRegister ? '/giris' : '/kayit'}
                state={location.state}
                className="font-semibold text-brand-600 hover:text-brand-800"
              >
                {isRegister ? 'Giriş yapın' : 'Kayıt olun'}
              </Link>
            </p>
            {isRegister && (
              <p className="text-center text-xs text-slate-500">
                Kayıt olunca hangi bilgilerin saklandığını{' '}
                <Link
                  to="/gizlilik"
                  className="font-medium underline underline-offset-2 hover:text-slate-700"
                >
                  gizlilik sayfasında
                </Link>{' '}
                okuyabilirsin.
              </p>
            )}
          </form>

          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3 text-xs font-semibold tracking-wide text-slate-400 uppercase">
              <span className="h-px flex-1 bg-slate-200" />
              ya da
              <span className="h-px flex-1 bg-slate-200" />
            </div>
            <DemoButton />
          </div>
        </div>
      </main>
    </div>
  );
}

function Feature({ icon }: { icon: string }) {
  return (
    <span
      className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15"
      aria-hidden
    >
      {icon}
    </span>
  );
}
