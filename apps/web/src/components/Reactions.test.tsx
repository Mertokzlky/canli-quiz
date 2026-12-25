import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REACTION_COOLDOWN_MS, type ReactionCounts } from '@canli-quiz/shared';

const mocks = vi.hoisted(() => ({
  request: vi.fn(() => Promise.resolve({ ok: true, data: undefined })),
  listeners: new Set<(counts: ReactionCounts) => void>(),
}));
vi.mock('../lib/socket', () => ({
  request: mocks.request,
  socket: {
    on: (_event: string, fn: (counts: ReactionCounts) => void) => mocks.listeners.add(fn),
    off: (_event: string, fn: (counts: ReactionCounts) => void) => mocks.listeners.delete(fn),
  },
}));

import { ReactionBar, ReactionOverlay } from './Reactions';

beforeEach(() => {
  vi.useFakeTimers();
  mocks.request.mockClear();
});
afterEach(() => vi.useRealTimers());

describe('emoji tepkileri', () => {
  it('seçilen tepkiyi gönderir ve arka arkaya basmayı kısa süre engeller', () => {
    render(<ReactionBar pin="123456" />);
    const clap = screen.getByRole('button', { name: 'Alkış gönder' });
    fireEvent.click(clap);
    fireEvent.click(clap);
    expect(mocks.request).toHaveBeenCalledTimes(1);
    expect(mocks.request).toHaveBeenCalledWith('player:react', { pin: '123456', emoji: '👏' });

    act(() => void vi.advanceTimersByTime(REACTION_COOLDOWN_MS));
    fireEvent.click(screen.getByRole('button', { name: 'Gülme gönder' }));
    expect(mocks.request).toHaveBeenCalledTimes(2);
  });

  it('gelen tepkileri çizer ama kalabalıkta ekranı doldurmaz', () => {
    const { unmount } = render(<ReactionOverlay />);
    const push = (counts: ReactionCounts) =>
      act(() => mocks.listeners.forEach((listener) => listener(counts)));
    push({ '👏': 2, '😂': 1 });
    const overlay = screen.getByTestId('tepkiler');
    expect(overlay.children).toHaveLength(3);
    for (let i = 0; i < 10; i++) push({ '🔥': 400 });
    expect(overlay.children).toHaveLength(60);
    unmount();
    expect(mocks.listeners.size).toBe(0);
  });
});
