import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { PublicUser } from '@canli-quiz/shared';
import { api, ApiRequestError, tokenStore } from '../lib/api';
import { AuthProvider } from '../lib/auth';
import { AccountPage } from './Account';

const user = (extra: Partial<PublicUser> = {}): PublicUser => ({
  id: 'u1',
  email: 'deniz@example.com',
  displayName: 'Deniz',
  isDemo: false,
  ...extra,
});

function renderAccount(me: PublicUser) {
  tokenStore.set('test-token');
  vi.spyOn(api, 'me').mockResolvedValue(me);
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/hesap']}>
        <Routes>
          <Route path="/hesap" element={<AccountPage />} />
          <Route path="/" element={<p>Ana sayfa</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('hesap sayfası', () => {
  it('adı değiştirir ve kaydedildiğini gösterir', async () => {
    const update = vi
      .spyOn(api, 'updateProfile')
      .mockResolvedValue(user({ displayName: 'Deniz Y' }));
    const u = userEvent.setup();
    renderAccount(user());

    const name = await screen.findByLabelText('Adın');
    await u.clear(name);
    await u.type(name, 'Deniz Y');
    await u.click(screen.getByRole('button', { name: 'Adı kaydet' }));

    expect(update).toHaveBeenCalledWith({ displayName: 'Deniz Y' });
    expect(await screen.findByText('Kaydedildi ✓')).toBeTruthy();
  });

  it('yeni şifreler uyuşmazsa sunucuya gitmeden uyarır', async () => {
    const change = vi.spyOn(api, 'changePassword');
    const u = userEvent.setup();
    renderAccount(user());

    await u.type(await screen.findByLabelText('Mevcut şifre'), 'eski-sifre-123');
    await u.type(screen.getByLabelText('Yeni şifre'), 'yeni-sifre-456');
    await u.type(screen.getByLabelText('Yeni şifre (tekrar)'), 'yeni-sifre-457');
    await u.click(screen.getByRole('button', { name: 'Şifreyi değiştir' }));

    expect(screen.getByText('Yeni şifreler birbiriyle aynı değil')).toBeTruthy();
    expect(change).not.toHaveBeenCalled();
  });

  it('yanlış mevcut şifrede alanın altında hata gösterir, oturumu kapatmaz', async () => {
    vi.spyOn(api, 'changePassword').mockRejectedValue(
      new ApiRequestError(400, 'Mevcut şifre hatalı', { currentPassword: 'Mevcut şifre hatalı' }),
    );
    const u = userEvent.setup();
    renderAccount(user());

    await u.type(await screen.findByLabelText('Mevcut şifre'), 'yanlis-sifre');
    await u.type(screen.getByLabelText('Yeni şifre'), 'yeni-sifre-456');
    await u.type(screen.getByLabelText('Yeni şifre (tekrar)'), 'yeni-sifre-456');
    await u.click(screen.getByRole('button', { name: 'Şifreyi değiştir' }));

    // Alan hatası sadece alanın altında, bir kez görünür.
    expect(await screen.findAllByText('Mevcut şifre hatalı')).toHaveLength(1);
    expect(screen.getByLabelText('Mevcut şifre').getAttribute('aria-invalid')).toBe('true');
    expect(tokenStore.get()).toBe('test-token');
  });

  it('hesabı silmek için şifre ister, silince çıkış yapıp ana sayfaya döner', async () => {
    const remove = vi.spyOn(api, 'deleteAccount').mockResolvedValue(undefined);
    const u = userEvent.setup();
    renderAccount(user());

    await u.click(await screen.findByRole('button', { name: 'Hesabımı sil' }));
    await u.click(screen.getByRole('button', { name: 'Hesabımı kalıcı olarak sil' }));
    expect(screen.getByText('Hesabını silmek için şifreni gir')).toBeTruthy();
    expect(remove).not.toHaveBeenCalled();

    await u.type(screen.getByLabelText('Onaylamak için şifren'), 'gizli-sifre-123');
    await u.click(screen.getByRole('button', { name: 'Hesabımı kalıcı olarak sil' }));

    expect(remove).toHaveBeenCalledWith({ password: 'gizli-sifre-123' });
    expect(await screen.findByText('Ana sayfa')).toBeTruthy();
    expect(tokenStore.get()).toBeNull();
  });

  it('demo hesabında şifre formu yerine bilgi gösterir, şifresiz silinir', async () => {
    const remove = vi.spyOn(api, 'deleteAccount').mockResolvedValue(undefined);
    const u = userEvent.setup();
    renderAccount(user({ displayName: 'Misafir', isDemo: true }));

    expect(await screen.findByText(/Demo hesabının şifresi yoktur/)).toBeTruthy();
    expect(screen.queryByLabelText('Mevcut şifre')).toBeNull();
    expect(screen.queryByLabelText('E-posta')).toBeNull();

    await u.click(screen.getByRole('button', { name: 'Hesabımı sil' }));
    expect(screen.queryByLabelText('Onaylamak için şifren')).toBeNull();
    await u.click(screen.getByRole('button', { name: 'Hesabımı kalıcı olarak sil' }));
    expect(remove).toHaveBeenCalledWith({});
  });
});
