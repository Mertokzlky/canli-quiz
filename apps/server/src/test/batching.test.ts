import { randomUUID } from 'node:crypto';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io as connect, type Socket } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  AckResponse,
  ClientToServerEvents,
  HostView,
  PlayerView,
  ServerToClientEvents,
} from '@canli-quiz/shared';
import { createApp } from '../app';
import { prisma } from '../db';
import { createSocketServer } from '../socket';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const app = createApp();
const RUN_ID = randomUUID().slice(0, 8);
const PLAYERS = 30;
let httpServer: HttpServer;
let sockets: ReturnType<typeof createSocketServer>;
let url: string;
let token: string;
let quizId: string;
const clients: ClientSocket[] = [];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

function emit<T>(socket: ClientSocket, event: string, payload: unknown): Promise<AckResponse<T>> {
  return new Promise((resolve) =>
    (socket.emit as (e: string, p: unknown, cb: (r: AckResponse<T>) => void) => void)(
      event,
      payload,
      resolve,
    ),
  );
}

async function waitFor(check: () => boolean, label: string) {
  for (let i = 0; i < 300 && !check(); i++) await sleep(10);
  if (!check()) throw new Error(`beklenen olmadı: ${label}`);
}

beforeAll(async () => {
  httpServer = createServer(app);
  sockets = createSocketServer(httpServer, {
    batchIntervalMs: 200,
    limits: { joinsPerIp: 10_000, eventsPerSocket: 10_000 },
  });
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
    .send({
      title: 'Toplu güncelleme',
      questions: [
        {
          text: 'Soru?',
          timeLimitSec: 30,
          choices: [
            { text: 'A', isCorrect: true },
            { text: 'B', isCorrect: false },
          ],
        },
      ],
    });
  quizId = created.body.id;
});

afterAll(async () => {
  for (const c of clients) c.disconnect();
  sockets.games.shutdown();
  sockets.io.close();
  await prisma.user.deleteMany({ where: { email: { startsWith: `test-${RUN_ID}-` } } });
  await prisma.$disconnect();
});

describe('sık güncellemelerin toplu gönderilmesi', () => {
  it('kalabalık katılım ve aynı anda gelen cevaplarda sunucu ekranına az sayıda görünüm gider', async () => {
    const host = await client(token);
    const hostViews: HostView[] = [];
    host.on('host:view', (v) => hostViews.push(v));
    const created = await emit<{ pin: string }>(host, 'host:create', { quizId });
    const pin = (created as { data: { pin: string } }).data.pin;

    // 30 oyuncu aynı anda katılır.
    const players = await Promise.all(Array.from({ length: PLAYERS }, () => client()));
    const views = new Map<ClientSocket, PlayerView>();
    for (const p of players) p.on('player:view', (v) => views.set(p, v));
    const lobbyStart = hostViews.length;
    await Promise.all(
      players.map((p, i) => emit(p, 'player:join', { pin, nickname: `Oyuncu${i}` })),
    );
    await waitFor(() => hostViews.at(-1)?.players.length === PLAYERS, 'lobide herkes');
    const lobbyViews = hostViews.length - lobbyStart;
    // Her katılımda bir görünüm yerine birkaç toplu görünüm.
    expect(lobbyViews).toBeLessThan(PLAYERS / 3);
    // Herkesin ekranındaki oyuncu sayısı da sonunda doğru olur.
    await waitFor(
      () => players.every((p) => views.get(p)?.playerCount === PLAYERS),
      'oyuncu sayısı herkeste',
    );

    // Soru açılışı anında gider; herkes aynı anda cevaplar.
    await emit(host, 'host:start', { pin });
    await waitFor(() => players.every((p) => views.get(p)?.phase === 'QUESTION'), 'soru herkeste');
    const answerStart = hostViews.length;
    await Promise.all(
      players.map((p) => {
        const choice = views.get(p)!.question!.choices[0]!;
        return emit(p, 'player:answer', { pin, choiceId: choice.id });
      }),
    );
    await waitFor(() => hostViews.at(-1)?.phase === 'REVEAL', 'cevap açıklandı');
    // 30 cevapta en fazla birkaç ara görünüm + açıklama görünümü.
    expect(hostViews.length - answerStart).toBeLessThan(PLAYERS / 3);
    // Her oyuncu kendi sonucunu alır.
    await waitFor(() => players.every((p) => views.get(p)?.phase === 'REVEAL'), 'sonuç herkeste');
  });

  it('sakin bir anda gelen tek güncelleme beklemeden gider', async () => {
    const host = await client(token);
    const hostViews: HostView[] = [];
    host.on('host:view', (v) => hostViews.push(v));
    const created = await emit<{ pin: string }>(host, 'host:create', { quizId });
    const pin = (created as { data: { pin: string } }).data.pin;
    await sleep(300); // önceki gönderimin aralığı dolsun

    const player = await client();
    const started = Date.now();
    await emit(player, 'player:join', { pin, nickname: 'Tek' });
    await waitFor(() => hostViews.at(-1)?.players.length === 1, 'tek oyuncu');
    // Toplu gönderim aralığını (200 ms) beklemeden ulaşır.
    expect(Date.now() - started).toBeLessThan(150);
  });
});
