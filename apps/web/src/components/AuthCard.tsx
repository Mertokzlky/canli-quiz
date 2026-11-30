import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Logo } from './Logo';

/** Şifremi unuttum / şifre sıfırlama gibi tek kartlık sayfaların çerçevesi. */
export function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="bg-app theme-scope flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="flex w-full max-w-sm flex-col gap-8">
        <Link to="/" aria-label="Ana sayfa" className="self-center rounded-lg">
          <Logo size={38} />
        </Link>
        <section className="shadow-card flex flex-col gap-5 rounded-3xl bg-white p-6 ring-1 ring-slate-200/70 sm:p-8">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{title}</h1>
            {description && <p className="text-sm text-slate-500">{description}</p>}
          </div>
          {children}
        </section>
      </div>
    </main>
  );
}
