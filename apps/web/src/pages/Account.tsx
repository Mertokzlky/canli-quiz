import { useState, type FormEvent, type ReactNode } from 'react';
import {
  changePasswordSchema,
  DEMO_ACCOUNT_TTL_HOURS,
  updateProfileSchema,
  type PublicUser,
} from '@canli-quiz/shared';
import { ThemeChooser } from '../components/ThemeToggle';
import { Alert, Button, Card, PageHeader, TextField } from '../components/ui';
import { api, ApiRequestError } from '../lib/api';
import { useAuth, useSignOut } from '../lib/auth';
import { zodFieldErrors } from '../lib/errors';

export function AccountPage() {
  const { user } = useAuth();
  // AppLayout giriş yapılmadan bu sayfayı göstermez.
  if (!user) return null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Hesabım"
        description={
          user.isDemo
            ? `Demo hesabındasın. Bu hesap ve içindekiler ${DEMO_ACCOUNT_TTL_HOURS} saat sonra kendiliğinden silinir.`
            : 'Adını ve şifreni değiştirebilir ya da hesabını silebilirsin.'
        }
      />
      <ProfileSection user={user} />
      <Section
        title="Görünüm"
        description="Panel, editör ve hesap sayfalarının teması. Seçimin bu tarayıcıda hatırlanır."
      >
        <ThemeChooser />
      </Section>
      <PasswordSection user={user} />
      <DeleteSection user={user} />
    </div>
  );
}

function Section({
  title,
  description,
  tone = 'default',
  children,
}: {
  title: string;
  description?: ReactNode;
  tone?: 'default' | 'danger';
  children?: ReactNode;
}) {
  return (
    <Card
      as="section"
      className={`flex flex-col gap-5 p-5 sm:p-6 ${tone === 'danger' ? 'ring-red-200' : ''}`}
    >
      <div className="flex flex-col gap-1">
        <h2
          className={`text-lg font-bold ${tone === 'danger' ? 'text-red-700' : 'text-slate-900'}`}
        >
          {title}
        </h2>
        {description && <p className="text-sm text-slate-600">{description}</p>}
      </div>
      {children}
    </Card>
  );
}

function Success({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="text-sm font-semibold text-emerald-700">
      {children}
    </p>
  );
}

/**
 * API hatasını formun genel hatası ve alan hataları olarak ayırır. Hata bir alana aitse sadece o
 * alanın altında gösterilir; aynı mesaj formun üstünde ikinci kez çıkmaz.
 */
function readError(err: unknown): { message: string | null; fields: Record<string, string> } {
  if (!(err instanceof ApiRequestError)) {
    return { message: 'Beklenmeyen bir hata oluştu', fields: {} };
  }
  const hasFields = Object.keys(err.fields).length > 0;
  return { message: hasFields ? null : err.message, fields: err.fields };
}

function ProfileSection({ user }: { user: PublicUser }) {
  const { setCurrentUser } = useAuth();
  const [displayName, setDisplayName] = useState(user.displayName);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    const parsed = updateProfileSchema.safeParse({ displayName });
    if (!parsed.success) {
      setFields(zodFieldErrors(parsed.error));
      return;
    }
    setFields({});
    setBusy(true);
    try {
      const updated = await api.updateProfile(parsed.data);
      setCurrentUser(updated);
      setDisplayName(updated.displayName);
      setSaved(true);
    } catch (err) {
      const { message, fields } = readError(err);
      setError(message);
      setFields(fields);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Profil">
      <form onSubmit={onSubmit} noValidate className="flex max-w-md flex-col gap-4">
        {error && <Alert>{error}</Alert>}
        {!user.isDemo && (
          <TextField id="email" label="E-posta" value={user.email} readOnly disabled />
        )}
        <TextField
          id="displayName"
          label="Adın"
          value={displayName}
          maxLength={40}
          autoComplete="name"
          onChange={(e) => {
            setDisplayName(e.target.value);
            setSaved(false);
          }}
          error={fields.displayName}
        />
        <div className="flex items-center gap-4">
          <Button type="submit" disabled={busy || displayName.trim() === user.displayName}>
            {busy ? 'Kaydediliyor...' : 'Adı kaydet'}
          </Button>
          {saved && <Success>Kaydedildi ✓</Success>}
        </div>
      </form>
    </Section>
  );
}

const emptyPasswords = { currentPassword: '', newPassword: '', newPasswordAgain: '' };

function PasswordSection({ user }: { user: PublicUser }) {
  const { replaceSession } = useAuth();
  const [form, setForm] = useState(emptyPasswords);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  if (user.isDemo) {
    return (
      <Section
        title="Şifre"
        description="Demo hesabının şifresi yoktur. Kalıcı bir hesap istersen çıkış yapıp ücretsiz kayıt olabilirsin."
      />
    );
  }

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setSaved(false);
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    const parsed = changePasswordSchema.safeParse(form);
    const errors = parsed.success ? {} : zodFieldErrors(parsed.error);
    if (form.newPasswordAgain !== form.newPassword) {
      errors.newPasswordAgain ??= 'Yeni şifreler birbiriyle aynı değil';
    }
    if (!parsed.success || Object.keys(errors).length > 0) {
      setFields(errors);
      return;
    }
    setFields({});
    setBusy(true);
    try {
      replaceSession(await api.changePassword(parsed.data));
      setForm(emptyPasswords);
      setSaved(true);
    } catch (err) {
      const { message, fields } = readError(err);
      setError(message);
      setFields(fields);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      title="Şifre"
      description="Şifreni değiştirince diğer cihazlardaki oturumların kapanır; bu cihazda devam edersin."
    >
      <form onSubmit={onSubmit} noValidate className="flex max-w-md flex-col gap-4">
        {error && <Alert>{error}</Alert>}
        <TextField
          id="currentPassword"
          label="Mevcut şifre"
          type="password"
          autoComplete="current-password"
          value={form.currentPassword}
          onChange={set('currentPassword')}
          error={fields.currentPassword}
        />
        <TextField
          id="newPassword"
          label="Yeni şifre"
          type="password"
          autoComplete="new-password"
          value={form.newPassword}
          onChange={set('newPassword')}
          error={fields.newPassword}
        />
        <TextField
          id="newPasswordAgain"
          label="Yeni şifre (tekrar)"
          type="password"
          autoComplete="new-password"
          value={form.newPasswordAgain}
          onChange={set('newPasswordAgain')}
          error={fields.newPasswordAgain}
        />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={busy}>
            {busy ? 'Değiştiriliyor...' : 'Şifreyi değiştir'}
          </Button>
          {saved && <Success>Şifren değişti ✓ Diğer cihazlardaki oturumların kapatıldı.</Success>}
        </div>
      </form>
    </Section>
  );
}

function DeleteSection({ user }: { user: PublicUser }) {
  const signOut = useSignOut();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!user.isDemo && !password) {
      setFields({ password: 'Hesabını silmek için şifreni gir' });
      return;
    }
    setFields({});
    setBusy(true);
    try {
      await api.deleteAccount(user.isDemo ? {} : { password });
      signOut('/');
    } catch (err) {
      const { message, fields } = readError(err);
      setError(message);
      setFields(fields);
      setBusy(false);
    }
  }

  return (
    <Section
      title="Hesabı sil"
      tone="danger"
      description="Hesabın, quizlerin ve oyun geçmişin kalıcı olarak silinir. Bu işlem geri alınamaz."
    >
      {!open ? (
        <Button variant="danger" className="self-start" onClick={() => setOpen(true)}>
          Hesabımı sil
        </Button>
      ) : (
        <form
          onSubmit={onSubmit}
          noValidate
          className="flex max-w-md flex-col gap-4 rounded-2xl bg-red-50 p-4 ring-1 ring-red-200"
        >
          <p className="text-sm font-medium text-red-800">
            Emin misin? Silinen hesap ve quizler geri getirilemez.
          </p>
          {error && <Alert>{error}</Alert>}
          {!user.isDemo && (
            <TextField
              id="deletePassword"
              label="Onaylamak için şifren"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={fields.password}
            />
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy} variant="danger-solid">
              {busy ? 'Siliniyor...' : 'Hesabımı kalıcı olarak sil'}
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                setPassword('');
                setFields({});
                setError(null);
              }}
            >
              Vazgeç
            </Button>
          </div>
        </form>
      )}
    </Section>
  );
}
