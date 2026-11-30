import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { prisma } from '../db';
import { mailer, type Mail } from '../mailer';

const app = createApp();
const RUN_ID = randomUUID().slice(0, 8);
const emailFor = (name: string) => `test-${RUN_ID}-${name}@example.com`;
const PASSWORD = 'gizli-sifre-123';
const outbox: Mail[] = [];
const demoIds: string[] = [];

mailer.sender = async (mail) => {
  outbox.push(mail);
};

beforeEach(() => {
  outbox.length = 0;
});

afterAll(async () => {
  await prisma.user.deleteMany({
    where: { OR: [{ email: { startsWith: `test-${RUN_ID}-` } }, { id: { in: demoIds } }] },
  });
  await prisma.$disconnect();
});

async function register(name: string, displayName = name) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email: emailFor(name), password: PASSWORD, displayName });
  expect(res.status).toBe(201);
  return res.body.token as string;
}

/** E-posta arka planda gönderildiği için gelene kadar kısa bir süre bekler. */
async function nextMail(): Promise<Mail> {
  for (let i = 0; i < 100 && outbox.length === 0; i++) await new Promise((r) => setTimeout(r, 20));
  expect(outbox).toHaveLength(1);
  return outbox[0]!;
}

const tokenFrom = (mail: Mail) => mail.text.match(/sifre-sifirla#([\w-]+)/)![1]!;
const settle = () => new Promise((r) => setTimeout(r, 300));

describe('şifre sıfırlama', () => {
  it('özelliğin açık olduğunu bildirir', async () => {
    const res = await request(app).get('/api/auth/features');
    expect(res.body).toEqual({ passwordReset: true });
  });

  it('kayıtlı e-postaya tek kullanımlık bağlantı gönderir; yeni şifre tüm oturumları kapatır', async () => {
    const oldSession = await register('sifirla');

    const forgot = await request(app)
      .post('/api/auth/forgot')
      .send({ email: emailFor('sifirla').toUpperCase() });
    expect(forgot.status).toBe(200);
    const mail = await nextMail();
    expect(mail.to).toBe(emailFor('sifirla'));
    expect(mail.text).toContain('/sifre-sifirla#');
    // Veritabanında anahtarın kendisi değil, özeti durur.
    const token = tokenFrom(mail);
    expect(await prisma.passwordReset.count({ where: { tokenHash: token } })).toBe(0);

    const reset = await request(app)
      .post('/api/auth/reset')
      .send({ token, password: 'yepyeni-sifre-456' });
    expect(reset.status).toBe(200);
    expect(reset.body.user.email).toBe(emailFor('sifirla'));

    // Eski oturum kapanır, yeni token ve yeni şifre çalışır.
    const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
    expect((await request(app).get('/api/auth/me').set(auth(oldSession))).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set(auth(reset.body.token))).status).toBe(200);
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: emailFor('sifirla'), password: 'yepyeni-sifre-456' });
    expect(login.status).toBe(200);

    // Aynı bağlantı ikinci kez kullanılamaz.
    const again = await request(app)
      .post('/api/auth/reset')
      .send({ token, password: 'baska-sifre-789' });
    expect(again.status).toBe(400);
  });

  it('kayıtlı olmayan e-postada da aynı cevabı verir ama e-posta göndermez', async () => {
    const res = await request(app)
      .post('/api/auth/forgot')
      .send({ email: emailFor('yok') });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    await settle();
    expect(outbox).toHaveLength(0);
  });

  it('kısa sürede ikinci bağlantı göndermez; demo hesaplarına hiç göndermez', async () => {
    await register('tekrar');
    await request(app)
      .post('/api/auth/forgot')
      .send({ email: emailFor('tekrar') });
    await nextMail();
    outbox.length = 0;
    await request(app)
      .post('/api/auth/forgot')
      .send({ email: emailFor('tekrar') });
    await settle();
    expect(outbox).toHaveLength(0);

    const demo = await request(app).post('/api/auth/demo');
    demoIds.push(demo.body.user.id);
    await request(app).post('/api/auth/forgot').send({ email: demo.body.user.email });
    await settle();
    expect(outbox).toHaveLength(0);
  });

  it('süresi dolmuş ya da uydurma bağlantıyı reddeder', async () => {
    await register('sure');
    await request(app)
      .post('/api/auth/forgot')
      .send({ email: emailFor('sure') });
    const token = tokenFrom(await nextMail());
    await prisma.passwordReset.updateMany({
      where: { user: { email: emailFor('sure') } },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await request(app)
      .post('/api/auth/reset')
      .send({ token, password: 'yepyeni-sifre-456' });
    expect(expired.status).toBe(400);

    const fake = await request(app)
      .post('/api/auth/reset')
      .send({ token: 'x'.repeat(43), password: 'yepyeni-sifre-456' });
    expect(fake.status).toBe(400);
  });

  it('e-postadaki adı HTML olarak kaçışlar', async () => {
    await register('html', 'Ali <b>Veli</b>');
    await request(app)
      .post('/api/auth/forgot')
      .send({ email: emailFor('html') });
    const mail = await nextMail();
    expect(mail.html).toContain('Ali &lt;b&gt;Veli&lt;/b&gt;');
    expect(mail.html).not.toContain('<b>Veli</b>');
  });
});
