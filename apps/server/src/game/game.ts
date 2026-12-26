import { randomBytes, randomUUID } from 'node:crypto';
import {
  AUTO_ADVANCE_MS,
  calculateScore,
  cleanName,
  containsProfanity,
  DEFAULT_AVATAR,
  DEFAULT_GAME_SETTINGS,
  MAX_BOTS_PER_GAME,
  MAX_PLAYERS_PER_GAME,
  NICKNAME_MAX_LENGTH,
  NICKNAME_MIN_LENGTH,
  PROFANITY_MESSAGE,
  type Avatar,
  type GamePhase,
  type GameSettings,
  type HostView,
  type LeaderboardEntry,
  type PlayerAnswerResult,
  type PlayerView,
  type PublicQuestion,
  type QuestionStat,
  type RevealInfo,
} from '@canli-quiz/shared';
import { computeAwards, type AwardResult } from './awards';
import { botChoice, botHurryMs, botThinkMs, createBot } from './bots';
import { shuffle, shuffleChoices } from '../shuffle';

// Bu sınıf soket ve veritabanından bağımsızdır: sadece oyun kurallarını bilir.
// Böylece tek başına, sahte saatle test edilebilir.

export interface GameQuiz {
  id: string;
  title: string;
  questions: {
    id: string;
    text: string;
    imageUrl: string | null;
    timeLimitSec: number;
    doublePoints: boolean;
    explanation: string | null;
    choices: { id: string; text: string; isCorrect: boolean }[];
  }[];
}

/** Oyun kuralına takılan istekler. Mesajı doğrudan kullanıcıya gösterilir. */
export class GameError extends Error {}

interface Player {
  id: string;
  nickname: string;
  avatar: Avatar;
  reconnectToken: string;
  connected: boolean;
  score: number;
  streak: number;
  correctCount: number;
  bestStreak: number;
  fastestCorrectMs: number | null;
  lastResult: PlayerAnswerResult | null;
  /** Botsa soruları bilme oranı (0-1); gerçek oyuncuda null. */
  botSkill: number | null;
}

interface Answer {
  choiceId: string;
  elapsedMs: number;
}

export interface FinalResult {
  nickname: string;
  score: number;
  correctCount: number;
  rank: number;
}

/**
 * Oyun durumundaki bir değişiklik:
 * - `all`: aşama (soru açıldı, cevap gösterildi...) ya da oyun ayarları değişti; herkese hemen
 *   gönderilir.
 * - `answer`: bir oyuncu cevapladı; sadece o oyuncunun ekranı ve sunucu ekranındaki sayaç değişir.
 * - `roster`: oyuncu katıldı, çıkarıldı ya da bağlantısı değişti; listeler ve sayaçlar değişir.
 * `answer` ve `roster` kalabalık oyunlarda saniyede yüzlerce kez olabildiği için yöneticide
 * toplu gönderilir.
 */
export type GameChange =
  { type: 'all' } | { type: 'answer'; playerId: string } | { type: 'roster' };

const HOST_LEADERBOARD_SIZE = 10;
const PLAYER_LEADERBOARD_SIZE = 5;

const nicknameCollator = new Intl.Collator('tr');

export class Game {
  readonly createdAt = Date.now();
  startedAt: Date | null = null;
  endedAt: Date | null = null;

  private _phase: GamePhase = 'LOBBY';
  private readonly players = new Map<string, Player>();
  /** Soruların bu oyundaki sırası; karıştırma açıksa oyun başlarken değişir. */
  private questions: GameQuiz['questions'];
  private settings: GameSettings = DEFAULT_GAME_SETTINGS;
  private questionIndex = -1;
  private questionStartedAt = 0;
  private questionEndsAt = 0;
  private answers = new Map<string, Answer>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Bu soruda henüz cevap vermemiş botlar ve cevap zamanlayıcıları. */
  private readonly botTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private botsHurried = false;
  private advanceTimer: ReturnType<typeof setTimeout> | null = null;
  private autoAdvanceAt: number | null = null;
  private awardResult: AwardResult = { awards: [], byPlayer: new Map() };
  /** Açıklanan her sorunun sonucu; oyun geçmişinde soru bazında istatistik için. */
  private readonly stats: QuestionStat[] = [];
  /**
   * Sıralama önbelleği. Sadece puanlar veya oyuncu listesi değişince yeniden hesaplanır;
   * aksi halde her oyuncunun görünümü için tüm oyuncular tekrar tekrar sıralanırdı.
   */
  private board: { entries: LeaderboardEntry[]; rankById: Map<string, number> } | null = null;

  constructor(
    readonly pin: string,
    readonly quiz: GameQuiz,
    readonly hostUserId: string,
    /** Oyun durumu her değiştiğinde çağrılır; yayını yönetici yapar. */
    private readonly onChange: (game: Game, change: GameChange) => void,
    /** Botların davranışı ve karıştırma için; testlerde sabitlenebilir. */
    private readonly random: () => number = Math.random,
  ) {
    if (quiz.questions.length === 0) throw new GameError('Bu quizde hiç soru yok');
    this.questions = quiz.questions;
  }

  get phase(): GamePhase {
    return this._phase;
  }

  get playerIds(): string[] {
    return [...this.players.keys()];
  }

  // ---------- Oyuncular ----------

  addPlayer(
    rawNickname: string,
    avatar: Avatar = DEFAULT_AVATAR,
  ): { playerId: string; reconnectToken: string } {
    if (this._phase !== 'LOBBY') throw new GameError('Oyun başladı, artık katılınamaz');
    // Botlar gerçek oyuncuların yerini doldurmaz.
    if (this.players.size - this.bots().length >= MAX_PLAYERS_PER_GAME) {
      throw new GameError('Oyun dolu');
    }

    const nickname = cleanName(rawNickname);
    if (nickname.length < NICKNAME_MIN_LENGTH || nickname.length > NICKNAME_MAX_LENGTH) {
      throw new GameError(`Takma ad ${NICKNAME_MIN_LENGTH}-${NICKNAME_MAX_LENGTH} karakter olmalı`);
    }
    // Görünen adı herkesin ekranına çıktığı için açık küfürler lobiye hiç girmez.
    if (containsProfanity(nickname)) throw new GameError(PROFANITY_MESSAGE);
    if (this.isNicknameTaken(nickname))
      throw new GameError('Bu takma ad alınmış, başka bir tane seçin');

    const player = this.insertPlayer(nickname, avatar, null);
    this.onChange(this, { type: 'roster' });
    return { playerId: player.id, reconnectToken: player.reconnectToken };
  }

  /** Lobideki bot sayısını ayarlar: eksikse ekler, fazlaysa son eklenenleri çıkarır. */
  setBotCount(count: number) {
    if (this._phase !== 'LOBBY') throw new GameError('Botlar sadece lobide değiştirilebilir');
    if (!Number.isInteger(count) || count < 0 || count > MAX_BOTS_PER_GAME) {
      throw new GameError(`En fazla ${MAX_BOTS_PER_GAME} bot eklenebilir`);
    }
    const current = this.bots();
    if (current.length === count) return;
    for (const bot of current.slice(count)) this.players.delete(bot.id);
    for (let i = current.length; i < count; i++) {
      const bot = createBot((name) => this.isNicknameTaken(name), this.random);
      this.insertPlayer(bot.nickname, bot.avatar, bot.skill);
    }
    this.board = null;
    this.onChange(this, { type: 'roster' });
  }

  /** Token doğruysa oyuncunun id'sini döner. */
  findPlayerByToken(token: string): string | null {
    for (const p of this.players.values()) {
      if (p.reconnectToken === token) return p.id;
    }
    return null;
  }

  /** Sunucu, uygunsuz takma adlı bir oyuncuyu lobiden çıkarabilir. */
  kickPlayer(playerId: string) {
    if (this._phase !== 'LOBBY') throw new GameError('Oyuncular sadece lobide çıkarılabilir');
    if (!this.players.delete(playerId)) throw new GameError('Oyuncu bulunamadı');
    this.board = null;
    this.onChange(this, { type: 'roster' });
  }

  setPlayerConnected(playerId: string, connected: boolean) {
    const player = this.players.get(playerId);
    if (!player || player.connected === connected) return;
    player.connected = connected;
    // Cevap vermemiş son oyuncunun bağlantısı koptuysa süre bitmesi beklenmez.
    if (!connected && this._phase === 'QUESTION') {
      if (this.everyoneAnswered()) {
        this.reveal();
        return;
      }
      this.hurryBots();
    }
    this.onChange(this, { type: 'roster' });
  }

  // ---------- Ayarlar ----------

  /** Karıştırma sadece lobide, otomatik geçiş oyun bitene kadar değiştirilebilir. */
  updateSettings(settings: GameSettings) {
    const { shuffleQuestions, shuffleChoices, autoAdvance } = settings;
    const shuffleChanged =
      shuffleQuestions !== this.settings.shuffleQuestions ||
      shuffleChoices !== this.settings.shuffleChoices;
    if (this._phase === 'ENDED') throw new GameError('Oyun bitti');
    if (shuffleChanged && this._phase !== 'LOBBY') {
      throw new GameError('Karıştırma ayarları sadece lobide değiştirilebilir');
    }
    const autoAdvanceChanged = autoAdvance !== this.settings.autoAdvance;
    if (!shuffleChanged && !autoAdvanceChanged) return;
    this.settings = { shuffleQuestions, shuffleChoices, autoAdvance };
    // Cevap ya da sıralama ekranındayken açılıp kapatılırsa geri sayım hemen başlar ya da durur.
    if (autoAdvanceChanged) this.scheduleAdvance();
    this.emit();
  }

  // ---------- Akış ----------

  start() {
    if (this._phase !== 'LOBBY') throw new GameError('Oyun zaten başladı');
    if (this.players.size === 0) throw new GameError('Başlamak için en az bir oyuncu gerekli');
    this.startedAt = new Date();
    if (this.settings.shuffleQuestions) this.questions = shuffle(this.questions, this.random);
    if (this.settings.shuffleChoices) {
      this.questions = this.questions.map((q) => ({
        ...q,
        choices: shuffleChoices(q.choices, this.random),
      }));
    }
    this.openQuestion(0);
  }

  /** Sunucu ekranındaki "devam" butonu. */
  next() {
    switch (this._phase) {
      case 'QUESTION':
        this.reveal();
        return;
      case 'REVEAL':
        if (this.isLastQuestion) this.finish();
        else this.setPhase('LEADERBOARD');
        return;
      case 'LEADERBOARD':
        this.openQuestion(this.questionIndex + 1);
        return;
      case 'LOBBY':
        throw new GameError('Önce oyunu başlatın');
      case 'ENDED':
        throw new GameError('Oyun bitti');
    }
  }

  /** Oyunu erkenden bitirir. */
  end() {
    if (this._phase === 'ENDED') return;
    this.finish();
  }

  answer(playerId: string, choiceId: string) {
    if (this._phase !== 'QUESTION') throw new GameError('Şu an cevap verilemez');
    const player = this.players.get(playerId);
    if (!player) throw new GameError('Oyuncu bulunamadı');
    if (this.answers.has(playerId)) throw new GameError('Bu soruya zaten cevap verdiniz');
    if (!this.currentQuestion.choices.some((c) => c.id === choiceId)) {
      throw new GameError('Geçersiz şık');
    }

    // Zamanı sunucu ölçer: istemcinin gönderdiği bir zamana güvenilmez.
    const now = Date.now();
    if (now > this.questionEndsAt) throw new GameError('Süre doldu');

    this.answers.set(playerId, { choiceId, elapsedMs: now - this.questionStartedAt });

    if (this.everyoneAnswered()) {
      this.reveal();
      return;
    }
    this.hurryBots();
    this.onChange(this, { type: 'answer', playerId });
  }

  dispose() {
    this.clearTimer();
    this.clearAdvance();
  }

  // ---------- Görünümler ----------

  hostView(): HostView {
    const showBoard = this._phase === 'LEADERBOARD' || this._phase === 'ENDED';
    return {
      pin: this.pin,
      quizTitle: this.quiz.title,
      questionCount: this.questions.length,
      settings: this.settings,
      phase: this._phase,
      serverNow: Date.now(),
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        nickname: p.nickname,
        avatar: p.avatar,
        connected: p.connected,
        isBot: p.botSkill !== null,
      })),
      question: this.publicQuestion(),
      answeredCount: this.answers.size,
      reveal: this._phase === 'REVEAL' ? this.revealInfo() : null,
      autoAdvanceAt: this.autoAdvanceAt,
      leaderboard: showBoard ? this.leaderboard().slice(0, HOST_LEADERBOARD_SIZE) : [],
      awards: this.awardResult.awards,
    };
  }

  playerView(playerId: string): PlayerView | null {
    const player = this.players.get(playerId);
    if (!player) return null;

    const showBoard = this._phase === 'LEADERBOARD' || this._phase === 'ENDED';
    const isReveal = this._phase === 'REVEAL';

    return {
      pin: this.pin,
      quizTitle: this.quiz.title,
      phase: this._phase,
      serverNow: Date.now(),
      me: {
        id: player.id,
        nickname: player.nickname,
        avatar: player.avatar,
        score: player.score,
        rank: this._phase === 'LOBBY' ? null : (this.ranked().rankById.get(player.id) ?? null),
      },
      playerCount: this.players.size,
      question: this.publicQuestion(),
      myChoiceId: this.answers.get(playerId)?.choiceId ?? null,
      result: isReveal ? player.lastResult : null,
      correctChoiceId: isReveal ? this.correctChoiceId() : null,
      explanation: isReveal ? this.currentQuestion.explanation : null,
      leaderboard: showBoard ? this.ranked().entries.slice(0, PLAYER_LEADERBOARD_SIZE) : [],
      myAwards: this.awardResult.byPlayer.get(playerId) ?? [],
    };
  }

  /**
   * Oyun bitince veritabanına yazılacak sonuçlar. Botlar geçmişe yazılmaz; gerçek oyuncuların
   * sırası da kendi aralarında yeniden hesaplanır.
   */
  finalResults(): FinalResult[] {
    const humans = this.ranked().entries.filter((e) => !e.isBot);
    return humans.map((e) => ({
      nickname: e.nickname,
      score: e.score,
      rank: 1 + humans.filter((other) => other.score > e.score).length,
      correctCount: this.players.get(e.playerId)?.correctCount ?? 0,
    }));
  }

  /** Açıklanmış soruların istatistikleri (erken bitirilen oyunda sadece oynananlar). */
  questionStats(): QuestionStat[] {
    return this.stats.map((s) => ({ ...s }));
  }

  leaderboard(): LeaderboardEntry[] {
    return [...this.ranked().entries];
  }

  // ---------- İç işleyiş ----------

  /** Önbellekteki sıralama; yoksa hesaplar. Eşit puanlılar aynı sırayı paylaşır. */
  private ranked() {
    if (this.board) return this.board;
    const sorted = [...this.players.values()].sort(
      (a, b) => b.score - a.score || nicknameCollator.compare(a.nickname, b.nickname),
    );
    const entries: LeaderboardEntry[] = [];
    const rankById = new Map<string, number>();
    let rank = 0;
    let previousScore: number | null = null;
    sorted.forEach((p, i) => {
      if (p.score !== previousScore) rank = i + 1;
      previousScore = p.score;
      entries.push({
        playerId: p.id,
        nickname: p.nickname,
        avatar: p.avatar,
        isBot: p.botSkill !== null,
        score: p.score,
        rank,
      });
      rankById.set(p.id, rank);
    });
    this.board = { entries, rankById };
    return this.board;
  }

  private insertPlayer(nickname: string, avatar: Avatar, botSkill: number | null): Player {
    const player: Player = {
      id: randomUUID(),
      nickname,
      avatar: { emoji: avatar.emoji, color: avatar.color },
      reconnectToken: randomBytes(24).toString('base64url'),
      connected: true,
      score: 0,
      streak: 0,
      correctCount: 0,
      bestStreak: 0,
      fastestCorrectMs: null,
      lastResult: null,
      botSkill,
    };
    this.players.set(player.id, player);
    this.board = null;
    return player;
  }

  private isNicknameTaken(nickname: string): boolean {
    const wanted = nickname.toLocaleLowerCase('tr');
    return [...this.players.values()].some((p) => p.nickname.toLocaleLowerCase('tr') === wanted);
  }

  private bots(): Player[] {
    return [...this.players.values()].filter((p) => p.botSkill !== null);
  }

  /**
   * Bağlı gerçek oyuncuların hepsi cevap verdi mi? Bağlı kimse kalmadıysa süre beklenir.
   * Sadece botlardan oluşan bir oyunda beklenecek gerçek oyuncu yoktur.
   */
  private humansAnswered(): boolean {
    let humans = 0;
    let connected = 0;
    for (const p of this.players.values()) {
      if (p.botSkill !== null) continue;
      humans += 1;
      if (!p.connected) continue;
      connected += 1;
      if (!this.answers.has(p.id)) return false;
    }
    return humans === 0 || connected > 0;
  }

  private everyoneAnswered(): boolean {
    return this.botTimers.size === 0 && this.humansAnswered();
  }

  /** Botlar soruya farklı hızlarda cevap verir. */
  private scheduleBots(limitMs: number) {
    this.botsHurried = false;
    for (const bot of this.bots()) this.scheduleBot(bot, botThinkMs(limitMs, this.random));
  }

  /** Gerçek oyuncuların hepsi cevapladıysa kalan botlar beklenmez, hemen cevap verirler. */
  private hurryBots() {
    if (this.botsHurried || this.botTimers.size === 0) return;
    const hasHumans = this.players.size > this.bots().length;
    if (!hasHumans || !this.humansAnswered()) return;
    this.botsHurried = true;
    for (const bot of this.bots()) {
      if (this.botTimers.has(bot.id)) this.scheduleBot(bot, botHurryMs(this.random));
    }
  }

  private scheduleBot(bot: Player, delayMs: number) {
    clearTimeout(this.botTimers.get(bot.id));
    const timer = setTimeout(() => {
      this.botTimers.delete(bot.id);
      // Süre tam dolarken gecikmiş bir zamanlayıcı: soruyu zaten süre sayacı kapatır.
      if (this._phase !== 'QUESTION' || Date.now() > this.questionEndsAt) return;
      this.answer(bot.id, botChoice(this.currentQuestion.choices, bot.botSkill ?? 0, this.random));
    }, delayMs);
    this.botTimers.set(bot.id, timer);
  }

  private emit() {
    this.onChange(this, { type: 'all' });
  }

  private get currentQuestion() {
    const q = this.questions[this.questionIndex];
    if (!q) throw new GameError('Soru bulunamadı');
    return q;
  }

  private get isLastQuestion() {
    return this.questionIndex >= this.questions.length - 1;
  }

  private openQuestion(index: number) {
    this.questionIndex = index;
    this.answers = new Map();
    for (const p of this.players.values()) p.lastResult = null;

    const limitMs = this.currentQuestion.timeLimitSec * 1000;
    this.questionStartedAt = Date.now();
    this.questionEndsAt = this.questionStartedAt + limitMs;

    this.clearTimer();
    this.timer = setTimeout(() => this.reveal(), limitMs);
    this.scheduleBots(limitMs);
    this.setPhase('QUESTION');
  }

  private reveal() {
    if (this._phase !== 'QUESTION') return;
    this.clearTimer();

    const question = this.currentQuestion;
    const correctId = this.correctChoiceId();
    const timeLimitMs = question.timeLimitSec * 1000;

    // Botlar soru istatistiklerine katılmaz: "en zor soru" gerçek oyuncuları anlatmalı.
    const humans = [...this.players.values()].filter((p) => p.botSkill === null);
    const humanAnswers = humans.flatMap((p) => this.answers.get(p.id) ?? []);
    const correctAnswers = humanAnswers.filter((a) => a.choiceId === correctId);
    this.stats.push({
      text: question.text,
      correctChoice: question.choices.find((c) => c.id === correctId)?.text ?? '',
      playerCount: humans.length,
      answered: humanAnswers.length,
      correct: correctAnswers.length,
      avgCorrectMs:
        correctAnswers.length === 0
          ? null
          : Math.round(
              correctAnswers.reduce((sum, a) => sum + a.elapsedMs, 0) / correctAnswers.length,
            ),
    });

    for (const player of this.players.values()) {
      const answer = this.answers.get(player.id);
      const correct = answer?.choiceId === correctId;
      const { points, streak } = calculateScore({
        correct,
        elapsedMs: answer?.elapsedMs ?? timeLimitMs,
        timeLimitMs,
        previousStreak: player.streak,
        multiplier: question.doublePoints ? 2 : 1,
      });
      player.score += points;
      player.streak = streak;
      player.bestStreak = Math.max(player.bestStreak, streak);
      if (answer && correct) {
        player.correctCount += 1;
        player.fastestCorrectMs = Math.min(player.fastestCorrectMs ?? Infinity, answer.elapsedMs);
      }
      player.lastResult = {
        answered: !!answer,
        correct,
        pointsEarned: points,
        totalScore: player.score,
        streak,
      };
    }
    this.board = null;
    this.setPhase('REVEAL');
  }

  private finish() {
    this.clearTimer();
    this.endedAt = new Date();
    this.awardResult = computeAwards(
      this.ranked().entries,
      (id) => this.players.get(id)!,
      this.stats.length,
    );
    this.setPhase('ENDED');
  }

  private setPhase(phase: GamePhase) {
    this._phase = phase;
    this.scheduleAdvance();
    this.emit();
  }

  /** Otomatik geçiş açıksa cevap ve sıralama ekranlarından sonra kendiliğinden devam eder. */
  private scheduleAdvance() {
    this.clearAdvance();
    if (!this.settings.autoAdvance) return;
    let delayMs: number;
    if (this._phase === 'LEADERBOARD') delayMs = AUTO_ADVANCE_MS.leaderboard;
    else if (this._phase !== 'REVEAL') return;
    else if (this.currentQuestion.explanation) delayMs = AUTO_ADVANCE_MS.revealWithExplanation;
    else delayMs = AUTO_ADVANCE_MS.reveal;
    this.autoAdvanceAt = Date.now() + delayMs;
    this.advanceTimer = setTimeout(() => this.next(), delayMs);
  }

  private clearAdvance() {
    if (this.advanceTimer) clearTimeout(this.advanceTimer);
    this.advanceTimer = null;
    this.autoAdvanceAt = null;
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    for (const timer of this.botTimers.values()) clearTimeout(timer);
    this.botTimers.clear();
  }

  private correctChoiceId(): string {
    const correct = this.currentQuestion.choices.find((c) => c.isCorrect);
    if (!correct) throw new GameError('Bu sorunun doğru cevabı tanımlı değil');
    return correct.id;
  }

  private publicQuestion(): PublicQuestion | null {
    if (this._phase === 'LOBBY' || this._phase === 'ENDED' || this._phase === 'LEADERBOARD') {
      return null;
    }
    const q = this.currentQuestion;
    return {
      index: this.questionIndex,
      total: this.questions.length,
      text: q.text,
      imageUrl: q.imageUrl,
      // isCorrect bilerek kopyalanmıyor.
      choices: q.choices.map((c) => ({ id: c.id, text: c.text })),
      timeLimitSec: q.timeLimitSec,
      doublePoints: q.doublePoints,
      endsAt: this.questionEndsAt,
    };
  }

  private revealInfo(): RevealInfo {
    const distribution: Record<string, number> = {};
    for (const c of this.currentQuestion.choices) distribution[c.id] = 0;
    for (const a of this.answers.values()) {
      distribution[a.choiceId] = (distribution[a.choiceId] ?? 0) + 1;
    }
    return {
      correctChoiceId: this.correctChoiceId(),
      distribution,
      explanation: this.currentQuestion.explanation,
    };
  }
}
