import { ChoiceShape } from './ChoiceShape';

/** Tam ekran sayfalarda şekiller kenarlarda durur. */
const STAGE = [
  'top-[12%] left-[6%]',
  'top-[60%] left-[3%]',
  'top-[8%] right-[8%]',
  'right-[4%] bottom-[10%]',
];

/**
 * Paneldeki karşılama kutusunda yazı ve sayılar kenarlara kadar uzanır. Şekiller bu yüzden geniş
 * ekranda ikisinin arasındaki boşlukta durur; dar ekranda sadece sağ üstteki daire kalır.
 */
const PANEL = [
  'top-[14%] left-[47%] hidden lg:block',
  'bottom-[12%] left-[44%] hidden lg:block',
  'top-6 right-6 lg:hidden',
  'hidden',
];

/** Arka plandaki dekoratif şekiller (şıklardaki şekillerle aynı aile). */
export function StageDecor({ variant = 'stage' }: { variant?: 'stage' | 'panel' }) {
  const at = variant === 'panel' ? PANEL : STAGE;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 select-none">
      <span className={`animate-float absolute rotate-12 text-rose-400/20 ${at[0]}`}>
        <ChoiceShape index={0} className="h-14 w-14" />
      </span>
      <span className={`animate-float absolute text-sky-300/15 [animation-delay:-3s] ${at[1]}`}>
        <ChoiceShape index={1} className="h-16 w-16" />
      </span>
      <span className={`animate-float absolute text-amber-300/20 [animation-delay:-5s] ${at[2]}`}>
        <ChoiceShape index={2} className="h-10 w-10" />
      </span>
      <span
        className={`animate-float absolute -rotate-12 text-emerald-300/15 [animation-delay:-7s] ${at[3]}`}
      >
        <ChoiceShape index={3} className="h-16 w-16" />
      </span>
    </div>
  );
}
