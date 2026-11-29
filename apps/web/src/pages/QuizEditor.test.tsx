import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { QuizEditorPage } from './QuizEditor';

function renderEditor() {
  return render(
    <MemoryRouter initialEntries={['/quiz/yeni']}>
      <Routes>
        <Route path="/quiz/yeni" element={<QuizEditorPage />} />
        <Route path="/quiz/:id/duzenle" element={<p>Düzenleme sayfası</p>} />
      </Routes>
    </MemoryRouter>,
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

    await u.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]![0].questions).toEqual([
      {
        text: 'Ay, Dünya’nın uydusudur.',
        imageUrl: null,
        timeLimitSec: 10,
        doublePoints: true,
        choices: [
          { text: 'Doğru', isCorrect: true },
          { text: 'Yanlış', isCorrect: false },
        ],
      },
    ]);
    expect(await screen.findByText('Düzenleme sayfası')).toBeTruthy();
  });
});
