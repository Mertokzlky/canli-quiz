import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { resetFeaturesCache } from '../lib/features';
import { setServerWaking } from '../lib/serverStatus';

// Her testten sonra ekranı ve tarayıcı depolamasını temizle.
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
  setServerWaking(false);
  resetFeaturesCache();
});

// jsdom'da olmayan tarayıcı özellikleri (animasyon kütüphanesi "hareketi azalt" ayarını okur).
if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}
