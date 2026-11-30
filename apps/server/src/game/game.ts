import { randomBytes, randomUUID } from 'node:crypto';
import {
  calculateScore,
  cleanName,
  containsProfanity,
  DEFAULT_AVATAR,
  MAX_PLAYERS_PER_GAME,
  NICKNAME_MAX_LENGTH,
  NICKNAME_MIN_LENGTH,
  PROFANITY_MESSAGE,
  type Avatar,
  type GamePhase,
  type HostView,
  type LeaderboardEntry,
  type PlayerAnswerResult,
  type PlayerView,
  type PublicQuestion,
  type QuestionStat,
  type RevealInfo,
} from '@canli-quiz/shared';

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
  lastResult: PlayerAnswerResult | null;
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
 * - `all`: aşama değişti (soru açıldı, cevap gösterildi...); herkese hemen gönderilir.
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
  private questionIndex = -1;
  private questionStartedAt = 0;
  private questionEndsAt = 0;
  private answers = new Map<string, Answer>();
  private timer: ReturnType<typeof setTimeout> | null = null;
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
  ) {
    if (quiz.questions.length === 0) throw new GameError('Bu quizde hiç soru yok');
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
    if (this.players.size >= MAX_PLAYERS_PER_GAME) throw new GameError('Oyun dolu');

    const nickname = cleanName(rawNickname);
    if (nickname.length < NICKNAME_MIN_LENGTH || nickname.length > NICKNAME_MAX_LENGTH) {
      throw new GameError(`Takma ad ${NICKNAME_MIN_LENGTH}-${NICKNAME_MAX_LENGTH} karakter olmalı`);
    }
    // Görünen adı herkesin ekranına çıktığı için açık küfürler lobiye hiç girmez.
    if (containsProfanity(nickname)) throw new GameError(PROFANITY_MESSAGE);
    const taken = [...this.players.values()].some(
      (p) => p.nickname.toLocaleLowerCase('tr') === nickname.toLocaleLowerCase('tr'),
    );
    if (taken) throw new GameError('Bu takma ad alınmış, başka bir tane seçin');

    const player: Player = {
      id: randomUUID(),
      nickname,
      avatar: { emoji: avatar.emoji, color: avatar.color },
      reconnectToken: randomBytes(24).toString('base64url'),
      connected: true,
      score: 0,
      streak: 0,
      correctCount: 0,
      lastResult: null,
    };
    this.players.set(player.id, player);
    this.board = null;
    this.onChange(this, { type: 'roster' });
    return { playerId: player.id, reconnectToken: player.reconnectToken };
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
    if (!connected && this._phase === 'QUESTION' && this.everyoneAnswered()) {
      this.reveal();
      return;
    }
    this.onChange(this, { type: 'roster' });
  }

  // ---------- Akış ----------

  start() {
    if (this._phase !== 'LOBBY') throw new GameError('Oyun zaten başladı');
    if (this.players.size === 0) throw new GameError('Başlamak için en az bir oyuncu gerekli');
    this.startedAt = new Date();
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

    if (this.everyoneAnswered()) this.reveal();
    else this.onChange(this, { type: 'answer', playerId });
  }

  dispose() {
    this.clearTimer();
  }

  // ---------- Görünümler ----------

  hostView(): HostView {
    const showBoard = this._phase === 'LEADERBOARD' || this._phase === 'ENDED';
    return {
      pin: this.pin,
      quizTitle: this.quiz.title,
      questionCount: this.quiz.questions.length,
      phase: this._phase,
      serverNow: Date.now(),
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        nickname: p.nickname,
        avatar: p.avatar,
        connected: p.connected,
      })),
      question: this.publicQuestion(),
      answeredCount: this.answers.size,
      reveal: this._phase === 'REVEAL' ? this.revealInfo() : null,
      leaderboard: showBoard ? this.leaderboard().slice(0, HOST_LEADERBOARD_SIZE) : [],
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
      leaderboard: showBoard ? this.ranked().entries.slice(0, PLAYER_LEADERBOARD_SIZE) : [],
    };
  }

  /** Oyun bitince veritabanına yazılacak sonuçlar. */
  finalResults(): FinalResult[] {
    return this.leaderboard().map((e) => ({
      nickname: e.nickname,
      score: e.score,
      rank: e.rank,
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
        score: p.score,
        rank,
      });
      rankById.set(p.id, rank);
    });
    this.board = { entries, rankById };
    return this.board;
  }

  /** Bağlı oyuncuların hepsi cevap verdi mi? (Bağlı kimse kalmadıysa süre beklenir.) */
  private everyoneAnswered(): boolean {
    const connected = [...this.players.values()].filter((p) => p.connected);
    return connected.length > 0 && connected.every((p) => this.answers.has(p.id));
  }

  private emit() {
    this.onChange(this, { type: 'all' });
  }

  private get currentQuestion() {
    const q = this.quiz.questions[this.questionIndex];
    if (!q) throw new GameError('Soru bulunamadı');
    return q;
  }

  private get isLastQuestion() {
    return this.questionIndex >= this.quiz.questions.length - 1;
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
    this.setPhase('QUESTION');
  }

  private reveal() {
    if (this._phase !== 'QUESTION') return;
    this.clearTimer();

    const question = this.currentQuestion;
    const correctId = this.correctChoiceId();
    const timeLimitMs = question.timeLimitSec * 1000;

    const correctAnswers = [...this.answers.values()].filter((a) => a.choiceId === correctId);
    this.stats.push({
      text: question.text,
      correctChoice: question.choices.find((c) => c.id === correctId)?.text ?? '',
      playerCount: this.players.size,
      answered: this.answers.size,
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
      if (correct) player.correctCount += 1;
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
    this.setPhase('ENDED');
  }

  private setPhase(phase: GamePhase) {
    this._phase = phase;
    this.emit();
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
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
      total: this.quiz.questions.length,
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
    return { correctChoiceId: this.correctChoiceId(), distribution };
  }
}
