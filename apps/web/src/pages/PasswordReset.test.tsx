import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiRequestError, tokenStore } from '../lib/api';
import { AuthProvider } from '../lib/auth';
import { resetFeaturesCache } from '../lib/features';
import { AuthPage } from './Auth';
import { ForgotPasswordPage } from './ForgotPassword';
import { ResetPasswordPage } from './ResetPassword';

function renderAt(path: string) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/giris" element={<AuthPage mode="login" />} />
          <Route path="/sifremi-unuttum" element={<ForgotPasswordPage />} />
          <Route path="/sifre-sifirla" element={<ResetPasswordPage />} />
          <Route path="/panel" element={<p>Panel</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

afterEach(() => {
  resetFeaturesCache();
  window.history.replaceState(null, '', '/');
});

describe('şifremi unuttum', () => {
  it('giriş sayfasındaki bağlantı sadece e-posta gönderimi açıksa görünür', async () => {
    vi.spyOn(api, 'features').mockResolvedValue({ passwordReset: true });
    renderAt('/giris');
    expect(await screen.findByRole('link', { name: 'Şifremi unuttum' })).toBeTruthy();
  });

  it('e-posta gönderimi kapalıysa bağlantı görünmez', async () => {
    const features = vi.spyOn(api, 'features').mockResolvedValue({ passwordReset: false });
    renderAt('/giris');
    await vi.waitFor(() => expect(features).toHaveBeenCalled());
    expect(screen.queryByRole('link', { name: 'Şifremi unuttum' })).toBeNull();
  });

  it('e-postayı gönderir ve kayıtlı olup olmadığını belli etmeyen bir mesaj gösterir', async () => {
    const forgot = vi.spyOn(api, 'forgotPassword').mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    renderAt('/sifremi-unuttum');

    await user.type(screen.getByLabelText('E-posta'), 'Ayse@Example.com');
    await user.click(screen.getByRole('button', { name: 'Sıfırlama bağlantısı gönder' }));

    expect(forgot).toHaveBeenCalledWith({ email: 'ayse@example.com' });
    expect((await screen.findByRole('status')).textContent).toMatch(/ile kayıtlı bir hesap varsa/);
  });
});

describe('yeni şifre belirleme', () => {
  it('bağlantıdaki anahtarı okur, adresten siler ve yeni şifreyle giriş yaptırır', async () => {
    window.history.replaceState(null, '', '/sifre-sifirla#gizli-anahtar-1234567890abcdef');
    const reset = vi.spyOn(api, 'resetPassword').mockResolvedValue({
      token: 'yeni-token',
      user: { id: 'u1', email: 'a@example.com', displayName: 'Ayşe', isDemo: false },
    });
    const user = userEvent.setup();
    renderAt('/sifre-sifirla');

    expect(window.location.hash).toBe('');
    await user.type(screen.getByLabelText('Yeni şifre'), 'yepyeni-sifre-456');
    await user.type(screen.getByLabelText('Yeni şifre (tekrar)'), 'yepyeni-sifre-456');
    await user.click(screen.getByRole('button', { name: 'Şifreyi kaydet' }));

    expect(reset).toHaveBeenCalledWith({
      token: 'gizli-anahtar-1234567890abcdef',
      password: 'yepyeni-sifre-456',
    });
    expect(await screen.findByText('Panel')).toBeTruthy();
    expect(tokenStore.get()).toBe('yeni-token');
  });

  it('süresi dolmuş bağlantıda yeni bağlantı istemeyi önerir', async () => {
    window.history.replaceState(null, '', '/sifre-sifirla#eski-anahtar-1234567890abcdef');
    vi.spyOn(api, 'resetPassword').mockRejectedValue(
      new ApiRequestError(400, 'Bu bağlantı geçersiz ya da süresi dolmuş.'),
    );
    const user = userEvent.setup();
    renderAt('/sifre-sifirla');

    await user.type(screen.getByLabelText('Yeni şifre'), 'yepyeni-sifre-456');
    await user.type(screen.getByLabelText('Yeni şifre (tekrar)'), 'yepyeni-sifre-456');
    await user.click(screen.getByRole('button', { name: 'Şifreyi kaydet' }));

    expect(await screen.findByText(/süresi dolmuş/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Yeni bağlantı iste' })).toBeTruthy();
  });

  it('anahtar yoksa ne yapılacağını söyler', () => {
    renderAt('/sifre-sifirla');
    expect(screen.getByRole('heading', { name: 'Bağlantı eksik' })).toBeTruthy();
  });
});
