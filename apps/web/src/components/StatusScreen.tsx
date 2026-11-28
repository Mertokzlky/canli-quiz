import type { ReactNode } from 'react';
import { Logo } from './Logo';
import { StageDecor } from './StageDecor';

/** 404 ve hata gibi durum sayfalarının ortak çerçevesi (ana sayfayla aynı sahne zemini). */
export function StatusScreen({
  icon,
  code,
  title,
  children,
  actions,
}: {
  icon: string;
  code?: string;
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div className="bg-stage relative isolate flex min-h-dvh flex-col overflow-hidden text-white">
      <StageDecor />
      <header className="mx-auto w-full max-w-5xl px-4 py-5">
        {/* Hata sonrası uygulama durumu bozuk olabilir; tam sayfa yüklemesi en güvenlisi. */}
        <a href="/" aria-label="Canlı Quiz ana sayfası" className="inline-block rounded-lg">
          <Logo tone="light" size={34} />
        </a>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-5 px-4 pb-20 text-center">
        <span
          className="grid h-20 w-20 place-items-center rounded-3xl bg-white/10 text-4xl ring-1 ring-white/15"
          aria-hidden
        >
          {icon}
        </span>
        {code && (
          <p className="text-sm font-bold tracking-[0.3em] text-brand-200 uppercase">{code}</p>
        )}
        <h1 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">{title}</h1>
        <div className="text-base text-brand-100">{children}</div>
        <div className="mt-2 flex flex-wrap justify-center gap-3">{actions}</div>
      </main>
    </div>
  );
}

/** Koyu sahne zemininde birincil ve ikincil bağlantı/buton görünümleri. */
export const stageButton = {
  primary:
    'inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 font-bold text-brand-700 shadow-lg transition hover:bg-brand-50 active:scale-[0.97]',
  secondary:
    'inline-flex items-center justify-center gap-2 rounded-2xl bg-white/10 px-5 py-3 font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/20 active:scale-[0.97]',
};
