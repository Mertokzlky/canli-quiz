import { z } from 'zod';

/** .env.example'daki örnek anahtar; canlı ortamda kullanılırsa herkes token üretebilir. */
const EXAMPLE_JWT_SECRET = 'bunu-degistirin-en-az-32-karakterlik-rastgele-bir-metin';
const DEFAULT_CLIENT_ORIGIN = 'http://localhost:5173';
/** Render'da istemci ile sunucu arasındaki güvenilir ara sunucu sayısı (aşağıdaki nota bakın). */
export const RENDER_PROXY_HOPS = 3;

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    // Tarayıcının gönderdiği Origin başlığında sondaki "/" olmaz; kopyalanan adreste olabilir.
    CLIENT_ORIGIN: z
      .string()
      .optional()
      .transform((value) =>
        (value ?? '')
          .split(',')
          .map((origin) => origin.trim().replace(/\/+$/, ''))
          .filter(Boolean),
      ),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL gerekli'),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET en az 32 karakter olmalı'),
    JWT_EXPIRES_IN: z.string().default('7d'),
    // Sunucunun önündeki güvenilir ara sunucu sayısı. Doğru ayarlanmazsa deneme sınırları kişi
    // başına değil tüm site için ara sunucunun IP'sine uygulanır. Render'da (RENDER=true)
    // varsayılan 3: istek Cloudflare ve Render'ın yük dengeleyicilerinden geçer, X-Forwarded-For'un
    // en sağındaki iki adres ara sunuculara aittir (canlıda ölçülerek doğrulandı, 2026-11-30).
    // Daha az olursa herkes aynı sınırı paylaşır, daha fazla olursa sınır sahte başlıkla aşılır.
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).optional(),
    RENDER: z.string().optional(),
    // "Şifremi unuttum" e-postaları için SMTP (ör. Gmail: smtp.gmail.com, 465, uygulama şifresi).
    // Ayarlanmazsa canlıda şifre sıfırlama kapalı olur; yerelde bağlantı konsola yazılır.
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(465),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    MAIL_FROM: z.string().optional(),
    // E-postadaki bağlantının açacağı site; verilmezse CLIENT_ORIGIN'deki ilk adres.
    APP_URL: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    if (env.CLIENT_ORIGIN.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['CLIENT_ORIGIN'],
        message: 'Canlı ortamda sitenin adresi (ör. https://canli-quiz.vercel.app) yazılmalı',
      });
    }
    if (env.JWT_SECRET === EXAMPLE_JWT_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_SECRET'],
        message: 'Canlı ortamda örnek anahtar kullanılamaz; rastgele yeni bir anahtar üretin',
      });
    }
  })
  .transform(({ RENDER, TRUST_PROXY, CLIENT_ORIGIN, APP_URL, ...rest }) => {
    const origins = CLIENT_ORIGIN.length > 0 ? CLIENT_ORIGIN : [DEFAULT_CLIENT_ORIGIN];
    return {
      ...rest,
      CLIENT_ORIGIN: origins,
      TRUST_PROXY: TRUST_PROXY ?? (RENDER ? RENDER_PROXY_HOPS : 0),
      APP_URL: (APP_URL || origins[0]!).replace(/\/+$/, ''),
    };
  });

export type Env = z.output<typeof envSchema>;

/** Ortam değişkenlerini doğrular; test edilebilsin diye `process.env`'den ayrı tutulur. */
export function parseEnv(source: Record<string, string | undefined>) {
  return envSchema.safeParse(source);
}

const parsed = parseEnv(process.env);

if (!parsed.success) {
  const lines = parsed.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`);
  console.error(['Geçersiz ortam değişkenleri:', ...lines].join('\n'));
  process.exit(1);
}

export const env: Env = parsed.data;
