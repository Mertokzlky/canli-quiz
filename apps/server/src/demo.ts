import { randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { DEMO_ACCOUNT_TTL_HOURS } from '@canli-quiz/shared';
import { prisma } from './db';
import { deleteStaleResets } from './passwordReset';
import { copyQuestionsData, detailInclude } from './routes/quizzes';

/** Hazır demo quizlerin sahibi olan hesap (prisma/seed.ts oluşturur, giriş yapılamaz). */
export const DEMO_CONTENT_EMAIL = 'demo@canliquiz.local';

/** "Demo olarak dene" hesaplarının e-posta alan adı; gerçek bir adres değildir. */
const GUEST_EMAIL_DOMAIN = 'misafir.canliquiz.local';

const DEMO_TTL_MS = DEMO_ACCOUNT_TTL_HOURS * 60 * 60 * 1000;

/** Süresi dolan demo hesaplarını siler; quizleri ve oyun geçmişleri de birlikte silinir. */
export async function deleteExpiredDemoUsers(now = Date.now()): Promise<number> {
  const { count } = await prisma.user.deleteMany({
    where: { isDemo: true, createdAt: { lt: new Date(now - DEMO_TTL_MS) } },
  });
  return count;
}

/**
 * Ziyaretçiye özel, geçici bir demo hesabı açar ve hazır demo quizlerin birer kopyasını ekler.
 * Herkes kendi kopyasıyla oynar; biri quizi silse ya da değiştirse diğerleri etkilenmez.
 */
export async function createDemoUser() {
  await deleteExpiredDemoUsers();

  const sources = await prisma.quiz.findMany({
    where: { owner: { email: DEMO_CONTENT_EMAIL } },
    include: detailInclude,
    orderBy: { createdAt: 'asc' },
  });

  return prisma.user.create({
    data: {
      email: `misafir-${randomUUID()}@${GUEST_EMAIL_DOMAIN}`,
      displayName: 'Misafir',
      // Şifreyle giriş yapılamasın diye kimsenin bilmediği rastgele bir şifre.
      passwordHash: await bcrypt.hash(randomBytes(32).toString('hex'), 10),
      isDemo: true,
      quizzes: {
        create: sources.map((quiz) => ({
          title: quiz.title,
          description: quiz.description,
          emoji: quiz.emoji,
          color: quiz.color,
          isPublic: false,
          questions: copyQuestionsData(quiz),
        })),
      },
    },
  });
}

/** Sunucu açıkken her saat süresi dolan demo hesaplarını temizler. */
export function startDemoCleanup() {
  // Aynı saatlik temizlikte süresi dolmuş şifre sıfırlama bağlantıları da silinir.
  const run = () =>
    Promise.all([deleteExpiredDemoUsers(), deleteStaleResets()]).catch((error: unknown) =>
      console.error('[temizlik] eski kayıtlar silinemedi:', error),
    );
  void run();
  const timer = setInterval(run, 60 * 60 * 1000);
  timer.unref();
  return () => clearInterval(timer);
}
