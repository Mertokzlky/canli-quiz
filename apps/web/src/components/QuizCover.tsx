import { useState } from 'react';
import {
  QUIZ_COLORS,
  QUIZ_EMOJIS,
  type QuizColor,
  type QuizCover as QuizCoverData,
} from '@canli-quiz/shared';
import { AVATAR_COLOR_NAMES, AVATAR_GRADIENTS } from './Avatar';
import { Button } from './ui';

/** Rengi seçilmemiş (eski) quizler için başlıktan türetilen sabit renk. */
export function coverColor(color: QuizColor | null | undefined, title: string): QuizColor {
  if (color) return color;
  let hash = 0;
  for (const ch of title) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return QUIZ_COLORS[hash % QUIZ_COLORS.length]!;
}

/** Quizin seçilen renkli zeminde emojisi; emoji yoksa başlığın ilk harfi. Süs amaçlıdır. */
export function QuizCover({
  cover,
  title,
  className = 'h-11 w-11 rounded-xl text-2xl',
}: {
  cover: Partial<QuizCoverData>;
  title: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center bg-gradient-to-br leading-none font-extrabold text-white shadow-sm select-none ${AVATAR_GRADIENTS[coverColor(cover.color, title)]} ${className}`}
    >
      {cover.emoji ?? (title.trim().charAt(0).toLocaleUpperCase('tr-TR') || '?')}
    </span>
  );
}

const optionFocus =
  'cursor-pointer transition has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-500';

/** Editördeki kapak seçimi: önizleme her zaman görünür, seçenekler istenince açılır. */
export function QuizCoverPicker({
  value,
  title,
  onChange,
}: {
  value: QuizCoverData;
  title: string;
  onChange: (cover: QuizCoverData) => void;
}) {
  const [open, setOpen] = useState(false);
  const color = coverColor(value.color, title);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <QuizCover cover={value} title={title} className="h-14 w-14 rounded-2xl text-3xl" />
        <div className="flex flex-col items-start gap-1">
          <span className="text-sm font-semibold text-slate-700">Quizin kapağı</span>
          <Button
            variant="secondary"
            size="sm"
            aria-expanded={open}
            aria-controls="kapak-secimi"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? 'Kapat' : 'Emoji ve renk seç'}
          </Button>
        </div>
      </div>

      {open && (
        <div
          id="kapak-secimi"
          className="flex flex-col gap-4 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200/70"
        >
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-slate-700">Emoji</legend>
            <div className="flex flex-wrap gap-1.5">
              {QUIZ_EMOJIS.map((emoji) => {
                const selected = emoji === value.emoji;
                return (
                  <label
                    key={emoji}
                    className={`grid h-11 w-11 place-items-center rounded-xl text-2xl ${optionFocus} ${selected ? 'bg-brand-100 ring-2 ring-brand-500' : 'hover:bg-slate-200'}`}
                  >
                    <input
                      type="radio"
                      name="quiz-emoji"
                      className="sr-only"
                      checked={selected}
                      onChange={() => onChange({ emoji, color })}
                      aria-label={emoji}
                    />
                    <span aria-hidden>{emoji}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-slate-700">Renk</legend>
            <div className="flex flex-wrap gap-2.5">
              {QUIZ_COLORS.map((option) => (
                <label
                  key={option}
                  title={AVATAR_COLOR_NAMES[option]}
                  className={`h-9 w-9 rounded-full bg-gradient-to-br ${optionFocus} ${AVATAR_GRADIENTS[option]} ${option === color ? 'ring-[3px] ring-slate-900 ring-offset-2 ring-offset-slate-50' : 'hover:scale-105'}`}
                >
                  <input
                    type="radio"
                    name="quiz-renk"
                    className="sr-only"
                    checked={option === color}
                    onChange={() => onChange({ ...value, color: option })}
                    aria-label={AVATAR_COLOR_NAMES[option]}
                  />
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      )}
    </div>
  );
}
