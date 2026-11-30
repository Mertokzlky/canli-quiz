import { MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { warmUpServer } from './lib/api';
import { initTheme } from './lib/theme';
import './index.css';

// Oyuncu PIN'i yazarken uyuyan sunucu arka planda uyanmaya başlasın.
warmUpServer();
initTheme();

// Yeni sürüm yayınlanınca açık sekmeler eski sayfa parçalarını bulamaz. Bir kez kendiliğinden
// yenilenir; yine olmazsa hata ekranı "Site güncellendi" der (döngüye girmemek için 1 dakika arayla).
window.addEventListener('vite:preloadError', (event) => {
  const key = 'canli-quiz:surum-yenilendi';
  try {
    const last = Number(sessionStorage.getItem(key) ?? 0);
    if (Date.now() - last < 60_000) return;
    sessionStorage.setItem(key, String(Date.now()));
  } catch {
    return;
  }
  event.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
);
