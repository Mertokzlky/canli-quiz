import type { Avatar } from './avatars';
import type { GameSettings } from './schemas';

/**
 * Oyun akışı bir durum makinesidir:
 * LOBBY → QUESTION → REVEAL → LEADERBOARD → QUESTION → ... → REVEAL (son soru) → ENDED
 */
export type GamePhase = 'LOBBY' | 'QUESTION' | 'REVEAL' | 'LEADERBOARD' | 'ENDED';

export interface PlayerSummary {
  id: string;
  nickname: string;
  avatar: Avatar;
  connected: boolean;
  isBot: boolean;
}

/** Oyunculara gönderilen soru. Doğru cevap bilgisi bilerek yoktur. */
export interface PublicQuestion {
  index: number;
  total: number;
  text: string;
  imageUrl: string | null;
  choices: { id: string; text: string }[];
  timeLimitSec: number;
  /** Bu soruda kazanılan puan iki katına çıkar. */
  doublePoints: boolean;
  /** Sorunun bittiği an, sunucu saatiyle (epoch ms). Zamanı sunucu belirler. */
  endsAt: number;
}

export interface RevealInfo {
  correctChoiceId: string;
  /** Her şıkkı kaç oyuncunun seçtiği. */
  distribution: Record<string, number>;
  /** Quizi hazırlayanın "neden doğru?" notu; yazılmadıysa null. */
  explanation: string | null;
}

export interface PlayerAnswerResult {
  answered: boolean;
  correct: boolean;
  pointsEarned: number;
  totalScore: number;
  streak: number;
}

export interface LeaderboardEntry {
  playerId: string;
  nickname: string;
  avatar: Avatar;
  isBot: boolean;
  score: number;
  /** Eşit puanlı oyuncular aynı sırayı paylaşır (1, 2, 2, 4). */
  rank: number;
}

/**
 * Oyun sonunda verilen ödüller ("Günün enleri"):
 * - `fastest`: en hızlı doğru cevap (`value`: ms)
 * - `streak`: en uzun doğru serisi (`value`: soru sayısı)
 * - `perfect`: açıklanan bütün soruları doğru bilenler (`value`: soru sayısı)
 */
export type AwardType = 'fastest' | 'streak' | 'perfect';

export interface Award {
  type: AwardType;
  value: number;
  /** Ödülü paylaşanlardan ekranda gösterilecek ilk birkaçı (sıralamadaki yerlerine göre). */
  winners: { playerId: string; nickname: string; avatar: Avatar; isBot: boolean }[];
  /** Ödülü paylaşan toplam oyuncu sayısı. */
  winnerCount: number;
}

/**
 * Sunucu ekranının gördüğü her şey. Her değişiklikte tamamı yeniden gönderilir;
 * böylece bağlantısı kopup dönen ekran tek mesajla kaldığı yere gelir.
 */
export interface HostView {
  pin: string;
  quizTitle: string;
  /** Quizdeki toplam soru sayısı (lobide gösterilir). */
  questionCount: number;
  settings: GameSettings;
  phase: GamePhase;
  /** Mesajın gönderildiği an, sunucu saatiyle. İstemci saat farkını bununla hesaplar. */
  serverNow: number;
  players: PlayerSummary[];
  question: PublicQuestion | null;
  answeredCount: number;
  reveal: RevealInfo | null;
  /** Otomatik geçiş açıksa bir sonraki ekrana geçilecek an (sunucu saatiyle), yoksa null. */
  autoAdvanceAt: number | null;
  /** LEADERBOARD ve ENDED aşamalarında ilk 10 oyuncu. */
  leaderboard: LeaderboardEntry[];
  /** ENDED aşamasında ödüller; kazananı olmayan ödül listede yer almaz. */
  awards: Award[];
}

/** Bir oyuncunun kendi ekranında gördüğü her şey. */
export interface PlayerView {
  pin: string;
  quizTitle: string;
  phase: GamePhase;
  serverNow: number;
  me: { id: string; nickname: string; avatar: Avatar; score: number; rank: number | null };
  playerCount: number;
  question: PublicQuestion | null;
  /** Bu soruda verdiği cevap (vermediyse null). */
  myChoiceId: string | null;
  /** REVEAL aşamasında bu sorunun sonucu. */
  result: PlayerAnswerResult | null;
  correctChoiceId: string | null;
  /** REVEAL aşamasında cevabın açıklaması. Doğru cevabı ele verebileceği için önce gönderilmez. */
  explanation: string | null;
  /** LEADERBOARD ve ENDED aşamalarında ilk 5 oyuncu. */
  leaderboard: LeaderboardEntry[];
  /** ENDED aşamasında bu oyuncunun kazandığı ödüller. */
  myAwards: Pick<Award, 'type' | 'value'>[];
}

export type GameClosedReason = 'host-left' | 'kicked';

/** Oyun geçmişinde saklanan, tek bir sorunun sonucu. */
export interface QuestionStat {
  text: string;
  correctChoice: string;
  /** Soru açıldığında oyundaki oyuncu sayısı. */
  playerCount: number;
  answered: number;
  correct: number;
  /** Doğru cevap verenlerin ortalama cevap süresi (ms). Doğru cevap yoksa null. */
  avgCorrectMs: number | null;
}

/** Socket.io acknowledgement callback'lerinin ortak cevap tipi. */
export type AckResponse<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
export type Ack<T = undefined> = (response: AckResponse<T>) => void;
