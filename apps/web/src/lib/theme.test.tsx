import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeChooser, ThemeToggle } from '../components/ThemeToggle';
import { initTheme, isDarkTheme, setThemePreference, THEME_STORAGE_KEY } from './theme';

const isDark = () => document.documentElement.classList.contains('dark');

afterEach(() => {
  setThemePreference('system');
});

describe('tema', () => {
  it('seçimi uygular ve tarayıcıda hatırlar; "sistem" kaydı siler', () => {
    setThemePreference('dark');
    expect(isDark()).toBe(true);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    setThemePreference('light');
    expect(isDark()).toBe(false);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');

    setThemePreference('system');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('"sistem" tercihinde cihazın koyu tema ayarını izler', () => {
    let listener: (() => void) | null = null;
    const query = {
      matches: true,
      addEventListener: (_: string, fn: () => void) => (listener = fn),
    };
    vi.spyOn(window, 'matchMedia').mockReturnValue(query as unknown as MediaQueryList);

    initTheme();
    expect(isDarkTheme('system')).toBe(true);
    expect(isDark()).toBe(true);

    // Cihaz açık temaya geçerse sayfa da geçer.
    query.matches = false;
    act(() => listener?.());
    expect(isDark()).toBe(false);
  });

  it('üst menüdeki düğme ve hesap sayfasındaki seçim temayı değiştirir', async () => {
    const user = userEvent.setup();
    setThemePreference('light');
    render(
      <>
        <ThemeToggle />
        <ThemeChooser />
      </>,
    );

    await user.click(screen.getByRole('button', { name: 'Koyu temaya geç' }));
    expect(isDark()).toBe(true);
    expect(screen.getByRole('button', { name: 'Açık temaya geç' })).toBeTruthy();
    expect((screen.getByRole('radio', { name: /Koyu/ }) as HTMLInputElement).checked).toBe(true);

    await user.click(screen.getByRole('radio', { name: /Açık/ }));
    expect(isDark()).toBe(false);
  });
});
