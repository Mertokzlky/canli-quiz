import { describe, expect, it } from 'vitest';
import { parseEnv, RENDER_PROXY_HOPS } from './env';

const base = {
  DATABASE_URL: 'postgresql://localhost/test',
  JWT_SECRET: 'x'.repeat(40),
};

describe('ortam değişkenleri', () => {
  it('yerelde varsayılanlarla çalışır', () => {
    const result = parseEnv(base);
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({
      CLIENT_ORIGIN: ['http://localhost:5173'],
      TRUST_PROXY: 0,
      PORT: 4000,
    });
  });

  it('adreslerin sonundaki "/" işaretini atar', () => {
    const result = parseEnv({
      ...base,
      CLIENT_ORIGIN: 'https://canli-quiz.vercel.app/, https://ornek.com',
    });
    expect(result.data?.CLIENT_ORIGIN).toEqual([
      'https://canli-quiz.vercel.app',
      'https://ornek.com',
    ]);
  });

  it("Render'da ara sunucuya varsayılan olarak güvenir, elle verilen değer önceliklidir", () => {
    expect(RENDER_PROXY_HOPS).toBe(3);
    expect(parseEnv({ ...base, RENDER: 'true' }).data?.TRUST_PROXY).toBe(RENDER_PROXY_HOPS);
    expect(parseEnv({ ...base, RENDER: 'true', TRUST_PROXY: '2' }).data?.TRUST_PROXY).toBe(2);
  });

  it('canlı ortamda site adresi ve gerçek bir anahtar ister', () => {
    const result = parseEnv({
      ...base,
      NODE_ENV: 'production',
      JWT_SECRET: 'bunu-degistirin-en-az-32-karakterlik-rastgele-bir-metin',
    });
    expect(result.success).toBe(false);
    const paths = result.error?.issues.map((issue) => issue.path.join('.'));
    expect(paths).toEqual(expect.arrayContaining(['CLIENT_ORIGIN', 'JWT_SECRET']));

    const ok = parseEnv({
      ...base,
      NODE_ENV: 'production',
      CLIENT_ORIGIN: 'https://canli-quiz.vercel.app',
    });
    expect(ok.success).toBe(true);
  });
});
