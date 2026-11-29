import { useState } from 'react';
import { useNavigate } from 'react-router';
import { DEMO_ACCOUNT_TTL_HOURS } from '@canli-quiz/shared';
import { ApiRequestError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { buttonClass } from './ui';

/**
 * Kayıt olmadan denemek için geçici demo hesabı açar ve panele götürür. `tone="stage"` ana
 * sayfanın koyu zemininde, `tone="light"` beyaz zeminde kullanılır.
 */
export function DemoButton({ tone = 'light' }: { tone?: 'light' | 'stage' }) {
  const { startDemo } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    setBusy(true);
    setError(null);
    try {
      await startDemo();
      navigate('/panel');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Demo hesabı açılamadı');
      setBusy(false);
    }
  }

  const stage = tone === 'stage';
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        className={
          stage
            ? 'inline-flex items-center justify-center gap-2 rounded-2xl bg-white/10 px-5 py-3 font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/20 active:scale-[0.98] disabled:opacity-60'
            : `${buttonClass('secondary', 'lg')} w-full`
        }
      >
        <span aria-hidden>🎮</span>
        {busy ? 'Demo hazırlanıyor...' : 'Kayıt olmadan dene'}
      </button>
      <p className={`text-xs ${stage ? 'text-brand-200' : 'text-slate-500'}`}>
        Hazır quizleri olan geçici bir hesap açılır; {DEMO_ACCOUNT_TTL_HOURS} saat sonra silinir.
      </p>
      {error && (
        <p
          role="alert"
          className={`text-sm font-medium ${stage ? 'text-rose-200' : 'text-red-600'}`}
        >
          {error}
        </p>
      )}
    </div>
  );
}
