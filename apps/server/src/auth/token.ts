import jwt, { type SignOptions } from 'jsonwebtoken';
import { prisma } from '../db';
import { env } from '../env';

interface TokenPayload {
  sub: string;
  /** Kullanıcının token sürümü. Şifre değişince artar ve eski token'lar geçersiz olur. */
  v: number;
}

export function signToken(user: { id: string; tokenVersion: number }): string {
  return jwt.sign({ sub: user.id, v: user.tokenVersion } satisfies TokenPayload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

/** İmzası ve süresi geçerli bir token ise içeriğini, değilse null döner (veritabanına bakmaz). */
export function decodeToken(token: string): { userId: string; version: number } | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    if (typeof payload !== 'object' || typeof payload.sub !== 'string') return null;
    // Sürüm alanı eklenmeden önce verilmiş token'lar 0. sürüm sayılır.
    const version = typeof payload.v === 'number' ? payload.v : 0;
    return { userId: payload.sub, version };
  } catch {
    return null;
  }
}

/**
 * Token'ı doğrular ve kullanıcının hâlâ var olduğunu, token sürümünün güncel olduğunu kontrol
 * eder. Silinmiş hesapların ve şifre değişmeden önce verilmiş token'ların erişimi böyle kesilir.
 */
export async function authenticate(token: string): Promise<string | null> {
  const decoded = decodeToken(token);
  if (!decoded) return null;
  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    select: { tokenVersion: true },
  });
  return user && user.tokenVersion === decoded.version ? decoded.userId : null;
}
