import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  containsProfanity,
  MAX_BOTS_PER_GAME,
  NICKNAME_MAX_LENGTH,
  NICKNAME_MIN_LENGTH,
} from '@canli-quiz/shared';
import { BOT_NAMES, botChoice } from './bots';
import { Game, type GameQuiz } from './game';

const question = (n: number): GameQuiz['questions'][number] => ({
  id: `q${n}`,
  text: `Soru ${n}`,
  imageUrl: null,
  timeLimitSec: 20,
  doublePoints: false,
  explanation: null,
  choices: [
    { id: `q${n}-dogru`, text: 'Doğru', isCorrect: true },
    { id: `q${n}-yanlis`, text: 'Yanlış', isCorrect: false },
  ],
});
const quiz: GameQuiz = {
  id: 'quiz-1',
  title: 'Deneme',
  questions: [question(1), question(2), question(3)],
};

let game: Game;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
  game = new Game('123456', quiz, 'host-1', () => {});
});

afterEach(() => {
  game.dispose();
  vi.useRealTimers();
});

const join = (name: string) => game.addPlayer(name).playerId;
const bots = () => game.hostView().players.filter((p) => p.isBot);

describe('botlar', () => {
  it('bot adları takma ad kurallarına uyar ve benzersizdir', () => {
    for (const name of BOT_NAMES) {
      expect(containsProfanity(name), name).toBe(false);
      expect(name.length).toBeGreaterThanOrEqual(NICKNAME_MIN_LENGTH);
      expect(name.length).toBeLessThanOrEqual(NICKNAME_MAX_LENGTH);
    }
    expect(new Set(BOT_NAMES).size).toBe(BOT_NAMES.length);
    expect(BOT_NAMES.length).toBeGreaterThanOrEqual(MAX_BOTS_PER_GAME);
  });

  it('lobide eklenip çıkarılır; gerçek oyuncular kalır', () => {
    join('Ayşe');
    game.setBotCount(5);
    expect(bots()).toHaveLength(5);
    game.setBotCount(MAX_BOTS_PER_GAME);
    expect(new Set(bots().map((b) => b.nickname)).size).toBe(MAX_BOTS_PER_GAME);
    expect(() => game.setBotCount(MAX_BOTS_PER_GAME + 1)).toThrow('En fazla');
    game.setBotCount(0);
    expect(game.hostView().players.map((p) => p.nickname)).toEqual(['Ayşe']);
  });

  it('bütün bot adları oyuncularca alınmışsa yine de bot eklenir', () => {
    BOT_NAMES.forEach((name) => join(name));
    game.setBotCount(2);
    expect(bots().map((b) => b.nickname)).toEqual(['Bot 1', 'Bot 2']);
  });

  it('oyun başladıktan sonra bot eklenemez', () => {
    join('Ayşe');
    game.start();
    expect(() => game.setBotCount(1)).toThrow('sadece lobide');
  });

  it('sadece botlarla da oyun başlar ve süre dolmadan cevaplar açıklanır', () => {
    game.setBotCount(5);
    game.start();
    vi.advanceTimersByTime(20_000 * 0.72 + 1);
    expect(game.phase).toBe('REVEAL');
    expect(game.hostView().answeredCount).toBe(5);
  });

  it('gerçek oyuncular cevaplayınca kalan botlar bekletmez', () => {
    const ayse = join('Ayşe');
    const mehmet = join('Mehmet');
    game.setBotCount(5);
    game.start();
    game.answer(ayse, 'q1-dogru');
    vi.advanceTimersByTime(1_300);
    // Mehmet daha cevaplamadı; botlar tek başına soruyu bitiremez.
    expect(game.phase).toBe('QUESTION');
    game.answer(mehmet, 'q1-dogru');
    vi.advanceTimersByTime(1_201);
    expect(game.phase).toBe('REVEAL');
  });

  it('gerçek oyuncu cevaplamadıkça botların hepsi cevaplasa da süre beklenir', () => {
    join('Ayşe');
    game.setBotCount(3);
    game.start();
    vi.advanceTimersByTime(19_000);
    expect(game.hostView().answeredCount).toBe(3);
    expect(game.phase).toBe('QUESTION');
    vi.advanceTimersByTime(1_000);
    expect(game.phase).toBe('REVEAL');
  });

  it('cevap erken gösterilirse eski botlar sonraki soruya karışmaz', () => {
    join('Ayşe');
    game.setBotCount(5);
    game.start();
    game.next(); // cevabı göster
    game.next(); // sıralama
    vi.advanceTimersByTime(30_000);
    expect(game.phase).toBe('LEADERBOARD');
    game.next();
    expect(game.hostView().answeredCount).toBe(0);
  });

  it('sonuçlara ve soru istatistiklerine yazılmaz; sıra gerçek oyuncular arasında hesaplanır', () => {
    const ayse = join('Ayşe');
    join('Mehmet');
    game.setBotCount(10);
    game.start();
    vi.advanceTimersByTime(18_000); // botların hepsi cevapladı
    game.answer(ayse, 'q1-dogru');
    game.next();
    game.end();
    expect(game.leaderboard()).toHaveLength(12);
    expect(game.finalResults().map((r) => [r.nickname, r.rank])).toEqual([
      ['Ayşe', 1],
      ['Mehmet', 2],
    ]);
    expect(game.questionStats()[0]).toMatchObject({ playerCount: 2, answered: 1, correct: 1 });
  });

  it('yeteneğine göre doğru ya da yanlış bir şık seçer', () => {
    const choices = [
      { id: 'a', isCorrect: false },
      { id: 'b', isCorrect: true },
      { id: 'c', isCorrect: false },
    ];
    expect(botChoice(choices, 0.6, () => 0.5)).toBe('b');
    expect(botChoice(choices, 0.6, () => 0.7)).toBe('c');
  });
});

describe('günün enleri', () => {
  /** Verilen cevaplarla (oyuncu → [ms, doğru mu]) bir soruyu oynatır. */
  function play(n: number, answers: [string, number, boolean][]) {
    let elapsed = 0;
    for (const [id, ms, correct] of [...answers].sort((a, b) => a[1] - b[1])) {
      vi.advanceTimersByTime(ms - elapsed);
      elapsed = ms;
      game.answer(id, `q${n}-${correct ? 'dogru' : 'yanlis'}`);
    }
    if (game.phase === 'QUESTION') game.next();
  }

  it('en hızlı doğru cevabı, en uzun seriyi ve hiç yanlış yapmayanı bulur', () => {
    const ayse = join('Ayşe');
    const mehmet = join('Mehmet');
    game.start();
    // Mehmet'in 500 ms'lik cevabı yanlış olduğu için en hızlı sayılmaz.
    play(1, [
      [ayse, 3_000, true],
      [mehmet, 500, false],
    ]);
    game.next();
    game.next();
    play(2, [
      [ayse, 4_000, true],
      [mehmet, 1_400, true],
    ]);
    game.next();
    game.next();
    expect(game.hostView().awards).toEqual([]);
    play(3, [
      [ayse, 5_000, true],
      [mehmet, 6_000, true],
    ]);
    game.next();

    const awards = game.hostView().awards;
    expect(awards.map((a) => [a.type, a.value, a.winners.map((w) => w.nickname)])).toEqual([
      ['fastest', 1_400, ['Mehmet']],
      ['streak', 3, ['Ayşe']],
      ['perfect', 3, ['Ayşe']],
    ]);
    expect(game.playerView(ayse)!.myAwards).toEqual([
      { type: 'streak', value: 3 },
      { type: 'perfect', value: 3 },
    ]);
    expect(game.playerView(mehmet)!.myAwards).toEqual([{ type: 'fastest', value: 1_400 }]);
  });

  it('ödülü paylaşanlardan ilk üçü gösterir, hepsini sayar ve hepsine bildirir', () => {
    const ids = ['Ayşe', 'Burak', 'Cem', 'Deniz', 'Elif'].map(join);
    game.start();
    play(
      1,
      ids.map((id) => [id, 1_000, true]),
    );
    game.next();
    game.next();
    play(
      2,
      ids.map((id) => [id, 1_000, true]),
    );
    game.end();
    const perfect = game.hostView().awards.find((a) => a.type === 'perfect')!;
    expect(perfect.winners).toHaveLength(3);
    expect(perfect.winnerCount).toBe(5);
    for (const id of ids) expect(game.playerView(id)!.myAwards).toHaveLength(3);
  });

  it('kimse doğru bilmediyse ya da tek soru oynandıysa anlamsız ödül vermez', () => {
    const ayse = join('Ayşe');
    game.start();
    play(1, [[ayse, 1_000, false]]);
    game.end();
    expect(game.hostView().awards).toEqual([]);

    const single = new Game('654321', quiz, 'host-1', () => {});
    const id = single.addPlayer('Ayşe').playerId;
    single.start();
    vi.advanceTimersByTime(1_000);
    single.answer(id, 'q1-dogru');
    single.end();
    expect(single.hostView().awards.map((a) => a.type)).toEqual(['fastest']);
  });
});
