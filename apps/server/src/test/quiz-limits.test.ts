import { randomUUID } from 'node:crypto';
import express from 'express';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import {
  MAX_QUIZZES_PER_DEMO_USER,
  MAX_QUIZZES_PER_USER,
  PUBLIC_QUIZ_PROFANITY_MESSAGE,
  type AuthResponse,
  type QuizInput,
} from '@canli-quiz/shared';
import { createApp } from '../app';
import { prisma } from '../db';
import { createQuizCreationLimiter } from '../quizLimits';

const app = createApp();
const RUN_ID = randomUUID().slice(0, 8);
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const demoUserIds: string[] = [];

async function registerUser(name: string): Promise<AuthResponse> {
  const res = await request(app)
    .post('/api/auth/register')
    .send({
      email: `test-${RUN_ID}-${name}@example.com`,
      password: 'gizli-sifre-123',
      displayName: name,
    });
  expect(res.status).toBe(201);
  return res.body as AuthResponse;
}

async function openDemo(): Promise<AuthResponse> {
  const res = await request(app).post('/api/auth/demo');
  expect(res.status).toBe(201);
  demoUserIds.push(res.body.user.id);
  return res.body as AuthResponse;
}

const quiz = (overrides: Partial<QuizInput> = {}): QuizInput => ({
  title: 'Sınır testi',
  isPublic: false,
  questions: [
    {
      text: '2 + 2 kaçtır?',
      timeLimitSec: 20,
      choices: [
        { text: '4', isCorrect: true },
        { text: '5', isCorrect: false },
      ],
    },
  ],
  ...overrides,
});

/** Kullanıcıya doğrudan veritabanından boş kalıcı quizler ekler (sınırı doldurmak için). */
async function fillQuizzes(ownerId: string, count: number) {
  await prisma.quiz.createMany({
    data: Array.from({ length: count }, (_, i) => ({ title: `Dolgu ${i}`, ownerId })),
  });
}

afterAll(async () => {
  await prisma.user.deleteMany({
    where: {
      OR: [{ email: { startsWith: `test-${RUN_ID}-` } }, { id: { in: demoUserIds } }],
    },
  });
  await prisma.$disconnect();
});

describe('herkese açık quiz denetimi', () => {
  it('herkese açık quizde uygunsuz ifadeyi reddeder, gizli quizde karışmaz', async () => {
    const { token } = await registerUser('denetim');

    const bad = await request(app)
      .post('/api/quizzes')
      .set(auth(token))
      .send(quiz({ isPublic: true, title: 'S1KT1R quizi' }));
    expect(bad.status).toBe(400);
    expect(bad.body.fields).toEqual({ title: PUBLIC_QUIZ_PROFANITY_MESSAGE });

    const privateOne = await request(app)
      .post('/api/quizzes')
      .set(auth(token))
      .send(quiz({ isPublic: false, title: 'S1KT1R quizi' }));
    expect(privateOne.status).toBe(201);

    // Gizli quizi sonradan herkese açık yapmak da aynı denetimden geçer.
    const publish = await request(app)
      .put(`/api/quizzes/${privateOne.body.id}`)
      .set(auth(token))
      .send(quiz({ isPublic: true, title: 'S1KT1R quizi' }));
    expect(publish.status).toBe(400);

    const clean = await request(app)
      .post('/api/quizzes')
      .set(auth(token))
      .send(quiz({ isPublic: true, title: 'Işık ve Sıkıştırma' }));
    expect(clean.status).toBe(201);
  });

  it('demo hesabı quiz yayınlayamaz, gizli quiz oluşturabilir', async () => {
    const { token } = await openDemo();

    const publish = await request(app)
      .post('/api/quizzes')
      .set(auth(token))
      .send(quiz({ isPublic: true }));
    expect(publish.status).toBe(403);
    expect(publish.body.fields).toHaveProperty('isPublic');

    const privateOne = await request(app).post('/api/quizzes').set(auth(token)).send(quiz());
    expect(privateOne.status).toBe(201);

    const update = await request(app)
      .put(`/api/quizzes/${privateOne.body.id}`)
      .set(auth(token))
      .send(quiz({ isPublic: true }));
    expect(update.status).toBe(403);

    const publicList = await request(app).get('/api/quizzes/public');
    expect(publicList.body.map((q: { id: string }) => q.id)).not.toContain(privateOne.body.id);
  });
});

describe('quiz sayısı sınırı', () => {
  it('sınırdaki hesap yeni quiz açamaz ve kopyalayamaz; hızlı quiz etkilenmez', async () => {
    const { token, user } = await registerUser('kota');
    await fillQuizzes(user.id, MAX_QUIZZES_PER_USER);

    const create = await request(app).post('/api/quizzes').set(auth(token)).send(quiz());
    expect(create.status).toBe(403);
    expect(create.body.error).toContain(`En fazla ${MAX_QUIZZES_PER_USER} quiz`);

    const other = await registerUser('kaynak');
    const source = await request(app)
      .post('/api/quizzes')
      .set(auth(other.token))
      .send(quiz({ isPublic: true, title: 'Kopyalanacak' }));
    const copy = await request(app).post(`/api/quizzes/${source.body.id}/copy`).set(auth(token));
    expect(copy.status).toBe(403);

    // Hızlı quizler kalıcı sayılmaz; ama düzenlenip kalıcı yapılmak istenirse kotaya takılır.
    const quick = await request(app)
      .post('/api/bank/quick-quiz')
      .set(auth(token))
      .send({ categories: ['genel-kultur'], questionCount: 5 });
    expect(quick.status).toBe(201);
    const keep = await request(app)
      .put(`/api/quizzes/${quick.body.id}`)
      .set(auth(token))
      .send(quiz());
    expect(keep.status).toBe(403);

    // Bir quiz silinince yenisi açılabilir.
    const first = await prisma.quiz.findFirst({ where: { ownerId: user.id, origin: 'MANUAL' } });
    await request(app).delete(`/api/quizzes/${first!.id}`).set(auth(token));
    expect((await request(app).post('/api/quizzes').set(auth(token)).send(quiz())).status).toBe(
      201,
    );
  });

  it('demo hesabının sınırı daha düşüktür', async () => {
    const { token, user } = await openDemo();
    const existing = await prisma.quiz.count({ where: { ownerId: user.id, origin: 'MANUAL' } });
    await fillQuizzes(user.id, MAX_QUIZZES_PER_DEMO_USER - existing);

    const create = await request(app).post('/api/quizzes').set(auth(token)).send(quiz());
    expect(create.status).toBe(403);
    expect(create.body.error).toContain(`En fazla ${MAX_QUIZZES_PER_DEMO_USER} quiz`);
  });
});

describe('saatlik quiz oluşturma sınırı', () => {
  /** Gerçek sınırlayıcıyı küçük bir sayıyla, oturumu taklit eden küçük bir uygulamada dener. */
  function limitedApp(limit: number) {
    const mini = express();
    mini.use((req, _res, next) => {
      req.userId = req.header('x-kullanici') ?? undefined;
      next();
    });
    mini.post('/olustur', createQuizCreationLimiter(limit), (req, res) => {
      res.status(req.header('x-hata') ? 400 : 201).end();
    });
    return mini;
  }

  it('hesap başına sayar, başarısız istekleri saymaz', async () => {
    const mini = limitedApp(2);
    const send = (user: string, fail = false) => {
      const r = request(mini).post('/olustur').set('x-kullanici', user);
      return (fail ? r.set('x-hata', '1') : r).then((res) => res.status);
    };

    expect(await send('ayse', true)).toBe(400); // hatalı form hak yemez
    expect(await send('ayse')).toBe(201);
    expect(await send('ayse')).toBe(201);
    expect(await send('ayse')).toBe(429);
    // Başka bir hesap etkilenmez.
    expect(await send('mehmet')).toBe(201);
  });
});
