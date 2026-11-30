import { useSyncExternalStore } from 'react';

/**
 * Panel sayfalarının teması. "system" işletim sisteminin açık/koyu ayarını izler. Seçim tarayıcıda
 * saklanır; index.html'deki küçük betik aynı anahtarı sayfa çizilmeden önce okur, böylece koyu
 * temada açılışta beyaz bir an görünmez.
 */
export type ThemePreference = 'system' | 'light' | 'dark';

export const THEME_STORAGE_KEY = 'canli-quiz:tema';
const listeners = new Set<() => void>();

function readPreference(): ThemePreference {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    if (value === 'light' || value === 'dark') return value;
  } catch {
    // Depolama kapalı: sistem ayarı.
  }
  return 'system';
}

let preference: ThemePreference = readPreference();

const systemQuery = () =>
  typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

/** Tercihe göre şu an koyu tema mı kullanılıyor? */
export function isDarkTheme(pref: ThemePreference = preference): boolean {
  if (pref === 'system') return systemQuery()?.matches ?? false;
  return pref === 'dark';
}

function apply() {
  document.documentElement.classList.toggle('dark', isDarkTheme());
  listeners.forEach((listener) => listener());
}

export function setThemePreference(next: ThemePreference) {
  preference = next;
  try {
    if (next === 'system') localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Tercih sadece bu sayfa açıkken geçerli olur.
  }
  apply();
}

/** Uygulama açılırken çağrılır: temayı uygular ve sistem ayarı değişirse izler. */
export function initTheme() {
  apply();
  systemQuery()?.addEventListener('change', () => {
    if (preference === 'system') apply();
  });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Seçili tercih ve şu an koyu tema olup olmadığı. */
export function useTheme(): { preference: ThemePreference; dark: boolean } {
  const pref = useSyncExternalStore(subscribe, () => preference);
  const dark = useSyncExternalStore(subscribe, () =>
    document.documentElement.classList.contains('dark'),
  );
  return { preference: pref, dark };
}
