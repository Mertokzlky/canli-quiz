import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AwardCards, MyAwards } from './Awards';

const winner = (nickname: string, isBot = false) => ({
  playerId: nickname,
  nickname,
  avatar: { emoji: '🦊', color: 'violet' } as const,
  isBot,
});

describe('günün enleri', () => {
  it('kazananları, değeri ve sığmayan kişi sayısını gösterir', () => {
    render(
      <AwardCards
        awards={[
          { type: 'fastest', value: 1430, winnerCount: 1, winners: [winner('Pikselcan', true)] },
          {
            type: 'perfect',
            value: 7,
            winnerCount: 5,
            winners: [winner('Ayşe'), winner('Mehmet'), winner('Can')],
          },
        ]}
      />,
    );
    const section = within(screen.getByRole('region', { name: 'Günün enleri' }));
    expect(section.getByText('1,4 saniyede doğru cevap')).toBeTruthy();
    expect(section.getByRole('img', { name: 'Bot' })).toBeTruthy();
    expect(section.getByText('7 sorunun hepsi doğru')).toBeTruthy();
    expect(section.getByText('+2 kişi')).toBeTruthy();
  });

  it('ödül yoksa hiçbir şey göstermez', () => {
    const { container } = render(
      <>
        <AwardCards awards={[]} />
        <MyAwards awards={[]} />
      </>,
    );
    expect(container.innerHTML).toBe('');
  });

  it('oyuncuya kendi ödülünü gösterir', () => {
    render(<MyAwards awards={[{ type: 'streak', value: 4 }]} />);
    expect(screen.getByText('4 soru üst üste doğru')).toBeTruthy();
  });
});
