import type {
  ApiError,
  AuthResponse,
  BankCategory,
  ChangePasswordInput,
  DeleteAccountInput,
  ForgotPasswordInput,
  GameHistoryDetail,
  GameHistorySummary,
  GameStats,
  LoginInput,
  QuickQuizInput,
  PublicUser,
  QuizDetail,
  QuizInput,
  QuizSummary,
  RegisterInput,
  ResetPasswordInput,
  ServerFeatures,
  UpdateProfileInput,
} from '@canli-quiz/shared';
import { setServerWaking } from './serverStatus';

// Sondaki "/" atılır; yoksa adresler "//api" gibi birleşir.
export const SERVER_URL = (import.meta.env.VITE_SERVER_URL || 'http://localhost:4000').replace(
  /\/+$/,
  '',
);
const TOKEN_KEY = 'canli-quiz:token';

export const tokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token: string | null) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      // Gizli sekme gibi durumlarda depolama kapalı olabilir; oturum sadece bu sayfada yaşar.
    }
  },
};

/** Oturum token'ı geçersizleşince (süresi doldu, hesap silindi) yayılan tarayıcı olayı. */
export const SESSION_EXPIRED_EVENT = 'canli-quiz:oturum-bitti';

export class ApiRequestError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

/** Bu kadar süren bir istek "sunucu uyanıyor" şeridini açar. */
const SLOW_REQUEST_MS = 4000;
/** Uyuyan sunucunun uyanması için en fazla bu kadar beklenir. */
export const WAKE_TIMEOUT_MS = 90_000;
const WAKE_RETRY_MS = 3000;

const unreachable = () =>
  new ApiRequestError(0, 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.');

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let wakeAttempt: Promise<{ up: boolean; wasDown: boolean }> | null = null;

/**
 * Sunucu cevap verene kadar sağlık adresini yoklar. Aynı anda başarısız olan istekler aynı
 * beklemeyi paylaşır. `wasDown`, sunucunun gerçekten kapalı olduğunu (ilk yoklamanın da
 * başarısız olduğunu) söyler.
 */
function waitForServer() {
  wakeAttempt ??= (async () => {
    const deadline = Date.now() + WAKE_TIMEOUT_MS;
    let wasDown = false;
    for (;;) {
      // Cihaz çevrimdışıysa sunucuyu beklemenin anlamı yok.
      if (navigator.onLine === false) return { up: false, wasDown };
      try {
        const res = await fetch(`${SERVER_URL}/health`, { cache: 'no-store' });
        if (res.ok) return { up: true, wasDown };
      } catch {
        // Henüz uyanmadı.
      }
      wasDown = true;
      setServerWaking(true);
      if (Date.now() + WAKE_RETRY_MS > deadline) return { up: false, wasDown };
      await sleep(WAKE_RETRY_MS);
    }
  })().finally(() => {
    wakeAttempt = null;
  });
  return wakeAttempt;
}

/** Sayfa açılır açılmaz uyuyan sunucuyu sessizce uyandırmaya başlar (şerit göstermez). */
export function warmUpServer() {
  fetch(`${SERVER_URL}/health`, { cache: 'no-store' }).catch(() => {});
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const send = () =>
    fetch(`${SERVER_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  // Uyuyan sunucu isteği uyanana kadar bekletebilir ya da bağlantıyı reddedebilir; iki durumda
  // da kullanıcı hata yerine "sunucu uyanıyor" şeridini görür.
  const slowTimer = setTimeout(() => setServerWaking(true), SLOW_REQUEST_MS);
  let res: Response;
  try {
    try {
      res = await send();
    } catch {
      const { up, wasDown } = await waitForServer();
      // Sunucu baştan beri açıksa hata başka bir yerdeydi; veri değiştiren bir isteği tekrar
      // göndermek onu iki kez işletebilir. Sadece okuma istekleri yeniden denenir.
      if (!up || (method !== 'GET' && !wasDown)) throw unreachable();
      try {
        res = await send();
      } catch {
        throw unreachable();
      }
    }
  } catch (err) {
    setServerWaking(false);
    throw err;
  } finally {
    clearTimeout(slowTimer);
  }
  setServerWaking(false);

  if (res.status === 204) return undefined as T;

  // Token gönderildiği halde 401 geldiyse oturum artık geçersiz: çıkış yapılır. Giriş ve kayıt
  // adreslerindeki 401 ise sadece hatalı şifre demektir.
  if (res.status === 401 && token && !path.startsWith('/api/auth/login')) {
    tokenStore.set(null);
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (data ?? {}) as Partial<ApiError>;
    throw new ApiRequestError(res.status, err.error ?? 'Bir hata oluştu', err.fields);
  }
  return data as T;
}

export const api = {
  register: (input: RegisterInput) => request<AuthResponse>('POST', '/api/auth/register', input),
  login: (input: LoginInput) => request<AuthResponse>('POST', '/api/auth/login', input),
  me: () => request<PublicUser>('GET', '/api/auth/me'),
  demo: () => request<AuthResponse>('POST', '/api/auth/demo'),
  updateProfile: (input: UpdateProfileInput) => request<PublicUser>('PATCH', '/api/auth/me', input),
  changePassword: (input: ChangePasswordInput) =>
    request<AuthResponse>('POST', '/api/auth/password', input),
  deleteAccount: (input: DeleteAccountInput) => request<void>('DELETE', '/api/auth/me', input),
  features: () => request<ServerFeatures>('GET', '/api/auth/features'),
  forgotPassword: (input: ForgotPasswordInput) =>
    request<{ ok: true }>('POST', '/api/auth/forgot', input),
  resetPassword: (input: ResetPasswordInput) =>
    request<AuthResponse>('POST', '/api/auth/reset', input),

  myQuizzes: () => request<QuizSummary[]>('GET', '/api/quizzes'),
  publicQuizzes: () => request<QuizSummary[]>('GET', '/api/quizzes/public'),
  getQuiz: (id: string) => request<QuizDetail>('GET', `/api/quizzes/${id}`),
  createQuiz: (input: QuizInput) => request<{ id: string }>('POST', '/api/quizzes', input),
  updateQuiz: (id: string, input: QuizInput) =>
    request<{ id: string }>('PUT', `/api/quizzes/${id}`, input),
  deleteQuiz: (id: string) => request<void>('DELETE', `/api/quizzes/${id}`),
  copyQuiz: (id: string) => request<{ id: string }>('POST', `/api/quizzes/${id}/copy`),

  bankCategories: () => request<BankCategory[]>('GET', '/api/bank/categories'),
  games: () => request<GameHistorySummary[]>('GET', '/api/games'),
  gameStats: () => request<GameStats>('GET', '/api/games/stats'),
  game: (id: string) => request<GameHistoryDetail>('GET', `/api/games/${id}`),
  deleteGame: (id: string) => request<void>('DELETE', `/api/games/${id}`),

  quickQuiz: (input: QuickQuizInput) =>
    request<{ id: string }>('POST', '/api/bank/quick-quiz', input),
};
