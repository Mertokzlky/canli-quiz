import type { Avatar } from './avatars';
import type { ReactionCounts, ReactionEmoji } from './reactions';
import type { GameSettings } from './schemas';
import type { Ack, GameClosedReason, GamePhase, HostView, PlayerView } from './types';

/** İstemciden (sunucu ekranı veya oyuncu) backend'e giden olaylar. */
export interface ClientToServerEvents {
  /** Giriş yapmış kullanıcı bir quiz için oyun açar. Kendi quizi veya herkese açık bir quiz olabilir. */
  'host:create': (
    payload: { quizId: string; settings?: GameSettings },
    ack: Ack<{ pin: string }>,
  ) => void;
  /** Sayfayı yenileyen veya bağlantısı kopan sunucu ekranı oyununa geri döner. */
  'host:rejoin': (payload: { pin: string }, ack: Ack) => void;
  'host:start': (payload: { pin: string }, ack: Ack) => void;
  /**
   * Bir sonraki aşamaya geçer. Soru sırasında çağrılırsa süreyi beklemeden cevabı gösterir.
   * `phase`, butona basıldığında ekranda görünen aşamadır: süre dolduğu ya da otomatik geçiş olduğu
   * için oyun o anda zaten ilerlediyse istek yok sayılır, yoksa bir ekran atlanırdı.
   */
  'host:next': (payload: { pin: string; phase?: GamePhase }, ack: Ack) => void;
  /** Oyunu erkenden bitirir. */
  'host:end': (payload: { pin: string }, ack: Ack) => void;
  /** Lobideki bir oyuncuyu (ör. uygunsuz takma ad) oyundan çıkarır. */
  'host:kick': (payload: { pin: string; playerId: string }, ack: Ack) => void;
  /** Lobideki bot sayısını ayarlar (0: botların hepsi çıkar). */
  'host:bots': (payload: { pin: string; count: number }, ack: Ack) => void;
  /** Oyun ayarları. Karıştırma sadece lobide değişir; otomatik geçiş oyun sırasında da değişir. */
  'host:settings': (payload: { pin: string; settings: GameSettings }, ack: Ack) => void;

  'player:join': (
    /** avatar gönderilmezse varsayılan avatar kullanılır (eski istemcilerle uyum için). */
    payload: { pin: string; nickname: string; avatar?: Avatar },
    ack: Ack<{ playerId: string; reconnectToken: string }>,
  ) => void;
  /** Bağlantısı kopan oyuncu, katılırken aldığı token ile kaldığı yere döner. */
  'player:rejoin': (payload: { pin: string; reconnectToken: string }, ack: Ack) => void;
  'player:answer': (payload: { pin: string; choiceId: string }, ack: Ack) => void;
  /** Soru dışındaki ekranlarda sunucu ekranına emoji tepkisi gönderir. */
  'player:react': (payload: { pin: string; emoji: ReactionEmoji }, ack: Ack) => void;
}

/** Backend'den istemcilere giden olaylar. */
export interface ServerToClientEvents {
  'host:view': (view: HostView) => void;
  /** Son gönderimden beri gelen tepkiler, toplu olarak. */
  'host:reactions': (counts: ReactionCounts) => void;
  'player:view': (view: PlayerView) => void;
  'game:closed': (payload: { reason: GameClosedReason; message: string }) => void;
}
