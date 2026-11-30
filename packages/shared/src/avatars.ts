import { z } from 'zod';

/**
 * Oyuncunun katılırken seçebileceği emojiler. Sunucu sadece bu listedekileri kabul eder; böylece
 * herkesin ekranında görünen avatar alanına keyfi metin yazılamaz.
 */
export const AVATAR_EMOJIS = [
  '🦊',
  '🐼',
  '🐯',
  '🦁',
  '🐸',
  '🐙',
  '🦄',
  '🐧',
  '🐨',
  '🐵',
  '🐢',
  '🦉',
  '🐬',
  '🦖',
  '🐝',
  '🦋',
  '🐱',
  '🐶',
  '🐰',
  '🐻',
  '🐳',
  '🦩',
  '🐲',
  '🦔',
  '🚀',
  '⚡',
  '🌟',
  '🔥',
  '🎸',
  '🎮',
  '⚽',
  '👾',
] as const;

/** Avatar arka plan renkleri (arayüzde her birinin karşılığı olan bir gradyan vardır). */
export const AVATAR_COLORS = [
  'rose',
  'orange',
  'amber',
  'lime',
  'emerald',
  'cyan',
  'sky',
  'indigo',
  'violet',
  'fuchsia',
] as const;

export type AvatarEmoji = (typeof AVATAR_EMOJIS)[number];
export type AvatarColor = (typeof AVATAR_COLORS)[number];

export interface Avatar {
  emoji: AvatarEmoji;
  color: AvatarColor;
}

export const avatarSchema = z.object({
  emoji: z.enum(AVATAR_EMOJIS),
  color: z.enum(AVATAR_COLORS),
});

/** Avatar göndermeyen (eski) istemciler için. */
export const DEFAULT_AVATAR: Avatar = { emoji: '🦊', color: 'violet' };

/** Katılma ekranında ilk kez gelen oyuncuya önerilen rastgele avatar. */
export function randomAvatar(random: () => number = Math.random): Avatar {
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  return { emoji: pick(AVATAR_EMOJIS), color: pick(AVATAR_COLORS) };
}
