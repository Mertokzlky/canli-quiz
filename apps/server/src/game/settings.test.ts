import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTO_ADVANCE_MS, DEFAULT_GAME_SETTINGS, type GameSettings } from '@canli-quiz/shared';
import { shuffle, shuffleChoices } from '../shuffle';
import { Game, type GameQuiz } from './game';

const question = (
  id: string,
  choices: string[],
  explanation: string | null = null,
): GameQuiz['questions'][number] => ({
  id,
  text: `Soru ${id}`,
  imageUrl: null,
  timeLimitSec: 20,
  doublePoints: false,
  explanation,
  choices: choices.map((text, i) => ({ id: `${id}-${i}`, text, isCorrect: i === 0 })),
});

const quiz: GameQuiz = {
  id: 'quiz-1',
  title: 'Deneme',
  questions: [
    question('a', ['a1', 'a2', 'a3', 'a4'], 'Çünkü a1.'),
    question('b', ['b1', 'b2', 'b3', 'b4']),
    question('c', ['Doğru', 'Yanlış']),
  ],
};

const settings = (overrides: Partial<GameSettings>): GameSettings => ({
  ...DEFAULT_GAME_SETTINGS,
  ...overrides,
});

let game: Game;
let ayse: string;

beforeEach(() => {
  vi.useFakeTimers();
  // random = 0: Fisher-Yates listeyi her zaman aynı biçimde bir sola kaydırır.
  game = new Game(
    '123456',
    quiz,
    'host-1',
    () => {},
    () => 0,
  );
  ayse = game.addPlayer('Ayşe').playerId;
});

afterEach(() => {
  game.dispose();
  vi.useRealTimers();
});

/** Oyunu sonuna kadar oynayıp soruların ve şıkların göründüğü sırayı döner. */
function playThrough() {
  const seen: { text: string; choices: string[] }[] = [];
  game.start();
  while (game.phase !== 'ENDED') {
    if (game.phase === 'QUESTION') {
      const q = game.playerView(ayse)!.question!;
      seen.push({ text: q.text, choices: q.choices.map((c) => c.text) });
      const correct = quiz.questions
        .flatMap((x) => x.choices)
        .find((c) => c.isCorrect && q.choices.some((x) => x.id === c.id))!;
      game.answer(ayse, correct.id);
      expect(game.playerView(ayse)!.result).toMatchObject({ correct: true });
    } else game.next();
  }
  return seen;
}

describe('cevap açıklaması', () => {
  it('sadece cevap gösterilirken gönderilir', () => {
    game.start();
    expect(JSON.stringify([game.hostView(), game.playerView(ayse)])).not.toContain('Çünkü');
    game.next();
    expect(game.hostView().reveal?.explanation).toBe('Çünkü a1.');
    expect(game.playerView(ayse)!.explanation).toBe('Çünkü a1.');
    game.next();
    expect(JSON.stringify([game.hostView(), game.playerView(ayse)])).not.toContain('Çünkü');
  });
});

describe('karıştırma', () => {
  it('kapalıyken quizdeki sıra korunur', () => {
    expect(playThrough().map((q) => q.text)).toEqual(['Soru a', 'Soru b', 'Soru c']);
  });

  it('açıkken sıra değişir, doğru cevaplar bozulmaz, Doğru/Yanlış sırası korunur', () => {
    game.updateSettings(settings({ shuffleQuestions: true, shuffleChoices: true }));
    expect(playThrough()).toEqual([
      { text: 'Soru b', choices: ['b2', 'b3', 'b4', 'b1'] },
      { text: 'Soru c', choices: ['Doğru', 'Yanlış'] },
      { text: 'Soru a', choices: ['a2', 'a3', 'a4', 'a1'] },
    ]);
    // Quizin kendisi değişmez; aynı quizle açılan başka bir oyun etkilenmez.
    expect(quiz.questions.map((q) => q.id)).toEqual(['a', 'b', 'c']);
    expect(quiz.questions[0]!.choices[0]!.text).toBe('a1');
  });

  it('hiçbir öğeyi kaybetmez ve her sıra eşit olasılıklıdır', () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 6000; i++) {
      const key = shuffle(['x', 'y', 'z']).join('');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect([...counts.keys()].sort()).toEqual(['xyz', 'xzy', 'yxz', 'yzx', 'zxy', 'zyx']);
    // Beklenen 1000; bu aralığın dışına şans eseri çıkma ihtimali yok denecek kadar az.
    for (const n of counts.values()) expect(Math.abs(n - 1000)).toBeLessThan(200);
    expect(shuffleChoices([{ text: 'Evet' }, { text: 'Hayır' }], () => 0)[0]!.text).toBe('Hayır');
  });

  it('oyun başladıktan sonra değiştirilemez', () => {
    game.start();
    expect(() => game.updateSettings(settings({ shuffleChoices: true }))).toThrow('sadece lobide');
  });
});

describe('otomatik geçiş', () => {
  it('kapalıyken oyun sunucuyu bekler', () => {
    game.start();
    game.next();
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(game.phase).toBe('REVEAL');
    expect(game.hostView().autoAdvanceAt).toBeNull();
  });

  it('açıkken oyun kimse dokunmadan sonuna kadar gider', () => {
    game.updateSettings(settings({ autoAdvance: true }));
    game.start();
    game.answer(ayse, 'a-0');
    // Açıklamalı cevap okunabilsin diye daha uzun kalır.
    expect(game.hostView().autoAdvanceAt).toBe(Date.now() + AUTO_ADVANCE_MS.revealWithExplanation);
    vi.advanceTimersByTime(AUTO_ADVANCE_MS.revealWithExplanation - 1);
    expect(game.phase).toBe('REVEAL');
    vi.advanceTimersByTime(1);
    expect(game.phase).toBe('LEADERBOARD');
    vi.advanceTimersByTime(AUTO_ADVANCE_MS.leaderboard);
    expect(game.phase).toBe('QUESTION');
    expect(game.hostView()).toMatchObject({ autoAdvanceAt: null, question: { index: 1 } });

    // Cevap gelmese de süre dolunca ilerler: iki soru, aralarında bir sıralama ekranı.
    vi.advanceTimersByTime(2 * (20_000 + AUTO_ADVANCE_MS.reveal) + AUTO_ADVANCE_MS.leaderboard);
    expect(game.phase).toBe('ENDED');
    expect(game.questionStats()).toHaveLength(3);
  });

  it('elle geçilince eski geri sayım bir sonraki ekranı kısaltmaz', () => {
    game.updateSettings(settings({ autoAdvance: true }));
    game.start();
    game.next();
    vi.advanceTimersByTime(AUTO_ADVANCE_MS.revealWithExplanation - 100);
    game.next();
    vi.advanceTimersByTime(AUTO_ADVANCE_MS.leaderboard - 1);
    expect(game.phase).toBe('LEADERBOARD');
  });

  it('cevap ekranında durdurulup yeniden başlatılabilir', () => {
    game.updateSettings(settings({ autoAdvance: true }));
    game.start();
    game.next();
    game.updateSettings(settings({ autoAdvance: false }));
    vi.advanceTimersByTime(60_000);
    expect(game.phase).toBe('REVEAL');
    game.updateSettings(settings({ autoAdvance: true }));
    vi.advanceTimersByTime(AUTO_ADVANCE_MS.revealWithExplanation);
    expect(game.phase).toBe('LEADERBOARD');
  });

  it('oyun kapatılınca zamanlayıcı kalmaz', () => {
    game.updateSettings(settings({ autoAdvance: true }));
    game.start();
    game.next();
    game.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });
});
