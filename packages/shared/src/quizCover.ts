import { z } from 'zod';
import { AVATAR_COLORS, type AvatarColor } from './avatars';

/**
 * Quizin paneldeki kapağı için seçilebilen emojiler. Avatarlardaki gibi sunucu sadece bu
 * listedekileri kabul eder. Koyu zeminde kaybolan emojiler (🎮, 👥, 🐾, 🎓) bilerek yoktur.
 * Soru bankasındaki kategorilerin emojileri de bu listeden seçilir.
 */
export const QUIZ_EMOJIS = [
  '🧠',
  '📚',
  '✏️',
  '💡',
  '🔬',
  '🧮',
  '💻',
  '🧩',
  '🌍',
  '🗺️',
  '🏛️',
  '📜',
  '⚡',
  '🚀',
  '✈️',
  '🚗',
  '⚽',
  '🏀',
  '🏆',
  '👾',
  '🔫',
  '🗡️',
  '🎬',
  '📺',
  '🎤',
  '🎵',
  '🎨',
  '🍥',
  '🍽️',
  '🦁',
  '🌱',
  '🎉',
] as const;

export type QuizEmoji = (typeof QUIZ_EMOJIS)[number];
export type QuizColor = AvatarColor;
export const QUIZ_COLORS = AVATAR_COLORS;

/** Quizin kapağı. Seçilmemişse null: panel başlığın ilk harfini ve başlıktan türetilen rengi gösterir. */
export interface QuizCover {
  emoji: QuizEmoji | null;
  color: QuizColor | null;
}

export const quizEmojiSchema = z.enum(QUIZ_EMOJIS);
export const quizColorSchema = z.enum(QUIZ_COLORS);

/** Yeni quize önerilen rastgele kapak; sahibi editörde değiştirebilir. */
export function randomQuizCover(random: () => number = Math.random) {
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  return { emoji: pick(QUIZ_EMOJIS), color: pick(QUIZ_COLORS) };
}
