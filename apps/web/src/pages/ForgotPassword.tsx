import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { forgotPasswordSchema, PASSWORD_RESET_TTL_MINUTES } from '@canli-quiz/shared';
import { AuthCard } from '../components/AuthCard';
import { Alert, Button, TextField } from '../components/ui';
import { api, ApiRequestError } from '../lib/api';
import { zodFieldErrors } from '../lib/errors';

const backLink = 'text-center text-sm font-semibold text-brand-600 hover:text-brand-800';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setFields(zodFieldErrors(parsed.error));
      return;
    }
    setFields({});
    setBusy(true);
    try {
      await api.forgotPassword(parsed.data);
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Beklenmeyen bir hata oluştu');
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <AuthCard title="E-postanı kontrol et">
        <p className="text-sm text-slate-600" role="status">
          <strong className="text-slate-900">{email.trim().toLowerCase()}</strong> ile kayıtlı bir
          hesap varsa şifreni sıfırlaman için bir bağlantı gönderdik. Bağlantı{' '}
          {PASSWORD_RESET_TTL_MINUTES} dakika geçerli. Gelen kutunda göremezsen istenmeyen (spam)
          klasörüne de bak.
        </p>
        <Link to="/giris" className={backLink}>
          Giriş sayfasına dön
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Şifremi unuttum"
      description="Hesabının e-posta adresini yaz; şifreni sıfırlaman için bir bağlantı gönderelim."
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        {error && <Alert>{error}</Alert>}
        <TextField
          id="email"
          label="E-posta"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fields.email}
        />
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? 'Gönderiliyor...' : 'Sıfırlama bağlantısı gönder'}
        </Button>
        <Link to="/giris" className={backLink}>
          Giriş sayfasına dön
        </Link>
      </form>
    </AuthCard>
  );
}
