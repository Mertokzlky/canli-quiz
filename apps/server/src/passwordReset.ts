import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { PASSWORD_RESET_TTL_MINUTES } from '@canli-quiz/shared';
import { prisma } from './db';
import { env } from './env';
import { sendMail } from './mailer';

const TTL_MS = PASSWORD_RESET_TTL_MINUTES * 60 * 1000;
/** Aynı hesaba bu süre içinde ikinci bir e-posta gönderilmez (birinin kutusunu doldurmasınlar). */
const RESEND_GAP_MS = 2 * 60 * 1000;
const BCRYPT_ROUNDS = 10;

/** Bağlantıdaki anahtarın veritabanında saklanan özeti. */
export const hashResetToken = (token: string) => createHash('sha256').update(token).digest('hex');

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

/**
 * Kayıtlı bir e-postaysa tek kullanımlık sıfırlama bağlantısı gönderir. Kayıtlı değilse, demo
 * hesabıysa ya da kısa süre önce gönderildiyse sessizce hiçbir şey yapmaz; çağıran taraf her
 * durumda aynı cevabı verir, böylece hangi e-postaların kayıtlı olduğu anlaşılamaz.
 */
export async function requestPasswordReset(email: string, now = Date.now()) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.isDemo) return;

  const recent = await prisma.passwordReset.findFirst({
    where: { userId: user.id, createdAt: { gt: new Date(now - RESEND_GAP_MS) } },
    select: { id: true },
  });
  if (recent) return;

  // Yeni bağlantı eskilerini geçersiz kılar.
  await prisma.passwordReset.deleteMany({ where: { userId: user.id } });
  const token = randomBytes(32).toString('base64url');
  await prisma.passwordReset.create({
    data: {
      userId: user.id,
      tokenHash: hashResetToken(token),
      expiresAt: new Date(now + TTL_MS),
    },
  });

  // Anahtar adresin # kısmında: tarayıcı bu kısmı sunucuya (ve erişim kayıtlarına) göndermez.
  const link = `${env.APP_URL}/sifre-sifirla#${token}`;
  await sendMail({
    to: user.email,
    subject: 'Canlı Quiz şifre sıfırlama',
    text: [
      `Merhaba ${user.displayName},`,
      '',
      `Canlı Quiz hesabın için şifre sıfırlama istendi. Yeni şifreni belirlemek için ${PASSWORD_RESET_TTL_MINUTES} dakika içinde şu bağlantıyı aç:`,
      link,
      '',
      'Bu isteği sen yapmadıysan bu e-postayı yok sayabilirsin; şifren değişmez.',
    ].join('\n'),
    html: `<p>Merhaba ${escapeHtml(user.displayName)},</p>
<p>Canlı Quiz hesabın için şifre sıfırlama istendi. Yeni şifreni belirlemek için ${PASSWORD_RESET_TTL_MINUTES} dakika içinde aşağıdaki bağlantıyı aç:</p>
<p><a href="${link}" style="display:inline-block;padding:12px 20px;border-radius:12px;background:#6d4aff;color:#fff;font-weight:700;text-decoration:none">Yeni şifre belirle</a></p>
<p style="color:#64748b;font-size:13px">Bu isteği sen yapmadıysan bu e-postayı yok sayabilirsin; şifren değişmez.</p>`,
  });
}

/**
 * Geçerli bir bağlantıyla yeni şifreyi kaydeder. Bağlantı tek kullanımlıktır; aynı anda iki istek
 * gelse bile sadece biri başarılı olur. Token sürümü artar: açık oturumların hepsi kapanır.
 * Bağlantı geçersiz, kullanılmış ya da süresi dolmuşsa null döner.
 */
export async function resetPassword(token: string, newPassword: string, now = new Date()) {
  const reset = await prisma.passwordReset.findUnique({
    where: { tokenHash: hashResetToken(token) },
  });
  if (!reset) return null;

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  return prisma.$transaction(async (tx) => {
    const claimed = await tx.passwordReset.updateMany({
      where: { id: reset.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) return null;
    await tx.passwordReset.deleteMany({ where: { userId: reset.userId, id: { not: reset.id } } });
    return tx.user.update({
      where: { id: reset.userId },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    });
  });
}

/** Süresi dolmuş ya da kullanılmış bağlantıları temizler. */
export async function deleteStaleResets(now = new Date()) {
  await prisma.passwordReset.deleteMany({
    where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] },
  });
}
