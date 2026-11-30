import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import type { Avatar } from '@canli-quiz/shared';
import { AvatarPicker, initialAvatar, rememberAvatar } from './AvatarPicker';

function Harness({ start }: { start: Avatar }) {
  const [value, setValue] = useState(start);
  return (
    <>
      <AvatarPicker value={value} onChange={setValue} />
      <output>{`${value.emoji} ${value.color}`}</output>
    </>
  );
}

describe('avatar seçimi', () => {
  it('emoji ve rengi ayrı ayrı seçtirir', async () => {
    const user = userEvent.setup();
    render(<Harness start={{ emoji: '🦊', color: 'violet' }} />);

    await user.click(screen.getByLabelText('Avatar 🐼'));
    expect(screen.getByRole('status').textContent).toBe('🐼 violet');
    await user.click(screen.getByLabelText('Yeşil'));
    expect(screen.getByRole('status').textContent).toBe('🐼 emerald');
    expect((screen.getByLabelText('Avatar 🐼') as HTMLInputElement).checked).toBe(true);
  });

  it('son seçimi hatırlar, bozuk kayıtta geçerli bir öneri verir', () => {
    rememberAvatar({ emoji: '🦄', color: 'fuchsia' });
    expect(initialAvatar()).toEqual({ emoji: '🦄', color: 'fuchsia' });

    localStorage.setItem('canli-quiz:avatar', '{"emoji":"💩","color":"#f00"}');
    const fallback = initialAvatar();
    expect(fallback.emoji).not.toBe('💩');
    expect(fallback.color).not.toBe('#f00');
  });
});
