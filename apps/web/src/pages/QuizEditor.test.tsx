import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { PUBLIC_QUIZ_PROFANITY_MESSAGE, type PublicUser } from '@canli-quiz/shared';
import { api, tokenStore } from '../lib/api';
import { AuthProvider } from '../lib/auth';
import { QuizEditorPage } from './QuizEditor';

function renderEditor(me?: PublicUser) {
  if (me) {
    tokenStore.set('test-token');
    vi.spyOn(api, 'me').mockResolvedValue(me);
  }
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/quiz/yeni']}>
        <Routes>
          <Route path="/quiz/yeni" element={<QuizEditorPage />} />
          <Route path="/quiz/:id/duzenle" element={<p>Düzenleme sayfası</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('quiz editörü', () => {
  it('Doğru/Yanlış sorusunu hazır şıklarla ekler, çift puanı kaydeder', async () => {
    const create = vi.spyOn(api, 'createQuiz').mockResolvedValue({ id: 'yeni-quiz' });
    const u = userEvent.setup();
    renderEditor();

    await u.type(screen.getByLabelText('Başlık'), 'Final turu');
    await u.click(screen.getByRole('button', { name: '+ Doğru/Yanlış sorusu' }));

    const questions = screen.getAllByRole('listitem');
    expect(questions).toHaveLength(2);
    const trueFalse = questions[1]!;
    expect(within(trueFalse).getByLabelText('1. şık')).toHaveProperty('value', 'Doğru');
    expect(within(trueFalse).getByLabelText('2. şık')).toHaveProperty('value', 'Yanlış');
    expect(within(trueFalse).queryByLabelText('3. şık')).toBeNull();

    // Boş ilk soruyu sil, Doğru/Yanlış sorusunu doldur ve çift puanlı yap.
    await u.click(within(questions[0]!).getByRole('button', { name: 'Sil' }));
    const only = screen.getByRole('listitem');
    await u.type(within(only).getByLabelText('Soru metni'), 'Ay, Dünya’nın uydusudur.');
    await u.click(within(only).getByLabelText(/Çift puan/));
    expect(within(only).getByText('×2 puan')).toBeTruthy();
    await u.type(within(only).getByLabelText(/Cevap açıklaması/), 'Tek doğal uydusudur. ');

    await u.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]![0].questions).toEqual([
      {
        text: 'Ay, Dünya’nın uydusudur.',
        imageUrl: null,
        timeLimitSec: 10,
        doublePoints: true,
        explanation: 'Tek doğal uydusudur.',
        choices: [
          { text: 'Doğru', isCorrect: true },
          { text: 'Yanlış', isCorrect: false },
        ],
      },
    ]);
    expect(await screen.findByText('Düzenleme sayfası')).toBeTruthy();
  });

  it('seçilen kapağı kaydeder', async () => {
    const create = vi.spyOn(api, 'createQuiz').mockResolvedValue({ id: 'kapakli' });
    const u = userEvent.setup();
    renderEditor();

    await u.type(screen.getByLabelText('Başlık'), 'Uzay');
    const question = screen.getByRole('listitem');
    await u.type(within(question).getByLabelText('Soru metni'), 'En büyük gezegen?');
    for (const n of [1, 2, 3, 4]) {
      await u.type(within(question).getByLabelText(`${n}. şık`), `Şık ${n}`);
    }
    expect(screen.queryByRole('radio', { name: '🚀' })).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Emoji ve renk seç' }));
    await u.click(screen.getByRole('radio', { name: '🚀' }));
    await u.click(screen.getByRole('radio', { name: 'Yeşil' }));
    await u.click(screen.getByRole('button', { name: 'Kaydet' }));

    expect(create.mock.calls[0]![0]).toMatchObject({ emoji: '🚀', color: 'emerald' });
  });

  it('herkese açık quizde uygunsuz ifadeyi kaydetmeden önce alanın altında gösterir', async () => {
    const create = vi.spyOn(api, 'createQuiz');
    const u = userEvent.setup();
    renderEditor();

    await u.type(screen.getByLabelText('Başlık'), 'Genel kültür');
    await u.click(screen.getByLabelText(/Herkese açık/));
    const question = screen.getByRole('listitem');
    await u.type(within(question).getByLabelText('Soru metni'), 'Hangisi doğru?');
    await u.type(within(question).getByLabelText('1. şık'), 'amk');
    for (const n of [2, 3, 4]) await u.type(within(question).getByLabelText(`${n}. şık`), `${n}`);
    await u.click(screen.getByRole('button', { name: 'Kaydet' }));

    expect(within(question).getByText(PUBLIC_QUIZ_PROFANITY_MESSAGE)).toBeTruthy();
    expect(create).not.toHaveBeenCalled();

    // Quiz gizli yapılınca aynı içerik kaydedilebilir.
    create.mockResolvedValue({ id: 'gizli-quiz' });
    await u.click(screen.getByLabelText(/Herkese açık/));
    await u.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('demo hesabında herkese açık seçeneği kapalıdır ve nedeni yazar', async () => {
    renderEditor({ id: 'd1', email: 'misafir@ornek', displayName: 'Misafir', isDemo: true });
    expect(await screen.findByText(/Demo hesabında quizler herkese açık yapılamaz/)).toBeTruthy();
    expect((screen.getByLabelText(/Herkese açık/) as HTMLInputElement).disabled).toBe(true);
  });
});
