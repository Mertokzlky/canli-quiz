import { z } from 'zod';
import { MAX_CHOICES, MIN_CHOICES, QUESTION_TIME_LIMITS } from './constants';
import { containsProfanity, PROFANITY_MESSAGE } from './profanity';
import { quizColorSchema, quizEmojiSchema } from './quizCover';
import { cleanName, MAX_PASSWORD_BYTES, utf8Length } from './text';

// Bu şemalar hem backend'de (güvenlik) hem frontend'de (anlık form hataları) kullanılır.

export const MAX_QUESTIONS_PER_QUIZ = 50;
export const MAX_IMAGE_URL_LENGTH = 500;
export const MAX_EXPLANATION_LENGTH = 200;

const passwordSchema = z
  .string()
  .min(8, 'Şifre en az 8 karakter olmalı')
  .refine((p) => utf8Length(p) <= MAX_PASSWORD_BYTES, {
    message: 'Şifre çok uzun (en fazla 72 harf; ç, ğ, ı, ö, ş, ü gibi harfler 2 sayılır)',
  });

const displayNameSchema = z
  .string()
  .transform(cleanName)
  .pipe(
    z
      .string()
      .min(2, 'İsim en az 2 karakter olmalı')
      .max(40, 'İsim en fazla 40 karakter olabilir')
      .refine((name) => !containsProfanity(name), PROFANITY_MESSAGE),
  );

export const registerSchema = z.object({
  email: z.email('Geçerli bir e-posta gir').trim().toLowerCase(),
  password: passwordSchema,
  displayName: displayNameSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.email('Geçerli bir e-posta gir').trim().toLowerCase(),
  password: z.string().min(1, 'Şifre gerekli'),
});
export type LoginInput = z.infer<typeof loginSchema>;

// ---------- Hesap ayarları ----------

export const updateProfileSchema = z.object({ displayName: displayNameSchema });
export type UpdateProfileInput = z.input<typeof updateProfileSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Mevcut şifre gerekli'),
    newPassword: passwordSchema,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    message: 'Yeni şifre mevcut şifreyle aynı olamaz',
    path: ['newPassword'],
  });
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;

/** "Şifremi unuttum": sıfırlama bağlantısı istenen e-posta. */
export const forgotPasswordSchema = z.object({
  email: z.email('Geçerli bir e-posta gir').trim().toLowerCase(),
});
export type ForgotPasswordInput = z.input<typeof forgotPasswordSchema>;

/** E-postadaki bağlantıyla yeni şifre belirleme. */
export const resetPasswordSchema = z.object({
  token: z.string().min(20, 'Bağlantı geçersiz').max(200, 'Bağlantı geçersiz'),
  password: passwordSchema,
});
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;

/** Hesap silinirken şifre istenir; şifresi olmayan demo hesaplarda boş gelir. */
export const deleteAccountSchema = z.object({ password: z.string().optional() });
export type DeleteAccountInput = z.input<typeof deleteAccountSchema>;

export const choiceInputSchema = z.object({
  text: z.string().trim().min(1, 'Şık boş olamaz').max(80, 'Şık en fazla 80 karakter olabilir'),
  isCorrect: z.boolean(),
});

export const questionInputSchema = z
  .object({
    text: z
      .string()
      .trim()
      .min(1, 'Soru metni boş olamaz')
      .max(200, 'Soru en fazla 200 karakter olabilir'),
    // Sadece http(s): "javascript:" ya da "data:" gibi adresler görsel olarak gösterilmez.
    imageUrl: z
      .url({ protocol: /^https?$/, message: 'Görsel adresi http:// veya https:// ile başlamalı' })
      .max(MAX_IMAGE_URL_LENGTH, `Görsel adresi en fazla ${MAX_IMAGE_URL_LENGTH} karakter olabilir`)
      .nullable()
      .optional(),
    timeLimitSec: z
      .number()
      .refine((v) => (QUESTION_TIME_LIMITS as readonly number[]).includes(v), {
        message: `Süre ${QUESTION_TIME_LIMITS.join(', ')} saniyeden biri olmalı`,
      }),
    // Eski istemciler bu alanı göndermez; o zaman normal puan.
    doublePoints: z.boolean().default(false),
    explanation: z
      .string()
      .trim()
      .max(
        MAX_EXPLANATION_LENGTH,
        `Cevap açıklaması en fazla ${MAX_EXPLANATION_LENGTH} karakter olabilir`,
      )
      .nullable()
      .optional(),
    choices: z
      .array(choiceInputSchema)
      .min(MIN_CHOICES, `En az ${MIN_CHOICES} şık olmalı`)
      .max(MAX_CHOICES, `En fazla ${MAX_CHOICES} şık olabilir`),
  })
  .refine((q) => q.choices.filter((c) => c.isCorrect).length === 1, {
    message: 'Tam olarak bir doğru cevap seçilmeli',
    path: ['choices'],
  });

/** Herkese açık quizlerde uygunsuz ifade bulunan alanın altında gösterilen mesaj. */
export const PUBLIC_QUIZ_PROFANITY_MESSAGE =
  'Herkese açık quizlerde uygunsuz ifade kullanılamaz; düzelt ya da quizi gizli yap';

export const quizInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Başlık gerekli')
      .max(100, 'Başlık en fazla 100 karakter olabilir'),
    description: z
      .string()
      .trim()
      .max(300, 'Açıklama en fazla 300 karakter olabilir')
      .nullable()
      .optional(),
    // Verilmezse yeni quizde boş kalır, güncellemede eskisi korunur (eski istemciler göndermez).
    emoji: quizEmojiSchema.nullable().optional(),
    color: quizColorSchema.nullable().optional(),
    isPublic: z.boolean().default(false),
    questions: z
      .array(questionInputSchema)
      .min(1, 'En az bir soru ekle')
      .max(MAX_QUESTIONS_PER_QUIZ, `En fazla ${MAX_QUESTIONS_PER_QUIZ} soru eklenebilir`),
  })
  // Herkese açık quizler tüm kullanıcıların panelinde görünür; bu yüzden metinleri küfür
  // filtresinden geçer. Gizli quizleri sadece sahibi görür, onlara dokunulmaz.
  .superRefine((quiz, ctx) => {
    if (!quiz.isPublic) return;
    const check = (text: string | null | undefined, path: (string | number)[]) => {
      if (text && containsProfanity(text)) {
        ctx.addIssue({ code: 'custom', path, message: PUBLIC_QUIZ_PROFANITY_MESSAGE });
      }
    };
    check(quiz.title, ['title']);
    check(quiz.description, ['description']);
    quiz.questions.forEach((question, qi) => {
      check(question.text, ['questions', qi, 'text']);
      check(question.explanation, ['questions', qi, 'explanation']);
      question.choices.forEach((choice, ci) => {
        check(choice.text, ['questions', qi, 'choices', ci, 'text']);
      });
    });
  });
export type QuizInput = z.input<typeof quizInputSchema>;
export type QuizInputParsed = z.output<typeof quizInputSchema>;

// ---------- Oyun ayarları ----------

export const gameSettingsSchema = z.object({
  /** Soruların sırası her oyunda değişir. */
  shuffleQuestions: z.boolean(),
  /** Şıkların sırası her oyunda değişir ("Doğru/Yanlış" soruları hariç). */
  shuffleChoices: z.boolean(),
  /** Cevap ve sıralama ekranları kendiliğinden geçer; sunucunun "Devam"a basması gerekmez. */
  autoAdvance: z.boolean(),
});
export type GameSettings = z.output<typeof gameSettingsSchema>;

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  shuffleQuestions: false,
  shuffleChoices: false,
  autoAdvance: false,
};

// ---------- Hızlı quiz (soru bankasından rastgele) ----------

export const BANK_DIFFICULTIES = ['kolay', 'orta', 'zor'] as const;
export type BankDifficulty = (typeof BANK_DIFFICULTIES)[number];

export const QUICK_QUIZ_SIZES = [5, 10, 15, 20] as const;

export const quickQuizSchema = z.object({
  categories: z
    .array(z.string().min(1).max(40))
    .min(1, 'En az bir kategori seç')
    .max(20, 'En fazla 20 kategori seçilebilir'),
  questionCount: z
    .number()
    .int()
    .min(1, 'En az 1 soru seç')
    .max(MAX_QUESTIONS_PER_QUIZ, `En fazla ${MAX_QUESTIONS_PER_QUIZ} soru seçilebilir`),
  difficulty: z.enum(['karisik', ...BANK_DIFFICULTIES]).default('karisik'),
});
export type QuickQuizInput = z.input<typeof quickQuizSchema>;
