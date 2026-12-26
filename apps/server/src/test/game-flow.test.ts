import { randomUUID } from 'node:crypto';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type {
  AckResponse,
  ClientToServerEvents,
  HostView,
  PlayerView,
  QuizInput,
  ReactionCounts,
  ServerToClientEvents,
} from '@canli-quiz/shared';
import { createApp } from '../app';
import { prisma } from '../db';
import { createSocketServer } from '../socket';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const app = createApp();
const RUN_ID = randomUUID().slice(0, 8);
let httpServer: HttpServer;
let sockets: ReturnType<typeof createSocketServer>;
let url: string;
let token: string;
let quizId: string;
const clients: ClientSocket[] = [];

const quiz: QuizInput = {
  title: 'Soket Testi',
  isPublic: false,
  questions: [
    {
      text: '1 + 1 kaçtır?',
      timeLimitSec: 20,
      choices: [
        { text: '2', isCorrect: true },
        { text: '3', isCorrect: false },
      ],
    },
    {
      text: 'Türkiye kaç ildir?',
      timeLimitSec: 10,
      choices: [
        { text: '80', isCorrect: false },
        { text: '81', isCorrect: true },
      ],
    },
  ],
};

/** Yeni bir soket istemcisi açar ve bağlanmasını bekler. */
async function client(authToken?: string): Promise<ClientSocket> {
  const socket: ClientSocket = connect(url, {
    auth: authToken ? { token: authToken } : {},
    transports: ['websocket'],
    forceNew: true,
  });
  clients.push(socket);
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', reject);
  });
  return socket;
}

/** Bir olayı gönderip sunucunun cevabını (ack) bekler. */
function emit<T>(socket: ClientSocket, event: string, payload: unknown): Promise<AckResponse<T>> {
  return new Promise((resolve) =>
    (socket.emit as (e: string, p: unknown, cb: (r: AckResponse<T>) => void) => void)(
      event,
      payload,
      resolve,
    ),
  );
}

/** Koşulu sağlayan ilk görünüm mesajını bekler. */
function waitForView<T extends HostView | PlayerView>(
  socket: ClientSocket,
  event: 'host:view' | 'player:view',
  predicate: (view: T) => boolean,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`${event} beklenirken zaman aşımı`)), 3000);
    const listener = (view: T) => {
      if (!predicate(view)) return;
      clearTimeout(timeout);
      socket.off(event, listener as never);
      resolve(view);
    };
    socket.on(event, listener as never);
  });
}

beforeAll(async () => {
  httpServer = createServer(app);
  sockets = createSocketServer(httpServer, { hostGraceMs: 200, endedRetentionMs: 200 });
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;

  const reg = await request(app)
    .post('/api/auth/register')
    .send({
      email: `test-${RUN_ID}-host@example.com`,
      password: 'gizli-sifre-123',
      displayName: 'Sunucu',
    });
  token = reg.body.token;
  const created = await request(app)
    .post('/api/quizzes')
    .set('Authorization', `Bearer ${token}`)
    .send(quiz);
  quizId = created.body.id;
});

afterAll(async () => {
  for (const c of clients) c.disconnect();
  sockets.games.shutdown();
  sockets.io.close();
  await prisma.user.deleteMany({ where: { email: { startsWith: `test-${RUN_ID}-` } } });
  await prisma.$disconnect();
});

describe('canlı oyun akışı', () => {
  it('giriş yapmamış kullanıcı oyun açamaz', async () => {
    const anon = await client();
    const res = await emit(anon, 'host:create', { quizId });
    expect(res).toEqual({ ok: false, error: 'Oyun başlatmak için giriş yapmalısınız' });
  });

  it('şifresi değişen hesabın eski oturumuyla oyun açılamaz, yenisiyle açılır', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({
        email: `test-${RUN_ID}-sifre@example.com`,
        password: 'gizli-sifre-123',
        displayName: 'Şifreci',
      });
    const oldToken = reg.body.token as string;
    const own = await request(app)
      .post('/api/quizzes')
      .set('Authorization', `Bearer ${oldToken}`)
      .send(quiz);
    const changed = await request(app)
      .post('/api/auth/password')
      .set('Authorization', `Bearer ${oldToken}`)
      .send({ currentPassword: 'gizli-sifre-123', newPassword: 'yepyeni-sifre-456' });
    expect(changed.status).toBe(200);

    const stale = await client(oldToken);
    expect(await emit(stale, 'host:create', { quizId: own.body.id })).toEqual({
      ok: false,
      error: 'Oyun başlatmak için giriş yapmalısınız',
    });
    const fresh = await client(changed.body.token as string);
    const opened = await emit<{ pin: string }>(fresh, 'host:create', { quizId: own.body.id });
    expect(opened.ok).toBe(true);
    if (opened.ok) await emit(fresh, 'host:end', { pin: opened.data.pin });
  });

  it('olmayan PIN ve bozuk girdi anlaşılır hata döner', async () => {
    const anon = await client();
    expect(await emit(anon, 'player:join', { pin: '999999', nickname: 'Ali' })).toMatchObject({
      ok: false,
      error: 'Bu PIN ile bir oyun bulunamadı',
    });
    expect(await emit(anon, 'player:join', { pin: 'abc', nickname: 'Ali' })).toMatchObject({
      ok: false,
      error: 'Geçersiz PIN',
    });
  });

  it('baştan sona bir oyun oynanır, kopan oyuncu geri döner ve sonuçlar kaydedilir', async () => {
    const host = await client(token);
    const created = await emit<{ pin: string }>(host, 'host:create', { quizId });
    expect(created.ok).toBe(true);
    const pin = (created as { data: { pin: string } }).data.pin;
    expect(pin).toMatch(/^\d{6}$/);

    // İki oyuncu katılır
    const ayse = await client();
    const lobbyWithBoth = waitForView<HostView>(host, 'host:view', (v) => v.players.length === 2);
    const joinedAyse = await emit<{ playerId: string; reconnectToken: string }>(
      ayse,
      'player:join',
      {
        pin,
        nickname: 'Ayşe',
        avatar: { emoji: '🐼', color: 'emerald' },
      },
    );
    expect(joinedAyse.ok).toBe(true);
    const ayseToken = (joinedAyse as { data: { reconnectToken: string } }).data.reconnectToken;

    let mehmet = await client();
    await emit(mehmet, 'player:join', { pin, nickname: 'Mehmet' });
    const lobby = await lobbyWithBoth;
    expect(lobby.phase).toBe('LOBBY');
    // Seçilen avatar sunucu ekranına gider; seçmeyen (eski istemci) varsayılanı alır.
    expect(lobby.players.map((p) => [p.nickname, p.avatar])).toEqual([
      ['Ayşe', { emoji: '🐼', color: 'emerald' }],
      ['Mehmet', { emoji: '🦊', color: 'violet' }],
    ]);

    // Listede olmayan avatar reddedilir: herkesin ekranına keyfi içerik yazılamaz.
    const sneaky = await client();
    expect(
      await emit(sneaky, 'player:join', {
        pin,
        nickname: 'Sinsi',
        avatar: { emoji: 'KÜFÜR', color: 'red; background:url(x)' },
      }),
    ).toMatchObject({ ok: false });

    // Oyuncu oyunu başlatamaz
    expect(await emit(ayse, 'host:start', { pin })).toMatchObject({ ok: false });

    // 1. soru
    const ayseQuestion = waitForView<PlayerView>(
      ayse,
      'player:view',
      (v) => v.phase === 'QUESTION',
    );
    expect(await emit(host, 'host:start', { pin })).toEqual({ ok: true, data: undefined });
    const q1 = (await ayseQuestion).question!;
    expect(q1.text).toBe('1 + 1 kaçtır?');
    expect(JSON.stringify(q1)).not.toContain('isCorrect');

    // Ayşe'nin bağlantısı kopar ve katılırken aldığı token ile soru ortasında geri döner
    ayse.disconnect();
    const ayseBack = await client();
    const backView = waitForView<PlayerView>(ayseBack, 'player:view', () => true);
    expect(await emit(ayseBack, 'player:rejoin', { pin, reconnectToken: ayseToken })).toEqual({
      ok: true,
      data: undefined,
    });
    expect((await backView).phase).toBe('QUESTION');

    // Geri dönen oyuncu cevap verebilir, ikinci kez veremez
    const reveal = waitForView<HostView>(host, 'host:view', (v) => v.phase === 'REVEAL');
    expect(await emit(ayseBack, 'player:answer', { pin, choiceId: q1.choices[0]!.id })).toEqual({
      ok: true,
      data: undefined,
    });
    expect(
      await emit(ayseBack, 'player:answer', { pin, choiceId: q1.choices[0]!.id }),
    ).toMatchObject({ ok: false, error: 'Bu soruya zaten cevap verdiniz' });
    await emit(mehmet, 'player:answer', { pin, choiceId: q1.choices[1]!.id });
    const revealView = await reveal;
    expect(revealView.reveal?.correctChoiceId).toBe(q1.choices[0]!.id);

    // Sıralama ve 2. soru
    await emit(host, 'host:next', { pin });
    const q2View = waitForView<PlayerView>(mehmet, 'player:view', (v) => v.phase === 'QUESTION');
    await emit(host, 'host:next', { pin });
    const q2 = (await q2View).question!;
    expect(q2.index).toBe(1);

    // Mehmet sayfayı yeniler gibi bağlantısını koparır; Ayşe cevaplayınca soru kapanır
    mehmet.disconnect();
    mehmet = await client();
    const ended = waitForView<HostView>(host, 'host:view', (v) => v.phase === 'ENDED');
    await emit(ayseBack, 'player:answer', { pin, choiceId: q2.choices[1]!.id });
    await emit(host, 'host:next', { pin });
    const final = await ended;
    expect(final.leaderboard.map((e) => [e.nickname, e.rank])).toEqual([
      ['Ayşe', 1],
      ['Mehmet', 2],
    ]);

    // Sonuçlar veritabanına yazıldı
    await expect
      .poll(
        () => prisma.gameSession.findFirst({ where: { pin, quizId }, include: { results: true } }),
        { timeout: 5000 },
      )
      .toMatchObject({ status: 'FINISHED', results: expect.arrayContaining([expect.anything()]) });
    const session = await prisma.gameSession.findFirst({
      where: { pin, quizId },
      include: { results: { orderBy: { rank: 'asc' } } },
    });
    expect(session?.results.map((r) => [r.nickname, r.correctCount])).toEqual([
      ['Ayşe', 2],
      ['Mehmet', 0],
    ]);
  });

  it('sunucu ekranı ayrılıp dönmezse oyuncular bilgilendirilir ve oyun kapanır', async () => {
    const host = await client(token);
    const created = await emit<{ pin: string }>(host, 'host:create', { quizId });
    const pin = (created as { data: { pin: string } }).data.pin;

    const player = await client();
    await emit(player, 'player:join', { pin, nickname: 'Zeynep' });
    const closed = new Promise((resolve) => player.once('game:closed', resolve));
    host.disconnect();

    expect(await closed).toMatchObject({ reason: 'host-left' });
    expect(await emit(player, 'player:join', { pin, nickname: 'Zeynep' })).toMatchObject({
      ok: false,
      error: 'Bu PIN ile bir oyun bulunamadı',
    });
  });

  it('oyun sırasında sunucu ekranı dönmezse oyun bitirilir ve sonuçlar geçmişe kaydedilir', async () => {
    const host = await client(token);
    const created = await emit<{ pin: string }>(host, 'host:create', { quizId });
    const pin = (created as { data: { pin: string } }).data.pin;

    const player = await client();
    await emit(player, 'player:join', { pin, nickname: 'Kerem' });
    await emit(host, 'host:start', { pin });
    await emit(player, 'player:answer', { pin, choiceId: 'yanlis-id' });

    const ended = waitForView<PlayerView>(player, 'player:view', (v) => v.phase === 'ENDED');
    host.disconnect();
    const view = await ended;
    expect(view.me).toMatchObject({ nickname: 'Kerem', rank: 1 });

    // Sonuçlar arka planda yazılır; kısa bir süre beklenir.
    const auth = { Authorization: `Bearer ${token}` };
    let saved = false;
    for (let i = 0; i < 40 && !saved; i++) {
      const list = await request(app).get('/api/games').set(auth);
      saved = list.body.some(
        (g: { winner: { nickname: string } | null }) => g.winner?.nickname === 'Kerem',
      );
      if (!saved) await new Promise((r) => setTimeout(r, 100));
    }
    expect(saved).toBe(true);
  });

  it('lobiden çıkarılan oyuncu bilgilendirilir, biten oyun geçmişte istatistikleriyle görünür ve quiz silinince kaybolmaz', async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const ownQuiz = await request(app)
      .post('/api/quizzes')
      .set(auth)
      .send({ ...quiz, title: 'Geçmiş Testi' });
    const historyQuizId = ownQuiz.body.id as string;

    const host = await client(token);
    const created = await emit<{ pin: string }>(host, 'host:create', { quizId: historyQuizId });
    const pin = (created as { data: { pin: string } }).data.pin;

    // Uygunsuz isimli oyuncu çıkarılır
    const rude = await client();
    const rudeJoin = await emit<{ playerId: string }>(rude, 'player:join', {
      pin,
      nickname: 'Kaba',
    });
    const rudeId = (rudeJoin as { data: { playerId: string } }).data.playerId;
    const kickedNotice = new Promise((resolve) => rude.once('game:closed', resolve));

    // Oyuncu başkasını çıkaramaz, sunucu çıkarabilir
    const player = await client();
    await emit(player, 'player:join', { pin, nickname: 'Deniz' });
    expect(await emit(player, 'host:kick', { pin, playerId: rudeId })).toMatchObject({ ok: false });
    expect(await emit(host, 'host:kick', { pin, playerId: rudeId })).toEqual({
      ok: true,
      data: undefined,
    });
    expect(await kickedNotice).toMatchObject({ reason: 'kicked' });

    // Çıkarılan oyuncunun soketi artık cevap veremez
    const q1View = waitForView<PlayerView>(player, 'player:view', (v) => v.phase === 'QUESTION');
    await emit(host, 'host:start', { pin });
    const q1 = (await q1View).question!;
    expect(await emit(rude, 'player:answer', { pin, choiceId: q1.choices[0]!.id })).toMatchObject({
      ok: false,
    });

    // Deniz 1. soruyu doğru bilir, oyun erken bitirilir
    const revealed = waitForView<HostView>(host, 'host:view', (v) => v.phase === 'REVEAL');
    await emit(player, 'player:answer', { pin, choiceId: q1.choices[0]!.id });
    await revealed;
    const ended = waitForView<HostView>(host, 'host:view', (v) => v.phase === 'ENDED');
    await emit(host, 'host:end', { pin });
    await ended;

    // Geçmiş listesinde görünür (kayıt asenkron olduğu için kısa süre beklenir)
    let gameId = '';
    await expect
      .poll(
        async () => {
          const list = await request(app).get('/api/games').set(auth);
          const found = list.body.find(
            (g: { quizTitle: string }) => g.quizTitle === 'Geçmiş Testi',
          );
          gameId = found?.id ?? '';
          return found;
        },
        { timeout: 10_000 },
      )
      .toMatchObject({
        quizId: historyQuizId,
        playerCount: 1,
        questionCount: 2,
        playedQuestionCount: 1,
        accuracy: 1,
        winner: { nickname: 'Deniz' },
      });

    const detail = await request(app).get(`/api/games/${gameId}`).set(auth);
    expect(detail.body.questionStats).toEqual([
      expect.objectContaining({
        text: '1 + 1 kaçtır?',
        correctChoice: '2',
        playerCount: 1,
        answered: 1,
        correct: 1,
      }),
    ]);
    expect(detail.body.results).toEqual([
      { rank: 1, nickname: 'Deniz', score: expect.any(Number), correctCount: 1 },
    ]);

    // Başka bir kullanıcı bu geçmişi göremez ve silemez
    const otherReg = await request(app)
      .post('/api/auth/register')
      .send({
        email: `test-${RUN_ID}-merakli@example.com`,
        password: 'gizli-sifre-123',
        displayName: 'Meraklı',
      });
    const other = { Authorization: `Bearer ${otherReg.body.token}` };
    expect((await request(app).get(`/api/games/${gameId}`).set(other)).status).toBe(404);
    expect((await request(app).delete(`/api/games/${gameId}`).set(other)).status).toBe(404);

    // Quiz silinse de geçmiş kalır, sadece quiz bağlantısı kopar
    await request(app).delete(`/api/quizzes/${historyQuizId}`).set(auth);
    const afterDelete = await request(app).get(`/api/games/${gameId}`).set(auth);
    expect(afterDelete.status).toBe(200);
    expect(afterDelete.body).toMatchObject({ quizId: null, quizTitle: 'Geçmiş Testi' });

    // Sahibi silebilir
    expect((await request(app).delete(`/api/games/${gameId}`).set(auth)).status).toBe(204);
    expect((await request(app).get(`/api/games/${gameId}`).set(auth)).status).toBe(404);
  });

  it('sayfayı yenileyen sunucu ekranı oyununa geri döner', async () => {
    const host = await client(token);
    const created = await emit<{ pin: string }>(host, 'host:create', { quizId });
    const pin = (created as { data: { pin: string } }).data.pin;
    host.disconnect();

    const hostBack = await client(token);
    const view = waitForView<HostView>(hostBack, 'host:view', () => true);
    expect(await emit(hostBack, 'host:rejoin', { pin })).toEqual({ ok: true, data: undefined });
    expect((await view).pin).toBe(pin);

    // Başka bir kullanıcı bu oyunu devralamaz
    const intruderReg = await request(app)
      .post('/api/auth/register')
      .send({
        email: `test-${RUN_ID}-intruder@example.com`,
        password: 'gizli-sifre-123',
        displayName: 'Başkası',
      });
    const intruder = await client(intruderReg.body.token);
    expect(await emit(intruder, 'host:rejoin', { pin })).toMatchObject({
      ok: false,
      error: 'Bu oyunun sunucusu değilsiniz',
    });
  });

  it('aynı bağlantı aynı oyuna ikinci kez katılıp lobiyi dolduramaz', async () => {
    const host = await client(token);
    const created = await emit<{ pin: string }>(host, 'host:create', { quizId });
    const pin = (created as { data: { pin: string } }).data.pin;

    const player = await client();
    expect(await emit(player, 'player:join', { pin, nickname: 'Ayşe' })).toMatchObject({
      ok: true,
    });
    expect(await emit(player, 'player:join', { pin, nickname: 'Sahte' })).toEqual({
      ok: false,
      error: 'Bu oyuna zaten katıldınız',
    });

    const other = await client();
    const lobby = waitForView<HostView>(host, 'host:view', (v) => v.players.length === 2);
    expect(await emit(other, 'player:join', { pin, nickname: 'Mehmet' })).toMatchObject({
      ok: true,
    });
    expect((await lobby).players.map((p) => p.nickname)).toEqual(['Ayşe', 'Mehmet']);
  });

  it('tepkiler soru dışında, sınırlı ve toplu olarak sunucu ekranına gider', async () => {
    const host = await client(token);
    const created = await emit<{ pin: string }>(host, 'host:create', { quizId });
    const pin = (created as { data: { pin: string } }).data.pin;
    const player = await client();
    await emit(player, 'player:join', { pin, nickname: 'Ayşe' });
    const react = (emoji: string, from = player) => emit(from, 'player:react', { pin, emoji });

    const received: ReactionCounts[] = [];
    host.on('host:reactions', (counts) => received.push(counts));

    expect(await react('👏')).toEqual({ ok: false, error: 'Şu an tepki gönderilemez' });
    await emit(host, 'host:start', { pin });
    expect(await react('👏')).toEqual({ ok: false, error: 'Şu an tepki gönderilemez' });
    await emit(host, 'host:next', { pin });

    // Listede olmayan bir içerik ekrana gönderilemez; oyunda olmayan biri de gönderemez.
    expect(await react('merhaba')).toEqual({ ok: false, error: 'Geçersiz tepki' });
    expect(await react('👏', await client())).toMatchObject({ ok: false });

    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => react(i % 2 ? '😂' : '👏')),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(15);
    await vi.waitFor(() => {
      const total = (e: '👏' | '😂') => received.reduce((sum, c) => sum + (c[e] ?? 0), 0);
      expect(total('👏') + total('😂')).toBe(15);
    });
    expect(received.length).toBeLessThanOrEqual(2);
    await emit(host, 'host:end', { pin });
  });

  it('botları sadece oyunun sunucusu ekler; botlar oyun geçmişine yazılmaz', async () => {
    const host = await client(token);
    const created = await emit<{ pin: string }>(host, 'host:create', { quizId });
    const pin = (created as { data: { pin: string } }).data.pin;
    const player = await client();
    await emit(player, 'player:join', { pin, nickname: 'Tek Oyuncu' });

    expect(await emit(player, 'host:bots', { pin, count: 5 })).toMatchObject({ ok: false });
    expect(await emit(host, 'host:bots', { pin, count: 11 })).toMatchObject({ ok: false });
    const lobby = waitForView<HostView>(host, 'host:view', (v) => v.players.length === 6);
    expect(await emit(host, 'host:bots', { pin, count: 5 })).toMatchObject({ ok: true });
    expect((await lobby).players.filter((p) => p.isBot)).toHaveLength(5);

    await emit(host, 'host:start', { pin });
    await emit(host, 'host:next', { pin });
    await emit(host, 'host:end', { pin });
    await vi.waitFor(async () => {
      const saved = await prisma.gameSession.findFirst({
        where: { pin },
        include: { results: true },
      });
      expect(saved?.results.map((r) => [r.nickname, r.rank])).toEqual([['Tek Oyuncu', 1]]);
      expect(saved?.questionStats).toMatchObject([{ playerCount: 1 }]);
    });
  });

  it('oyun ayarlarını sadece sunucu değiştirir; yeni oyun seçilen ayarlarla açılır', async () => {
    const settings = { shuffleQuestions: false, shuffleChoices: true, autoAdvance: false };
    const host = await client(token);
    const first = waitForView<HostView>(host, 'host:view', (v) => v.phase === 'LOBBY');
    const created = await emit<{ pin: string }>(host, 'host:create', { quizId, settings });
    const pin = (created as { data: { pin: string } }).data.pin;
    expect((await first).settings).toEqual(settings);

    const player = await client();
    await emit(player, 'player:join', { pin, nickname: 'Meraklı' });
    const auto = { ...settings, autoAdvance: true };
    expect(await emit(player, 'host:settings', { pin, settings: auto })).toMatchObject({
      ok: false,
    });
    expect(await emit(host, 'host:settings', { pin, settings: { autoAdvance: 1 } })).toMatchObject({
      ok: false,
    });
    const changed = waitForView<HostView>(host, 'host:view', (v) => v.settings.autoAdvance);
    expect(await emit(host, 'host:settings', { pin, settings: auto })).toMatchObject({ ok: true });
    await changed;
    await emit(host, 'host:end', { pin });
  });

  it('oyun kendiliğinden ilerlediği anda gelen "Devam" isteği ekran atlatmaz', async () => {
    const host = await client(token);
    const created = await emit<{ pin: string }>(host, 'host:create', { quizId });
    const pin = (created as { data: { pin: string } }).data.pin;
    const player = await client();
    await emit(player, 'player:join', { pin, nickname: 'Hızlı' });
    await emit(host, 'host:start', { pin });

    const views: string[] = [];
    host.on('host:view', (v) => views.push(v.phase));
    await emit(host, 'host:next', { pin, phase: 'QUESTION' });
    // Ekranda hâlâ soru varken ikinci kez basılmış: cevap ekranı atlanmamalı.
    expect(await emit(host, 'host:next', { pin, phase: 'QUESTION' })).toMatchObject({ ok: true });
    expect(views).toEqual(['REVEAL']);
    await emit(host, 'host:next', { pin, phase: 'REVEAL' });
    expect(views).toEqual(['REVEAL', 'LEADERBOARD']);
    await emit(host, 'host:end', { pin });
    await vi.waitFor(async () =>
      expect(await prisma.gameSession.count({ where: { pin } })).toBe(1),
    );
  });

  it('istatistik toplamları oyun geçmişiyle tutarlıdır ve sadece kendi oyunlarını sayar', async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const [stats, list] = await Promise.all([
      request(app).get('/api/games/stats').set(auth),
      request(app).get('/api/games').set(auth),
    ]);
    expect(stats.status).toBe(200);
    expect(stats.body.gameCount).toBe(list.body.length);
    expect(stats.body.gameCount).toBeGreaterThan(0);
    expect(stats.body.playerCount).toBe(
      list.body.reduce((sum: number, g: { playerCount: number }) => sum + g.playerCount, 0),
    );

    const other = await request(app)
      .post('/api/auth/register')
      .send({
        email: `test-${RUN_ID}-istatistik@example.com`,
        password: 'gizli-sifre-123',
        displayName: 'Yeni',
      });
    const empty = await request(app)
      .get('/api/games/stats')
      .set({ Authorization: `Bearer ${other.body.token}` });
    expect(empty.body).toEqual({ gameCount: 0, playerCount: 0 });
  });
});
