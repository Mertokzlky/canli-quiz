import type { Avatar as AvatarData, AvatarColor } from '@canli-quiz/shared';

/** Her avatar rengi için gradyan. Tailwind sınıfları derlemede bulunabilsin diye tam yazılır. */
export const AVATAR_GRADIENTS: Record<AvatarColor, string> = {
  rose: 'from-rose-400 to-rose-600',
  orange: 'from-orange-400 to-orange-600',
  amber: 'from-amber-300 to-amber-500',
  lime: 'from-lime-400 to-lime-600',
  emerald: 'from-emerald-400 to-emerald-600',
  cyan: 'from-cyan-400 to-cyan-600',
  sky: 'from-sky-400 to-sky-600',
  indigo: 'from-indigo-400 to-indigo-600',
  violet: 'from-violet-400 to-violet-600',
  fuchsia: 'from-fuchsia-400 to-fuchsia-600',
};

/** Ekran okuyucular için renk adları. */
export const AVATAR_COLOR_NAMES: Record<AvatarColor, string> = {
  rose: 'Pembe',
  orange: 'Turuncu',
  amber: 'Sarı',
  lime: 'Açık yeşil',
  emerald: 'Yeşil',
  cyan: 'Turkuaz',
  sky: 'Mavi',
  indigo: 'Lacivert',
  violet: 'Mor',
  fuchsia: 'Fuşya',
};

const SIZES = {
  xs: 'h-7 w-7 rounded-lg text-base',
  sm: 'h-9 w-9 rounded-xl text-xl',
  md: 'h-12 w-12 rounded-2xl text-2xl',
  lg: 'h-16 w-16 rounded-2xl text-4xl',
  xl: 'h-24 w-24 rounded-3xl text-6xl',
} as const;

/** Oyuncunun seçtiği renkli zeminde emoji. Süs amaçlıdır; adı her zaman yanında yazılır. */
export function Avatar({
  avatar,
  size = 'md',
  className = '',
}: {
  avatar: AvatarData;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center bg-gradient-to-br leading-none shadow-sm ring-2 ring-white/40 select-none ${AVATAR_GRADIENTS[avatar.color]} ${SIZES[size]} ${className}`}
    >
      {avatar.emoji}
    </span>
  );
}
