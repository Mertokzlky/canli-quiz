/** Oyun PIN'inin hane sayısı. */
export const PIN_LENGTH = 6;

/** Bir sorunun alabileceği süreler (saniye). */
export const QUESTION_TIME_LIMITS = [10, 20, 30] as const;

export const MIN_CHOICES = 2;
export const MAX_CHOICES = 4;

export const NICKNAME_MIN_LENGTH = 2;
export const NICKNAME_MAX_LENGTH = 16;

/** Hızlı quizler geçicidir: kullanıcı başına en son bu kadarı saklanır. */
export const QUICK_QUIZ_KEEP = 10;

/** Bir oyuna katılabilecek en fazla oyuncu sayısı. */
export const MAX_PLAYERS_PER_GAME = 500;

/** Lobiye eklenebilecek en fazla bot sayısı ve "bot ekle" butonunun bir seferde eklediği sayı. */
export const MAX_BOTS_PER_GAME = 10;
export const BOTS_PER_CLICK = 5;

/**
 * Otomatik geçişte ekranların ne kadar kaldığı (ms). Cevap açıklaması varsa okunabilsin diye daha
 * uzun beklenir.
 */
export const AUTO_ADVANCE_MS = {
  reveal: 6_000,
  revealWithExplanation: 10_000,
  leaderboard: 5_000,
} as const;

/** Doğru cevabın alabileceği en yüksek taban puan. */
export const MAX_BASE_POINTS = 1000;

/** Üst üste her doğru cevap için eklenen bonus ve bonusun üst sınırı. */
export const STREAK_BONUS_STEP = 100;
export const STREAK_BONUS_MAX = 500;

/** "Demo olarak dene" ile açılan geçici hesaplar bu kadar saat sonra silinir. */
export const DEMO_ACCOUNT_TTL_HOURS = 24;

/**
 * Bir hesabın en fazla kaç kalıcı quizi olabilir. Hızlı quizler buna dahil değildir; onlar zaten
 * en son QUICK_QUIZ_KEEP tanesiyle sınırlıdır.
 */
export const MAX_QUIZZES_PER_USER = 100;

/** Demo hesaplarında kalıcı quiz sınırı (hesapla birlikte gelen hazır kopyalar dahil). */
export const MAX_QUIZZES_PER_DEMO_USER = 10;

/** Bir hesabın bir saatte oluşturabileceği quiz sayısı: yeni, kopya ve hızlı quiz toplamı. */
export const QUIZ_CREATIONS_PER_HOUR = 30;

/** "Şifremi unuttum" bağlantısının geçerlilik süresi (dakika). */
export const PASSWORD_RESET_TTL_MINUTES = 30;
