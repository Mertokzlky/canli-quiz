import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { resetPasswordSchema } from '@canli-quiz/shared';
import { AuthCard } from '../components/AuthCard';
import { Alert, Button, TextField } from '../components/ui';
import { api, ApiRequestError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { zodFieldErrors } from '../lib/errors';

const linkClass = 'text-center text-sm font-semibold text-brand-600 hover:text-brand-800';

/**
 * E-postadaki bağlantının anahtarı adresin # kısmında gelir (sunucuya ve erişim kayıtlarına
 * gitmez). Okunduktan sonra adres çubuğundan silinir; geçmişte ya da ekran paylaşımında görünmesin.
 */
function takeTokenFromHash(): string {
  const token = window.location.hash.replace(/^#/, '');
  if (token) window.history.replaceState(null, '', window.location.pathname);
  return token;
}

export function ResetPasswordPage() {
  const [token] = useState(takeTokenFromHash);
  const { replaceSession } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ password: '', again: '' });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!token) {
    return (
      <AuthCard title="Bağlantı eksik">
        <p className="text-sm text-slate-600">
          Bu sayfa e-postadaki bağlantıyla açılmalı. Bağlantının tamamını kopyaladığından emin ol ya
          da yeni bir bağlantı iste.
        </p>
        <Link to="/sifremi-unuttum" className={linkClass}>
          Yeni bağlantı iste
        </Link>
      </AuthCard>
    );
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = resetPasswordSchema.safeParse({ token, password: form.password });
    const errors = parsed.success ? {} : zodFieldErrors(parsed.error);
    if (form.again !== form.password) errors.again ??= 'Şifreler birbiriyle aynı değil';
    if (!parsed.success || Object.keys(errors).length > 0) {
      setFields(errors);
      if (errors.token) setError(errors.token);
      return;
    }
    setFields({});
    setBusy(true);
    try {
      replaceSession(await api.resetPassword(parsed.data));
      navigate('/panel', { replace: true });
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Beklenmeyen bir hata oluştu');
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title="Yeni şifre belirle"
      description="Yeni şifreni kaydedince giriş yapmış olursun; diğer cihazlardaki oturumların kapanır."
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        {error && <Alert>{error}</Alert>}
        <TextField
          id="password"
          label="Yeni şifre"
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
          error={fields.password}
        />
        <TextField
          id="again"
          label="Yeni şifre (tekrar)"
          type="password"
          autoComplete="new-password"
          value={form.again}
          onChange={(e) => setForm((f) => ({ ...f, again: e.target.value }))}
          error={fields.again}
        />
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? 'Kaydediliyor...' : 'Şifreyi kaydet'}
        </Button>
        {error && (
          <Link to="/sifremi-unuttum" className={linkClass}>
            Yeni bağlantı iste
          </Link>
        )}
      </form>
    </AuthCard>
  );
}
