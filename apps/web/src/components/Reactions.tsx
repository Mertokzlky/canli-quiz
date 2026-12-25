import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  REACTION_COOLDOWN_MS,
  REACTION_EMOJIS,
  type ReactionCounts,
  type ReactionEmoji,
} from '@canli-quiz/shared';
import { request, socket } from '../lib/socket';
import { vibrate } from '../lib/sound';

/** Ekran okuyucular için tepki adları. */
const REACTION_NAMES: Record<ReactionEmoji, string> = {
  '👏': 'Alkış',
  '😂': 'Gülme',
  '😱': 'Şaşkınlık',
  '🔥': 'Ateş',
  '😭': 'Ağlama',
  '❤️': 'Kalp',
};

/** Oyuncunun telefonundaki tepki butonları. */
export function ReactionBar({ pin }: { pin: string }) {
  const [sent, setSent] = useState<ReactionEmoji | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function react(emoji: ReactionEmoji) {
    if (sent) return;
    vibrate(15);
    setSent(emoji);
    timer.current = setTimeout(() => setSent(null), REACTION_COOLDOWN_MS);
    // Tepki kaybolursa oyuncuyu bir hata mesajıyla meşgul etmeye değmez.
    void request('player:react', { pin, emoji });
  }

  return (
    <div
      role="group"
      aria-label="Tepki gönder"
      className="flex justify-center gap-1 rounded-2xl bg-black/20 p-1.5 ring-1 ring-white/15"
    >
      {REACTION_EMOJIS.map((emoji) => (
        <motion.button
          key={emoji}
          type="button"
          onClick={() => react(emoji)}
          // `disabled` yerine: bekleme sırasında klavye odağı kaybolmasın.
          aria-disabled={sent !== null}
          aria-label={`${REACTION_NAMES[emoji]} gönder`}
          whileTap={{ scale: 0.8 }}
          animate={{ scale: sent === emoji ? 1.25 : 1 }}
          className={`grid h-11 w-11 place-items-center rounded-xl text-2xl transition-opacity hover:bg-white/15 ${sent && sent !== emoji ? 'opacity-40' : ''}`}
        >
          {emoji}
        </motion.button>
      ))}
    </div>
  );
}

interface FloatingEmoji {
  id: number;
  emoji: string;
  /** Ekranın solundan yüzde. */
  left: number;
  drift: number;
  delay: number;
  duration: number;
}

/** Aynı anda ekranda en fazla bu kadar emoji uçar; 500 kişilik oyunda da ekran kasılmaz. */
const MAX_FLOATING = 60;
/** Tek bir toplu mesajda bir emojiden en fazla bu kadarı çizilir. */
const MAX_PER_BURST = 12;

/** Sunucu ekranında oyuncuların tepkileri aşağıdan yukarı uçar. */
export function ReactionOverlay() {
  const [items, setItems] = useState<FloatingEmoji[]>([]);
  const nextId = useRef(0);

  useEffect(() => {
    const onReactions = (counts: ReactionCounts) => {
      const added = Object.entries(counts).flatMap(([emoji, count]) =>
        Array.from({ length: Math.min(count, MAX_PER_BURST) }, () => ({
          id: nextId.current++,
          emoji,
          left: 4 + Math.random() * 88,
          drift: (Math.random() - 0.5) * 120,
          delay: Math.random() * 0.25,
          duration: 2.4 + Math.random() * 1.2,
        })),
      );
      setItems((current) => [...current, ...added].slice(-MAX_FLOATING));
    };
    socket.on('host:reactions', onReactions);
    return () => {
      socket.off('host:reactions', onReactions);
    };
  }, []);

  return (
    <div
      aria-hidden
      data-testid="tepkiler"
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
    >
      {items.map((item) => (
        <motion.span
          key={item.id}
          className="absolute bottom-0 text-5xl select-none"
          style={{ left: `${item.left}%` }}
          initial={{ y: 60, x: 0, opacity: 0, scale: 0.5 }}
          animate={{ y: '-75vh', x: item.drift, opacity: [0, 1, 1, 0], scale: 1.1 }}
          transition={{ duration: item.duration, delay: item.delay, ease: 'easeOut' }}
          onAnimationComplete={() => setItems((all) => all.filter((i) => i.id !== item.id))}
        >
          {item.emoji}
        </motion.span>
      ))}
    </div>
  );
}
