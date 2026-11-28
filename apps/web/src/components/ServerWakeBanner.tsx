import { useSyncExternalStore } from 'react';
import { serverStatus } from '../lib/serverStatus';

/** Sunucu uykudan uyanırken ekranın üstünde görünen bilgi şeridi. */
export function ServerWakeBanner() {
  const waking = useSyncExternalStore(serverStatus.subscribe, serverStatus.isWaking);
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4"
    >
      {waking && (
        <p className="animate-rise flex max-w-md items-center gap-3 rounded-2xl bg-slate-900/90 px-4 py-3 text-sm text-white shadow-xl ring-1 ring-white/10 backdrop-blur">
          <span
            className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-white/25 border-t-amber-300"
            aria-hidden
          />
          <span>
            <strong className="font-semibold">Sunucu uyanıyor…</strong>{' '}
            <span className="text-slate-300">
              Bir süredir kullanılmadığı için ilk açılış bir dakikayı bulabilir. Sayfa kendiliğinden
              devam edecek.
            </span>
          </span>
        </p>
      )}
    </div>
  );
}
