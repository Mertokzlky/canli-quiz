import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_GAME_SETTINGS, type GameSettings } from '@canli-quiz/shared';
import {
  AutoAdvanceToggle,
  GameSettingsPanel,
  rememberGameSettings,
  savedGameSettings,
} from './GameSettings';

beforeEach(() => localStorage.clear());

describe('oyun ayarları', () => {
  it('her ayar diğerlerini bozmadan açılıp kapanır', async () => {
    const changes = vi.fn();
    function Lobby() {
      const [value, setValue] = useState<GameSettings>(DEFAULT_GAME_SETTINGS);
      return (
        <GameSettingsPanel
          value={value}
          disabled={false}
          onChange={(next) => {
            changes(next);
            setValue(next);
          }}
        />
      );
    }
    const u = userEvent.setup();
    render(<Lobby />);
    await u.click(screen.getByRole('checkbox', { name: 'Soruları karıştır' }));
    await u.click(screen.getByRole('checkbox', { name: 'Otomatik geç' }));
    await u.click(screen.getByRole('checkbox', { name: 'Soruları karıştır' }));
    expect(changes.mock.calls.map(([s]) => s)).toEqual([
      { shuffleQuestions: true, shuffleChoices: false, autoAdvance: false },
      { shuffleQuestions: true, shuffleChoices: false, autoAdvance: true },
      { shuffleQuestions: false, shuffleChoices: false, autoAdvance: true },
    ]);
  });

  it('son seçim hatırlanır, bozuk kayıt varsayılana döner', () => {
    expect(savedGameSettings()).toEqual(DEFAULT_GAME_SETTINGS);
    const chosen = { shuffleQuestions: true, shuffleChoices: true, autoAdvance: false };
    rememberGameSettings(chosen);
    expect(savedGameSettings()).toEqual(chosen);
    localStorage.setItem('canli-quiz:oyun-ayarlari', '{"autoAdvance":"evet"}');
    expect(savedGameSettings()).toEqual(DEFAULT_GAME_SETTINGS);
    localStorage.setItem('canli-quiz:oyun-ayarlari', 'bozuk{');
    expect(savedGameSettings()).toEqual(DEFAULT_GAME_SETTINGS);
  });

  it('oyun sırasındaki düğme yapacağı işi söyler', () => {
    const { rerender } = render(<AutoAdvanceToggle enabled disabled={false} onToggle={() => {}} />);
    expect(screen.getByRole('button', { name: 'Otomatik geçişi durdur' })).toBeTruthy();
    rerender(<AutoAdvanceToggle enabled={false} disabled={false} onToggle={() => {}} />);
    expect(screen.getByRole('button', { name: 'Otomatik geçişi başlat' })).toBeTruthy();
  });
});
