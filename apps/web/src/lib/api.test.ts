import { describe, expect, it, vi } from 'vitest';
import { api, ApiRequestError, SESSION_EXPIRED_EVENT, tokenStore, WAKE_TIMEOUT_MS } from './api';
import { serverStatus } from './serverStatus';

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('api istemcisi', () => {
  it('token gönderilen istek 401 dönerse oturumu kapatır ve haber verir', async () => {
    tokenStore.set('eski-token');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse(401, { error: 'Bu işlem için giriş yapmalısınız' }),
    );
    const expired = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, expired);

    await expect(api.myQuizzes()).rejects.toMatchObject({ status: 401 });
    expect(tokenStore.get()).toBeNull();
    expect(expired).toHaveBeenCalledTimes(1);
    window.removeEventListener(SESSION_EXPIRED_EVENT, expired);
  });

  it('girişteki 401 (yanlış şifre) oturum bitti sayılmaz', async () => {
    tokenStore.set('mevcut-token');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse(401, { error: 'E-posta veya şifre hatalı' }),
    );
    const expired = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, expired);

    await expect(api.login({ email: 'a@example.com', password: 'yanlis' })).rejects.toThrow(
      'E-posta veya şifre hatalı',
    );
    expect(expired).not.toHaveBeenCalled();
    expect(tokenStore.get()).toBe('mevcut-token');
    window.removeEventListener(SESSION_EXPIRED_EVENT, expired);
  });

  it('token varsa Authorization başlığıyla gönderir, alan hatalarını taşır', async () => {
    tokenStore.set('gecerli-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse(400, {
        error: 'Gönderilen bilgiler geçersiz',
        fields: { title: 'Başlık gerekli' },
      }),
    );

    const error = await api.createQuiz({ title: '', questions: [] }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect((error as ApiRequestError).fields).toEqual({ title: 'Başlık gerekli' });
    const init = fetchMock.mock.calls[0]![1]!;
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer gecerli-token');
  });

  it('cihaz çevrimdışıysa beklemeden anlaşılır bir mesaj verir', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(api.publicQuizzes()).rejects.toThrow('Sunucuya ulaşılamadı');
    expect(serverStatus.isWaking()).toBe(false);
  });
});

describe('uyuyan sunucu', () => {
  it('sunucu uyanana kadar şerit gösterir, sonra isteği tekrarlar', async () => {
    vi.useFakeTimers();
    let awake = false;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (!awake) throw new TypeError('Failed to fetch');
      return String(input).endsWith('/health')
        ? jsonResponse(200, { status: 'ok' })
        : jsonResponse(200, []);
    });

    const result = api.publicQuizzes();
    await vi.advanceTimersByTimeAsync(0);
    expect(serverStatus.isWaking()).toBe(true);

    awake = true;
    await vi.advanceTimersByTimeAsync(3000);
    await expect(result).resolves.toEqual([]);
    expect(serverStatus.isWaking()).toBe(false);
    // İlk deneme + iki sağlık yoklaması + tekrar.
    expect(fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual([
      '/api/quizzes/public',
      '/health',
      '/health',
      '/api/quizzes/public',
    ]);
  });

  it('cevabı geciken istekte de şerit görünür', async () => {
    vi.useFakeTimers();
    let respond!: (res: Response) => void;
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise((resolve) => (respond = resolve)));

    const result = api.publicQuizzes();
    await vi.advanceTimersByTimeAsync(3900);
    expect(serverStatus.isWaking()).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(serverStatus.isWaking()).toBe(true);

    respond(jsonResponse(200, []));
    await expect(result).resolves.toEqual([]);
    expect(serverStatus.isWaking()).toBe(false);
  });

  it('sunucu hiç uyanmazsa bir süre sonra vazgeçer', async () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));

    const result = api.publicQuizzes().catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(WAKE_TIMEOUT_MS + 5000);
    const error = await result;
    expect(error).toBeInstanceOf(ApiRequestError);
    expect((error as ApiRequestError).message).toMatch('Sunucuya ulaşılamadı');
    expect(serverStatus.isWaking()).toBe(false);
  });

  it('sunucu açıkken bağlantısı kopan veri değiştiren istek iki kez gönderilmez', async () => {
    tokenStore.set('gecerli-token');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (String(input).endsWith('/health')) return jsonResponse(200, { status: 'ok' });
      throw new TypeError('Failed to fetch');
    });

    await expect(api.deleteQuiz('q1')).rejects.toThrow('Sunucuya ulaşılamadı');
    const deletes = fetchMock.mock.calls.filter(([url]) => String(url).includes('/api/quizzes/q1'));
    expect(deletes).toHaveLength(1);
  });
});
