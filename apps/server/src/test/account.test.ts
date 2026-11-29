import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuthResponse, QuizDetail, QuizInput, QuizSummary } from '@canli-quiz/shared';
import { createApp } from '../app';
import { prisma } from '../db';
import { DEMO_CONTENT_EMAIL, deleteExpiredDemoUsers } from '../demo';

const app = createApp();
const RUN_ID = randomUUID().slice(0, 8);
const emailFor = (name: string) => `test-${RUN_ID}-${name}@example.com`;
const PASSWORD = 'gizli-sifre-123';
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Testlerin açtığı demo hesapları (sonda silinir). */
const demoUserIds: string[] = [];
/** Demo içerik hesabı bu testte oluşturulduysa sonda silinir (CI veritabanında seed yok). */
let createdContentOwnerId: string | null = null;

async function registerUser(name: string): Promise<AuthResponse> {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email: emailFor(name), password: PASSWORD, displayName: name });
  expect(res.status).toBe(201);
  return res.body as AuthResponse;
}

async function openDemo(): Promise<AuthResponse> {
  const res = await request(app).post('/api/auth/demo');
  expect(res.status).toBe(201);
  demoUserIds.push(res.body.user.id);
  return res.body as AuthResponse;
}

const quizInput = (questions: QuizInput['questions']): QuizInput => ({
  title: 'Hesap testi',
  isPublic: false,
  questions,
});

beforeAll(async () => {
  const owner = await prisma.user.findUnique({ where: { email: DEMO_CONTENT_EMAIL } });
  if (owner && (await prisma.quiz.count({ where: { ownerId: owner.id } })) > 0) return;
  const created = await prisma.user.create({
    data: {
      email: DEMO_CONTENT_EMAIL,
      displayName: 'Canlı Quiz',
      passwordHash: 'test',
      quizzes: {
        create: {
          title: 'Demo içerik',
          isPublic: true,
          questions: {
            create: {
              order: 0,
              text: 'Dünya yuvarlaktır.',
              timeLimitSec: 10,
              doublePoints: true,
              choices: {
                create: [
                  { order: 0, text: 'Doğru', isCorrect: true },
                  { order: 1, text: 'Yanlış', isCorrect: false },
                ],
              },
            },
          },
        },
      },
    },
  });
  createdContentOwnerId = created.id;
});

afterAll(async () => {
  await prisma.user.deleteMany({
    where: {
      OR: [
        { email: { startsWith: `test-${RUN_ID}-` } },
        { id: { in: demoUserIds } },
        ...(createdContentOwnerId ? [{ id: createdContentOwnerId }] : []),
      ],
    },
  });
  await prisma.$disconnect();
});

describe('çift puanlı soru', () => {
  it('kaydedilir ve geri okunur; gönderilmezse normal puan sayılır', async () => {
    const { token } = await registerUser('cift');
    const created = await request(app)
      .post('/api/quizzes')
      .set(auth(token))
      .send(
        quizInput([
          {
            text: 'Final sorusu',
            timeLimitSec: 20,
            doublePoints: true,
            choices: [
              { text: 'Doğru', isCorrect: true },
              { text: 'Yanlış', isCorrect: false },
            ],
          },
          {
            text: 'Normal soru',
            timeLimitSec: 20,
            choices: [
              { text: 'A', isCorrect: true },
              { text: 'B', isCorrect: false },
            ],
          },
        ]),
      );
    expect(created.status).toBe(201);

    const detail = await request(app).get(`/api/quizzes/${created.body.id}`).set(auth(token));
    const questions = (detail.body as QuizDetail).questions;
    expect(questions.map((q) => q.doublePoints)).toEqual([true, false]);
  });
});

describe('hesap ayarları', () => {
  it('görünen adı değiştirir, uygunsuz adı reddeder', async () => {
    const { token } = await registerUser('adim');

    const ok = await request(app)
      .patch('/api/auth/me')
      .set(auth(token))
      .send({ displayName: '  Yeni   Adım ' });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ displayName: 'Yeni Adım', isDemo: false });

    const bad = await request(app)
      .patch('/api/auth/me')
      .set(auth(token))
      .send({ displayName: 'Orospu' });
    expect(bad.status).toBe(400);
    expect(bad.body.fields.displayName).toBeTypeOf('string');
  });

  it('şifre değişince eski oturumlar kapanır, yeni token ve yeni şifre çalışır', async () => {
    const { token: oldToken } = await registerUser('sifre');
    const otherDevice = (
      await request(app)
        .post('/api/auth/login')
        .send({ email: emailFor('sifre'), password: PASSWORD })
    ).body.token as string;

    // Yanlış mevcut şifre 401 değil 400 döner (401 istemcide oturumu kapatırdı).
    const wrong = await request(app)
      .post('/api/auth/password')
      .set(auth(oldToken))
      .send({ currentPassword: 'yanlis-sifre', newPassword: 'yepyeni-sifre-456' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.fields).toEqual({ currentPassword: 'Mevcut şifre hatalı' });

    const same = await request(app)
      .post('/api/auth/password')
      .set(auth(oldToken))
      .send({ currentPassword: PASSWORD, newPassword: PASSWORD });
    expect(same.status).toBe(400);

    const changed = await request(app)
      .post('/api/auth/password')
      .set(auth(oldToken))
      .send({ currentPassword: PASSWORD, newPassword: 'yepyeni-sifre-456' });
    expect(changed.status).toBe(200);
    const newToken = changed.body.token as string;

    for (const stale of [oldToken, otherDevice]) {
      expect((await request(app).get('/api/auth/me').set(auth(stale))).status).toBe(401);
    }
    expect((await request(app).get('/api/auth/me').set(auth(newToken))).status).toBe(200);

    const oldLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: emailFor('sifre'), password: PASSWORD });
    expect(oldLogin.status).toBe(401);
    const newLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: emailFor('sifre'), password: 'yepyeni-sifre-456' });
    expect(newLogin.status).toBe(200);
  });

  it('hesabı şifre doğrulamasıyla, quizleriyle birlikte siler', async () => {
    const { token, user } = await registerUser('silinecek');
    await request(app)
      .post('/api/quizzes')
      .set(auth(token))
      .send(
        quizInput([
          {
            text: 'Soru',
            timeLimitSec: 20,
            choices: [
              { text: 'A', isCorrect: true },
              { text: 'B', isCorrect: false },
            ],
          },
        ]),
      );

    const wrong = await request(app)
      .delete('/api/auth/me')
      .set(auth(token))
      .send({ password: 'yanlis-sifre' });
    expect(wrong.status).toBe(400);
    const missing = await request(app).delete('/api/auth/me').set(auth(token)).send({});
    expect(missing.status).toBe(400);

    const deleted = await request(app)
      .delete('/api/auth/me')
      .set(auth(token))
      .send({ password: PASSWORD });
    expect(deleted.status).toBe(204);

    expect((await request(app).get('/api/auth/me').set(auth(token))).status).toBe(401);
    expect(await prisma.user.findUnique({ where: { id: user.id } })).toBeNull();
    expect(await prisma.quiz.count({ where: { ownerId: user.id } })).toBe(0);
  });
});

describe('demo olarak dene', () => {
  it('hazır quizlerin kopyalarıyla geçici bir hesap açar', async () => {
    const { token, user } = await openDemo();
    expect(user).toMatchObject({ displayName: 'Misafir', isDemo: true });

    const sources = await prisma.quiz.findMany({
      where: { owner: { email: DEMO_CONTENT_EMAIL } },
      select: { title: true },
    });
    const mine = await request(app).get('/api/quizzes').set(auth(token));
    expect(mine.status).toBe(200);
    const quizzes = mine.body as QuizSummary[];
    expect(quizzes.map((q) => q.title).sort()).toEqual(sources.map((q) => q.title).sort());
    // Kopyalar ziyaretçinin kendisine ait ve gizli: düzenleyebilir, başkası göremez.
    expect(quizzes.every((q) => q.isOwner && !q.isPublic)).toBe(true);

    // Kopyayı silmek asıl demo quizlere dokunmaz.
    await request(app).delete(`/api/quizzes/${quizzes[0]!.id}`).set(auth(token));
    expect(await prisma.quiz.count({ where: { owner: { email: DEMO_CONTENT_EMAIL } } })).toBe(
      sources.length,
    );
  });

  it('her ziyaretçiye ayrı hesap açar; kopyalar çift puan bilgisini korur', async () => {
    const a = await openDemo();
    const b = await openDemo();
    expect(a.user.id).not.toBe(b.user.id);

    const doubled = await prisma.question.count({
      where: { quiz: { ownerId: a.user.id }, doublePoints: true },
    });
    const sourceDoubled = await prisma.question.count({
      where: { quiz: { owner: { email: DEMO_CONTENT_EMAIL } }, doublePoints: true },
    });
    expect(doubled).toBe(sourceDoubled);
  });

  it('demo hesabında şifre değişmez, hesap şifresiz silinebilir', async () => {
    const { token, user } = await openDemo();
    const password = await request(app)
      .post('/api/auth/password')
      .set(auth(token))
      .send({ currentPassword: 'herhangi', newPassword: 'yepyeni-sifre-456' });
    expect(password.status).toBe(403);

    const deleted = await request(app).delete('/api/auth/me').set(auth(token)).send({});
    expect(deleted.status).toBe(204);
    expect(await prisma.user.findUnique({ where: { id: user.id } })).toBeNull();
  });

  it('süresi dolan demo hesaplarını siler, yenilere ve normal hesaplara dokunmaz', async () => {
    const old = await openDemo();
    const fresh = await openDemo();
    const normal = await registerUser('normal');
    const dayAgo = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await prisma.user.updateMany({
      where: { id: { in: [old.user.id, normal.user.id] } },
      data: { createdAt: dayAgo },
    });

    await deleteExpiredDemoUsers();

    expect(await prisma.user.findUnique({ where: { id: old.user.id } })).toBeNull();
    expect(await prisma.quiz.count({ where: { ownerId: old.user.id } })).toBe(0);
    expect(await prisma.user.findUnique({ where: { id: fresh.user.id } })).not.toBeNull();
    expect(await prisma.user.findUnique({ where: { id: normal.user.id } })).not.toBeNull();
  });
});
