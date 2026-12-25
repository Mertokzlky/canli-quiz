import type { Award, AwardType, LeaderboardEntry } from '@canli-quiz/shared';

/** Ekranda adı gösterilecek en fazla kazanan; gerisi "+3 kişi" olarak yazılır. */
const MAX_SHOWN_WINNERS = 3;
/** Tek soruluk oyunda "seri" ya da "hiç yanlış yapmadı" demek anlamsız olurdu. */
const MIN_STREAK = 2;
const MIN_PERFECT_QUESTIONS = 2;

/** Bir oyuncunun ödül hesabı için oyun boyunca tutulan değerleri. */
export interface AwardStats {
  fastestCorrectMs: number | null;
  bestStreak: number;
  correctCount: number;
}

export interface AwardResult {
  awards: Award[];
  byPlayer: Map<string, Pick<Award, 'type' | 'value'>[]>;
}

/** Oyun sonu ödülleri. `ranking` sıralı olduğu için kazananlar da sıralamadaki yerine göre dizilir. */
export function computeAwards(
  ranking: LeaderboardEntry[],
  statsOf: (playerId: string) => AwardStats,
  questionCount: number,
): AwardResult {
  const result: AwardResult = { awards: [], byPlayer: new Map() };

  const give = (type: AwardType, value: number, isWinner: (s: AwardStats) => boolean) => {
    const winners = ranking.filter((e) => isWinner(statsOf(e.playerId)));
    if (winners.length === 0) return;
    result.awards.push({
      type,
      value,
      winnerCount: winners.length,
      winners: winners.slice(0, MAX_SHOWN_WINNERS).map((e) => ({
        playerId: e.playerId,
        nickname: e.nickname,
        avatar: e.avatar,
        isBot: e.isBot,
      })),
    });
    for (const { playerId } of winners) {
      result.byPlayer.set(playerId, [...(result.byPlayer.get(playerId) ?? []), { type, value }]);
    }
  };

  let fastest = Infinity;
  let bestStreak = 0;
  for (const e of ranking) {
    const s = statsOf(e.playerId);
    fastest = Math.min(fastest, s.fastestCorrectMs ?? Infinity);
    bestStreak = Math.max(bestStreak, s.bestStreak);
  }

  if (fastest !== Infinity) give('fastest', fastest, (s) => s.fastestCorrectMs === fastest);
  if (bestStreak >= MIN_STREAK) give('streak', bestStreak, (s) => s.bestStreak === bestStreak);
  if (questionCount >= MIN_PERFECT_QUESTIONS) {
    give('perfect', questionCount, (s) => s.correctCount === questionCount);
  }
  return result;
}
