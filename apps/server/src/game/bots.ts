import { randomAvatar, type Avatar } from '@canli-quiz/shared';

/** Bot adları gerçek oyuncu adlarıyla karışmasın diye uydurma seçildi. */
export const BOT_NAMES = [
  'Çipli',
  'Pikselcan',
  'Vidacık',
  'Megabayt',
  'Kablocan',
  'Turbo Tost',
  'Pilli Bebek',
  'Cıvata',
  'Devrecan',
  'Robotik',
  'Bitcan',
  'Lazer Limon',
] as const;

/** Botun kişiliği: soruları ne sıklıkla bildiği. */
export interface BotProfile {
  nickname: string;
  avatar: Avatar;
  skill: number;
}

const MIN_SKILL = 0.45;
const MAX_SKILL = 0.85;

/** Lobide kullanılmayan bir adla yeni bot üretir. */
export function createBot(
  isTaken: (nickname: string) => boolean,
  random: () => number,
): BotProfile {
  const free = BOT_NAMES.filter((name) => !isTaken(name));
  let nickname: string | undefined = free[Math.floor(random() * free.length)];
  // Oyuncular bütün bot adlarını almış olabilir.
  for (let i = 1; nickname === undefined; i++) {
    if (!isTaken(`Bot ${i}`)) nickname = `Bot ${i}`;
  }
  return {
    nickname,
    avatar: randomAvatar(random),
    skill: MIN_SKILL + random() * (MAX_SKILL - MIN_SKILL),
  };
}

/** Botun soruyu cevaplamadan önce "düşündüğü" süre: sürenin %12'si ile %72'si arası. */
export function botThinkMs(timeLimitMs: number, random: () => number): number {
  return Math.round(timeLimitMs * (0.12 + random() * 0.6));
}

/** Gerçek oyuncuların hepsi cevapladıktan sonra kalan botların cevap verdiği süre. */
export function botHurryMs(random: () => number): number {
  return Math.round(200 + random() * 1000);
}

/** Botun seçtiği şık: yeteneği kadar doğru, kalanında rastgele bir yanlış. */
export function botChoice(
  choices: { id: string; isCorrect: boolean }[],
  skill: number,
  random: () => number,
): string {
  const knows = random() < skill;
  const pool = choices.filter((c) => c.isCorrect === knows);
  const options = pool.length > 0 ? pool : choices;
  return options[Math.floor(random() * options.length)]!.id;
}
