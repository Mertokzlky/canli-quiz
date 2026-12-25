import { motion } from 'motion/react';
import type { Award, AwardType } from '@canli-quiz/shared';
import { Avatar } from './Avatar';
import { BotTag } from './game';

const AWARDS: Record<
  AwardType,
  { icon: string; title: string; detail: (value: number) => string }
> = {
  fastest: {
    icon: '⚡',
    title: 'En hızlı cevap',
    detail: (ms) => `${formatSeconds(ms)} saniyede doğru cevap`,
  },
  streak: {
    icon: '🔥',
    title: 'En uzun seri',
    detail: (count) => `${count} soru üst üste doğru`,
  },
  perfect: {
    icon: '🎯',
    title: 'Hiç yanlış yapmadı',
    detail: (count) => `${count} sorunun hepsi doğru`,
  },
};

function formatSeconds(ms: number): string {
  return (ms / 1000).toLocaleString('tr-TR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

/** Sunucu ekranında podyumdan sonra beliren ödül kartları. */
export function AwardCards({ awards }: { awards: Award[] }) {
  if (awards.length === 0) return null;
  return (
    <section aria-label="Günün enleri" className="w-full max-w-4xl">
      <h2 className="mb-3 text-center text-2xl font-extrabold tracking-tight">Günün enleri</h2>
      <ul className="flex flex-wrap justify-center gap-3">
        {awards.map((award, i) => {
          const { icon, title, detail } = AWARDS[award.type];
          const hidden = award.winnerCount - award.winners.length;
          return (
            <motion.li
              key={award.type}
              initial={{ opacity: 0, y: 24, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              // Podyum yükseldikten sonra sırayla gelirler.
              transition={{ delay: 1.8 + i * 0.35, type: 'spring', stiffness: 260, damping: 18 }}
              className="flex min-w-60 flex-1 flex-col items-center gap-2 rounded-3xl bg-white/10 px-5 py-4 text-center ring-1 ring-white/15 sm:max-w-xs"
            >
              <p className="text-lg font-extrabold text-amber-300">
                <span aria-hidden>{icon}</span> {title}
              </p>
              <ul className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
                {award.winners.map((w) => (
                  <li key={w.playerId} className="flex min-w-0 items-center gap-1.5 font-bold">
                    <Avatar avatar={w.avatar} size="xs" />
                    <span className="max-w-36 truncate">{w.nickname}</span>
                    {w.isBot && <BotTag />}
                  </li>
                ))}
                {hidden > 0 && <li className="text-sm text-brand-100">+{hidden} kişi</li>}
              </ul>
              <p className="text-sm text-brand-100">{detail(award.value)}</p>
            </motion.li>
          );
        })}
      </ul>
    </section>
  );
}

/** Oyuncunun telefonunda kendi kazandığı ödüller. */
export function MyAwards({ awards }: { awards: Pick<Award, 'type' | 'value'>[] }) {
  if (awards.length === 0) return null;
  return (
    <ul aria-label="Kazandığın ödüller" className="flex flex-wrap justify-center gap-2">
      {awards.map(({ type, value }) => (
        <li
          key={type}
          className="rounded-2xl bg-amber-300 px-4 py-2 text-center text-amber-950 shadow-lg"
        >
          <p className="font-extrabold">
            <span aria-hidden>{AWARDS[type].icon}</span> {AWARDS[type].title}
          </p>
          <p className="text-sm font-medium">{AWARDS[type].detail(value)}</p>
        </li>
      ))}
    </ul>
  );
}
