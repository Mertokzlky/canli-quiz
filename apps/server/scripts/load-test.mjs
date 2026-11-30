// Yük testi: sanal oyuncularla gerçek bir oyun oynar ve gecikmeleri ölçer.
//
//   node scripts/load-test.mjs --url http://localhost:4000 --players 50,100 --questions 3
//
// Her tur için geçici bir demo hesabıyla oyun açılır, oyuncular katılır, sorular oynanır ve
// sonunda demo hesabı silinir. Oyuncular aynı bilgisayardan katıldığı için sunucunun IP başına
// katılma sınırına (dakikada 120) takılmamak adına katılımlar --join-rate ile yayılır.
import { performance } from 'node:perf_hooks';
import { io } from 'socket.io-client';

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .map((arg, i, all) => (arg.startsWith('--') ? [arg.slice(2), all[i + 1]] : null))
    .filter(Boolean),
);
const URL = (args.url ?? 'http://localhost:4000').replace(/\/+$/, '');
const TIERS = String(args.players ?? '50')
  .split(',')
  .map(Number);
const QUESTIONS = Number(args.questions ?? 3);
const JOIN_RATE = Number(args['join-rate'] ?? 100); // dakikada katılım
const TIMEOUT = 60_000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => performance.now();

function stats(values) {
  if (values.length === 0) return { n: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const at = (p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
  return {
    n: sorted.length,
    p50: Math.round(at(50)),
    p95: Math.round(at(95)),
    max: Math.round(sorted.at(-1)),
  };
}

function connect(token) {
  return new Promise((resolve, reject) => {
    const socket = io(URL, {
      auth: token ? { token } : {},
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

const emit = (socket, event, payload) => socket.timeout(15_000).emitWithAck(event, payload);

/** Koşul sağlanana kadar bekler; süre dolarsa hata verir. */
async function waitUntil(check, label) {
  const start = now();
  while (!check()) {
    if (now() - start > TIMEOUT) throw new Error(`zaman aşımı: ${label}`);
    await sleep(10);
  }
}

async function api(path, init = {}) {
  const res = await fetch(`${URL}${path}`, init);
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw new Error(`${path} → ${res.status} ${JSON.stringify(body)}`);
  return body;
}

async function runTier(token, quizId, playerCount) {
  const errors = [];
  const host = await connect(token);
  let hostView = null;
  host.on('host:view', (v) => (hostView = v));
  const created = await emit(host, 'host:create', { quizId });
  if (!created.ok) throw new Error(`oyun açılamadı: ${created.error}`);
  const pin = created.data.pin;

  // ---- Katılım ----
  const players = [];
  const joinMs = [];
  const gap = 60_000 / JOIN_RATE;
  for (let i = 0; i < playerCount; i++) {
    const started = now();
    const socket = await connect();
    const player = { socket, view: null, received: new Map() };
    socket.on('player:view', (view) => {
      player.view = view;
      const key = `${view.phase}:${view.question?.index ?? -1}`;
      if (!player.received.has(key)) player.received.set(key, now());
    });
    const res = await emit(socket, 'player:join', {
      pin,
      nickname: `Bot${String(i + 1).padStart(3, '0')}`,
    });
    if (res.ok) {
      joinMs.push(now() - started);
      players.push(player);
    } else {
      errors.push(`katılma: ${res.error}`);
      socket.close();
    }
    const wait = started + gap - now();
    if (wait > 0) await sleep(wait);
  }
  await waitUntil(() => hostView?.players.length === players.length, 'lobide herkes');

  // ---- Sorular ----
  const questionMs = []; // sorunun her oyuncunun ekranına ulaşma süresi
  const answerMs = []; // cevabın sunucuda işlenip onaylanma süresi
  const allAnsweredMs = []; // ilk soru gönderiminden sunucunun herkesin cevabını görmesine
  const revealMs = []; // son cevabın gönderilmesinden sonucun her oyuncuya ulaşmasına

  let action = 'host:start';
  for (let q = 0; q < QUESTIONS; q++) {
    const sent = now();
    const res = await emit(host, action, { pin });
    if (!res.ok) throw new Error(`${action}: ${res.error}`);
    const key = `QUESTION:${q}`;
    await waitUntil(() => players.every((p) => p.received.has(key)), `soru ${q + 1} herkese`);
    for (const p of players) questionMs.push(p.received.get(key) - sent);

    // Herkes aynı anda cevaplar (en kötü durum).
    let lastSent = 0;
    await Promise.all(
      players.map(async (p) => {
        const choices = p.view.question.choices;
        const choice = choices[Math.floor(Math.random() * choices.length)];
        const t = now();
        lastSent = Math.max(lastSent, t);
        const ack = await emit(p.socket, 'player:answer', { pin, choiceId: choice.id });
        const done = now();
        if (ack.ok) answerMs.push(done - t);
        else errors.push(`cevap: ${ack.error}`);
      }),
    );
    await waitUntil(() => hostView?.phase === 'REVEAL', `soru ${q + 1} açıklama`);
    allAnsweredMs.push(now() - sent);
    const revealKey = `REVEAL:${q}`;
    await waitUntil(() => players.every((p) => p.received.has(revealKey)), 'sonuç herkese');
    for (const p of players) revealMs.push(p.received.get(revealKey) - lastSent);

    if (q < QUESTIONS - 1 && q < hostView.question.total - 1) {
      await emit(host, 'host:next', { pin }); // sıralama ekranı
      action = 'host:next';
    } else break;
  }

  await emit(host, 'host:end', { pin });
  for (const p of players) p.socket.close();
  host.close();
  return {
    players: players.length,
    join: stats(joinMs),
    question: stats(questionMs),
    answer: stats(answerMs),
    allAnswered: stats(allAnsweredMs),
    reveal: stats(revealMs),
    errors,
  };
}

const health = await api('/health');
console.log(`Sunucu: ${URL} (çalışma süresi ${Math.round(health.uptime)} sn)`);
const demo = await api('/api/auth/demo', { method: 'POST' });
const auth = { Authorization: `Bearer ${demo.token}` };
try {
  const quizzes = await api('/api/quizzes', { headers: auth });
  const quiz = quizzes.reduce((a, b) => (b.questionCount > a.questionCount ? b : a));
  const results = [];
  for (const count of TIERS) {
    console.log(`\n▶ ${count} oyuncu (${quiz.title}, ${QUESTIONS} soru)…`);
    const result = await runTier(demo.token, quiz.id, count);
    results.push(result);
    console.log(JSON.stringify(result));
  }
  console.log('\nÖzet (ms, p50 / p95 / en kötü):');
  console.log(
    'oyuncu | katılma | soru ulaşma | cevap onayı | herkes cevapladı | sonuç ulaşma | hata',
  );
  for (const r of results) {
    const f = (s) => (s.n ? `${s.p50} / ${s.p95} / ${s.max}` : '-');
    console.log(
      `${r.players} | ${f(r.join)} | ${f(r.question)} | ${f(r.answer)} | ${f(r.allAnswered)} | ${f(r.reveal)} | ${r.errors.length}`,
    );
  }
} finally {
  await fetch(`${URL}/api/auth/me`, {
    method: 'DELETE',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: '{}',
  });
  console.log('\nDemo hesabı silindi.');
}
