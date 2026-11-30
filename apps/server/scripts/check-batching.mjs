// Canlı sunucunun toplu güncelleme yapan sürümde olup olmadığını davranışından anlar:
// 20 oyuncu aynı anda katılınca eski sürüm sunucu ekranına ~20, yenisi birkaç görünüm gönderir.
//   node scripts/check-batching.mjs https://canli-quiz-api.onrender.com
import { io } from 'socket.io-client';

const URL = (process.argv[2] ?? 'http://localhost:4000').replace(/\/+$/, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const connect = (token) =>
  new Promise((resolve, reject) => {
    const s = io(URL, { auth: token ? { token } : {}, transports: ['websocket'], forceNew: true });
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });

const demo = await (await fetch(`${URL}/api/auth/demo`, { method: 'POST' })).json();
const auth = { Authorization: `Bearer ${demo.token}` };
const sockets = [];
try {
  const quizzes = await (await fetch(`${URL}/api/quizzes`, { headers: auth })).json();
  const host = await connect(demo.token);
  sockets.push(host);
  let hostViews = 0;
  host.on('host:view', () => hostViews++);
  const created = await host.emitWithAck('host:create', { quizId: quizzes[0].id });
  const pin = created.data.pin;
  await sleep(500);
  const before = hostViews;
  const players = await Promise.all(Array.from({ length: 20 }, () => connect()));
  sockets.push(...players);
  await Promise.all(
    players.map((p, i) => p.emitWithAck('player:join', { pin, nickname: `Kontrol${i}` })),
  );
  await sleep(1000);
  const count = hostViews - before;
  console.log(`20 katılımda sunucu ekranına giden görünüm: ${count}`);
  console.log(count < 10 ? 'YENİ SÜRÜM (toplu gönderim açık)' : 'ESKİ SÜRÜM');
  await host.emitWithAck('host:end', { pin });
} finally {
  for (const s of sockets) s.close();
  await fetch(`${URL}/api/auth/me`, {
    method: 'DELETE',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: '{}',
  });
}
