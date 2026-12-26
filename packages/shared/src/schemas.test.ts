import { describe, expect, it } from 'vitest';
import {
  PUBLIC_QUIZ_PROFANITY_MESSAGE,
  questionInputSchema,
  quizInputSchema,
  registerSchema,
} from './schemas';
import { cleanName } from './text';

const question = (imageUrl: unknown) => ({
  text: 'Soru',
  imageUrl,
  timeLimitSec: 20,
  choices: [
    { text: 'A', isCorrect: true },
    { text: 'B', isCorrect: false },
  ],
});

describe('soru görseli', () => {
  it('http ve https adreslerini kabul eder, boş bırakılabilir', () => {
    expect(questionInputSchema.safeParse(question('https://ornek.com/resim.png')).success).toBe(
      true,
    );
    expect(questionInputSchema.safeParse(question('http://ornek.com/resim.jpg')).success).toBe(
      true,
    );
    expect(questionInputSchema.safeParse(question(null)).success).toBe(true);
    expect(questionInputSchema.safeParse(question(undefined)).success).toBe(true);
  });

  it('tehlikeli veya geçersiz adresleri reddeder', () => {
    for (const bad of [
      'javascript:alert(1)',
      'data:image/png;base64,AAAA',
      'ftp://ornek.com/a.png',
      'resim.png',
      `https://ornek.com/${'a'.repeat(600)}.png`,
    ]) {
      expect(questionInputSchema.safeParse(question(bad)).success, bad).toBe(false);
    }
  });
});

describe('kayıt', () => {
  const base = { email: 'a@example.com', displayName: 'Deniz' };

  it("şifre sınırını bcrypt'in 72 baytına göre uygular (Türkçe harfler 2 bayt)", () => {
    expect(registerSchema.safeParse({ ...base, password: 'a'.repeat(72) }).success).toBe(true);
    expect(registerSchema.safeParse({ ...base, password: 'a'.repeat(73) }).success).toBe(false);
    // 40 "ş" = 80 bayt: 72 karakterden kısa ama bcrypt sonunu yok sayardı.
    const turkish = registerSchema.safeParse({ ...base, password: 'ş'.repeat(40) });
    expect(turkish.success).toBe(false);
    expect(turkish.error?.issues[0]?.message).toContain('Şifre çok uzun');
  });

  it('görünen adı temizler, sadece görünmez karakterden oluşan adı reddeder', () => {
    const ok = registerSchema.parse({
      ...base,
      password: 'gizli-sifre',
      displayName: ' Ali​ Can ',
    });
    expect(ok.displayName).toBe('Ali Can');
    expect(
      registerSchema.safeParse({ ...base, password: 'gizli-sifre', displayName: 'ㅤ​ㅤ' }).success,
    ).toBe(false);
  });
});

describe('cleanName', () => {
  it('yön değiştiren ve sıfır genişlikli karakterleri siler, boşlukları sadeleştirir', () => {
    expect(cleanName('‮Ayşe‍   Yılmaz ')).toBe('Ayşe Yılmaz');
    expect(cleanName('Işık')).toBe('Işık');
  });
});

describe('herkese açık quiz içeriği', () => {
  const quiz = (
    isPublic: boolean,
    overrides: { title?: string; text?: string; choice?: string; explanation?: string },
  ) => ({
    title: overrides.title ?? 'Genel Kültür',
    description: 'Karışık sorular',
    isPublic,
    questions: [
      {
        text: overrides.text ?? 'Türkiye’nin başkenti neresidir?',
        timeLimitSec: 20,
        explanation: overrides.explanation ?? null,
        choices: [
          { text: overrides.choice ?? 'Ankara', isCorrect: true },
          { text: 'İzmir', isCorrect: false },
        ],
      },
    ],
  });

  const issuePaths = (input: unknown) => {
    const result = quizInputSchema.safeParse(input);
    return result.success ? [] : result.error.issues.map((i) => [i.path.join('.'), i.message]);
  };

  it('herkese açık quizde uygunsuz ifadeyi alanıyla birlikte reddeder', () => {
    expect(issuePaths(quiz(true, { title: 's1kt1r quiz' }))).toEqual([
      ['title', PUBLIC_QUIZ_PROFANITY_MESSAGE],
    ]);
    expect(issuePaths(quiz(true, { text: 'Bu soru o.r.o.s.p.u içeriyor' }))).toEqual([
      ['questions.0.text', PUBLIC_QUIZ_PROFANITY_MESSAGE],
    ]);
    expect(issuePaths(quiz(true, { choice: 'amk' }))).toEqual([
      ['questions.0.choices.0.text', PUBLIC_QUIZ_PROFANITY_MESSAGE],
    ]);
    expect(issuePaths(quiz(true, { explanation: 'amk' }))).toEqual([
      ['questions.0.explanation', PUBLIC_QUIZ_PROFANITY_MESSAGE],
    ]);
  });

  it('gizli quize karışmaz, masum kelimeleri engellemez', () => {
    expect(issuePaths(quiz(false, { title: 's1kt1r quiz' }))).toEqual([]);
    expect(
      issuePaths(quiz(true, { title: 'Işık ve Sıkıştırma', text: 'Kayarak giden Amina kimdir?' })),
    ).toEqual([]);
  });
});

describe('avatar', () => {
  it('sadece listedeki emoji ve renkleri kabul eder', async () => {
    const { avatarSchema, AVATAR_EMOJIS, AVATAR_COLORS, randomAvatar } = await import('./avatars');
    expect(avatarSchema.safeParse({ emoji: '🐼', color: 'emerald' }).success).toBe(true);
    expect(avatarSchema.safeParse({ emoji: '💩', color: 'emerald' }).success).toBe(false);
    expect(avatarSchema.safeParse({ emoji: '🐼', color: '#ff0000' }).success).toBe(false);
    // Rastgele öneri her zaman geçerli bir avatar üretir.
    for (const r of [0, 0.5, 0.999]) {
      const a = randomAvatar(() => r);
      expect(AVATAR_EMOJIS).toContain(a.emoji);
      expect(AVATAR_COLORS).toContain(a.color);
    }
    expect(new Set(AVATAR_EMOJIS).size).toBe(AVATAR_EMOJIS.length);
  });
});
