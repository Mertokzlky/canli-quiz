import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { setServerWaking } from '../lib/serverStatus';
import { AuthProvider } from '../lib/auth';
import { NotFoundPage } from '../pages/NotFound';
import { ErrorBoundary } from './ErrorBoundary';
import { ServerWakeBanner } from './ServerWakeBanner';

function Boom({ error }: { error: Error }): never {
  throw error;
}

describe('hata ekranı', () => {
  it('çöken sayfa yerine anlaşılır bir ekran gösterir, adres değişince toparlanır', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender } = render(
      <ErrorBoundary resetKey="/a">
        <Boom error={new Error('beklenmedik')} />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('heading', { name: 'Bir şeyler ters gitti' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sayfayı yenile' })).toBeTruthy();

    rerender(
      <ErrorBoundary resetKey="/b">
        <p>Diğer sayfa</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText('Diğer sayfa')).toBeTruthy();
  });

  it('yeni sürüm yüzünden sayfa parçası yüklenemezse "güncellendi" der', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <Boom
          error={new TypeError('Failed to fetch dynamically imported module: /assets/Panel-abc.js')}
        />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('heading', { name: 'Site güncellendi' })).toBeTruthy();
  });
});

describe('404 sayfası', () => {
  it('ana sayfaya dönüş bağlantısı verir', () => {
    render(
      <AuthProvider>
        <MemoryRouter>
          <NotFoundPage />
        </MemoryRouter>
      </AuthProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Bu sayfa bulunamadı' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ana sayfaya dön' }).getAttribute('href')).toBe('/');
    // Giriş yapılmamışken panel bağlantısı gösterilmez.
    expect(screen.queryByRole('link', { name: 'Panelim' })).toBeNull();
  });
});

describe('sunucu uyanıyor şeridi', () => {
  it('sunucu uyanırken görünür, uyanınca kaybolur', () => {
    render(<ServerWakeBanner />);
    expect(screen.queryByText(/Sunucu uyanıyor/)).toBeNull();
    act(() => setServerWaking(true));
    expect(screen.getByRole('status').textContent).toMatch('Sunucu uyanıyor');
    act(() => setServerWaking(false));
    expect(screen.queryByText(/Sunucu uyanıyor/)).toBeNull();
  });
});
