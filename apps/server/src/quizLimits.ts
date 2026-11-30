import { rateLimit } from 'express-rate-limit';
import {
  MAX_QUIZZES_PER_DEMO_USER,
  MAX_QUIZZES_PER_USER,
  QUIZ_CREATIONS_PER_HOUR,
} from '@canli-quiz/shared';
import { currentUserId } from './auth/middleware';
import { prisma } from './db';
import { env } from './env';
import { HttpError } from './errors';

/**
 * Kullanıcı başına saatte `limit` quiz oluşturma (yeni, kopya ve hızlı quiz birlikte sayılır).
 * Sayaç IP'ye değil hesaba bağlıdır: aynı ağdaki kullanıcılar birbirini etkilemez, tek bir hesap
 * da farklı IP'lerden sınırı aşamaz. requireAuth'tan sonra kullanılır.
 */
export function createQuizCreationLimiter(limit: number, windowMs = 60 * 60 * 1000) {
  return rateLimit({
    windowMs,
    limit,
    keyGenerator: (req) => `kullanici:${currentUserId(req)}`,
    // Sadece gerçekten oluşturulan quizler sayılır; hatalı form ya da dolu kota hakkı yemez.
    skipFailedRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: `Bir saatte en fazla ${limit} quiz oluşturabilirsiniz, lütfen biraz sonra tekrar deneyin`,
    },
  });
}

export const quizCreationLimiter = createQuizCreationLimiter(
  env.NODE_ENV === 'test' ? 1000 : QUIZ_CREATIONS_PER_HOUR,
);

/** Quiz oluşturan ya da düzenleyen kullanıcının sınırlarla ilgili bilgisi. */
export async function findAuthor(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { isDemo: true } });
  if (!user) throw new HttpError(401, 'Oturum geçersiz, lütfen tekrar giriş yapın');
  return user;
}

/** Demo hesapları quiz yayınlayamaz: herkese açık quizler tüm kullanıcıların panelinde görünür. */
export function assertCanPublish(author: { isDemo: boolean }, isPublic: boolean) {
  if (isPublic && author.isDemo) {
    throw new HttpError(
      403,
      'Demo hesabında quizler herkese açık yapılamaz. Yayınlamak için ücretsiz bir hesap açın.',
      { isPublic: 'Demo hesabında quizler herkese açık yapılamaz' },
    );
  }
}

/**
 * Hesaptaki kalıcı quiz sayısı sınırdaysa yeni kalıcı quiz oluşturulmasını engeller. Hızlı
 * quizler sayılmaz; onlar en son QUICK_QUIZ_KEEP tanesiyle zaten sınırlıdır.
 */
export async function assertQuizQuota(userId: string, author: { isDemo: boolean }) {
  const limit = author.isDemo ? MAX_QUIZZES_PER_DEMO_USER : MAX_QUIZZES_PER_USER;
  const count = await prisma.quiz.count({ where: { ownerId: userId, origin: 'MANUAL' } });
  if (count >= limit) {
    throw new HttpError(
      403,
      `En fazla ${limit} quiz saklayabilirsiniz. Yenisi için kullanmadığınız bir quizi silin.`,
    );
  }
}
