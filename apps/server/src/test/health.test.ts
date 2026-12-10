import request from 'supertest';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import { prisma } from '../db';

const app = createApp();

afterAll(async () => {
  await prisma.$disconnect();
});

describe('sağlık adresleri', () => {
  it('/health veritabanına dokunmadan cevap verir', async () => {
    const query = vi.spyOn(prisma, '$queryRaw');
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(query).not.toHaveBeenCalled();
  });

  it('/health/db veritabanı bağlantısını da kontrol eder', async () => {
    const res = await request(app).get('/health/db');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'ok' });
  });

  it('/health/db veritabanına ulaşamazsa 503 döner', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(prisma, '$queryRaw').mockRejectedValue(new Error('bağlantı yok'));
    const res = await request(app).get('/health/db');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'error', db: 'unreachable' });
  });

  it('çok büyük isteğe 413 döner', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ email: 'x'.repeat(300_000) }));
    expect(res.status).toBe(413);
  });
});
