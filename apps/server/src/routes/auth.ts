import { Prisma, type User } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  changePasswordSchema,
  deleteAccountSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
  type AuthResponse,
  type PublicUser,
  type ServerFeatures,
} from '@canli-quiz/shared';
import { currentUserId, requireAuth } from '../auth/middleware';
import { signToken } from '../auth/token';
import { prisma } from '../db';
import { createDemoUser } from '../demo';
import { env } from '../env';
import { HttpError } from '../errors';
import { mailer } from '../mailer';
import { requestPasswordReset, resetPassword } from '../passwordReset';

const BCRYPT_ROUNDS = 10;
const isTest = env.NODE_ENV === 'test';

const limiter = (limit: number, windowMs: number, message: string) =>
  rateLimit({
    windowMs,
    limit: isTest ? 1000 : limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: message },
  });

const TOO_MANY = 'Çok fazla deneme yaptınız, lütfen biraz sonra tekrar deneyin';

// Kaba kuvvet denemelerine karşı: IP başına 15 dakikada 20 deneme.
const authLimiter = limiter(20, 15 * 60 * 1000, TOO_MANY);
// Şifre değiştirme ve hesap silme mevcut şifreyi sorar; ayrı sayılır ki girişi etkilemesin.
const accountLimiter = limiter(10, 15 * 60 * 1000, TOO_MANY);
// Her demo hesabı veritabanına quiz kopyaları yazar; bir IP saatte en fazla 10 tane açabilir.
// "Şifremi unuttum": IP başına 15 dakikada 5 istek (e-posta kutularını doldurmasınlar).
const forgotLimiter = limiter(5, 15 * 60 * 1000, TOO_MANY);
const demoLimiter = limiter(
  10,
  60 * 60 * 1000,
  'Kısa sürede çok fazla demo hesabı açıldı, lütfen biraz sonra tekrar deneyin',
);

const toPublicUser = (u: User): PublicUser => ({
  id: u.id,
  email: u.email,
  displayName: u.displayName,
  isDemo: u.isDemo,
});

const authResponse = (user: User): AuthResponse => ({
  token: signToken(user),
  user: toPublicUser(user),
});

async function findCurrentUser(req: { userId?: string }) {
  const user = await prisma.user.findUnique({ where: { id: currentUserId(req) } });
  if (!user) throw new HttpError(401, 'Oturum geçersiz, lütfen tekrar giriş yapın');
  return user;
}

export const authRouter = Router();

authRouter.post('/register', authLimiter, async (req, res) => {
  const input = registerSchema.parse(req.body);

  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw new HttpError(409, 'Bu e-posta ile kayıtlı bir hesap zaten var');

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  let user;
  try {
    user = await prisma.user.create({
      data: { email: input.email, displayName: input.displayName, passwordHash },
    });
  } catch (error) {
    // Aynı e-postayla aynı anda iki istek gelirse yukarıdaki kontrol ikisini de geçirebilir.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new HttpError(409, 'Bu e-posta ile kayıtlı bir hesap zaten var');
    }
    throw error;
  }

  res.status(201).json(authResponse(user));
});

authRouter.post('/login', authLimiter, async (req, res) => {
  const input = loginSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email: input.email } });

  // Kullanıcı olsa da olmasa da aynı mesaj: hangi e-postaların kayıtlı olduğu sızmasın.
  const valid = user && (await bcrypt.compare(input.password, user.passwordHash));
  if (!user || !valid) throw new HttpError(401, 'E-posta veya şifre hatalı');

  res.json(authResponse(user));
});

/** Sunucuda açık olan isteğe bağlı özellikler (arayüz "Şifremi unuttum"u buna göre gösterir). */
authRouter.get('/features', (_req, res) => {
  const body: ServerFeatures = { passwordReset: mailer.enabled };
  res.json(body);
});

/**
 * Şifre sıfırlama bağlantısı ister. E-posta kayıtlı olsa da olmasa da aynı cevap ve aynı hızda
 * döner: gönderim arka planda yapılır, böylece süreden de kayıtlı olup olmadığı anlaşılamaz.
 */
authRouter.post('/forgot', forgotLimiter, async (req, res) => {
  if (!mailer.enabled) throw new HttpError(503, 'Şifre sıfırlama şu an kullanılamıyor');
  const { email } = forgotPasswordSchema.parse(req.body);
  void requestPasswordReset(email).catch((error: unknown) =>
    console.error('[şifre sıfırlama] e-posta gönderilemedi:', error),
  );
  res.json({ ok: true });
});

/** E-postadaki bağlantıyla yeni şifre belirler ve kullanıcıyı giriş yapmış olarak döndürür. */
authRouter.post('/reset', accountLimiter, async (req, res) => {
  const input = resetPasswordSchema.parse(req.body);
  const user = await resetPassword(input.token, input.password);
  if (!user) {
    throw new HttpError(
      400,
      'Bu bağlantı geçersiz ya da süresi dolmuş. Lütfen yeni bir sıfırlama bağlantısı isteyin.',
    );
  }
  res.json(authResponse(user));
});

/** Kayıt olmadan denemek için geçici, hazır quizleri olan bir hesap açar. */
authRouter.post('/demo', demoLimiter, async (_req, res) => {
  const user = await createDemoUser();
  res.status(201).json(authResponse(user));
});

authRouter.get('/me', requireAuth, async (req, res) => {
  res.json(toPublicUser(await findCurrentUser(req)));
});

/** Görünen adı değiştirir. */
authRouter.patch('/me', requireAuth, async (req, res) => {
  const input = updateProfileSchema.parse(req.body);
  const user = await prisma.user.update({
    where: { id: currentUserId(req) },
    data: { displayName: input.displayName },
  });
  res.json(toPublicUser(user));
});

/**
 * Şifreyi değiştirir. Token sürümü artar: diğer cihazlardaki oturumlar kapanır, bu cihaz yeni
 * token'la devam eder. Yanlış mevcut şifre 401 değil 400 döner; 401 istemcide oturumu kapatır.
 */
authRouter.post('/password', accountLimiter, requireAuth, async (req, res) => {
  const input = changePasswordSchema.parse(req.body);
  const user = await findCurrentUser(req);
  if (user.isDemo) throw new HttpError(403, 'Demo hesabının şifresi değiştirilemez');

  if (!(await bcrypt.compare(input.currentPassword, user.passwordHash))) {
    throw new HttpError(400, 'Mevcut şifre hatalı', { currentPassword: 'Mevcut şifre hatalı' });
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS),
      tokenVersion: { increment: 1 },
    },
  });
  res.json(authResponse(updated));
});

/**
 * Hesabı ve ona bağlı her şeyi (quizler, oyun geçmişi) kalıcı olarak siler. Şifresi olmayan demo
 * hesapları dışında mevcut şifre istenir.
 */
authRouter.delete('/me', accountLimiter, requireAuth, async (req, res) => {
  const input = deleteAccountSchema.parse(req.body ?? {});
  const user = await findCurrentUser(req);

  if (!user.isDemo) {
    const valid = input.password && (await bcrypt.compare(input.password, user.passwordHash));
    if (!valid) throw new HttpError(400, 'Şifre hatalı', { password: 'Şifre hatalı' });
  }

  await prisma.user.delete({ where: { id: user.id } });
  res.status(204).end();
});
