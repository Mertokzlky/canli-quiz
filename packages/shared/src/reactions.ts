/**
 * Oyuncuların telefondan gönderebileceği tepkiler. Sunucu sadece bu listedekileri kabul eder;
 * böylece projeksiyondaki ekrana keyfi içerik gönderilemez.
 */
export const REACTION_EMOJIS = ['👏', '😂', '😱', '🔥', '😭', '❤️'] as const;

export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

/** Kısa bir sürede gelen tepkilerin emoji başına sayısı. */
export type ReactionCounts = Partial<Record<ReactionEmoji, number>>;

/** Oyuncunun iki tepki arasında beklediği süre (ms). Arayüz butonları bu süre boyunca kapatır. */
export const REACTION_COOLDOWN_MS = 700;
