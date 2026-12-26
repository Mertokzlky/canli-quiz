import { test as base, devices, expect, type Browser, type Page } from '@playwright/test';

/** Seed'deki "Genel Kültür" quizinin soruları ve doğru cevapları, sorulma sırasıyla. */
export const GENERAL_KNOWLEDGE = [
  { text: "Türkiye'nin başkenti hangi şehirdir?", correct: 'Ankara', wrong: 'Bursa' },
  { text: 'Güneş sistemindeki en büyük gezegen hangisidir?', correct: 'Jüpiter', wrong: 'Mars' },
  {
    text: '"Mona Lisa" tablosunun ressamı kimdir?',
    correct: 'Leonardo da Vinci',
    wrong: 'Picasso',
  },
  { text: "Suyun deniz seviyesinde kaynama noktası kaç °C'dir?", correct: '100', wrong: '90' },
  { text: 'Hangisi bir memeli hayvandır?', correct: 'Yunus', wrong: 'Penguen' },
  { text: "Dünya'nın tek doğal uydusu Ay'dır.", correct: 'Doğru', wrong: 'Yanlış' },
  { text: 'Bir yılda kaç ay 31 gün çeker?', correct: '7', wrong: '5' },
] as const;

/** Test sırasında herhangi bir ekranda JavaScript hatası çıkarsa testi başarısız sayar. */
export const test = base.extend<{ pageErrors: string[] }>({
  pageErrors: [
    async ({ browser }, use) => {
      const errors: string[] = [];
      browser.on('context', (context) =>
        context.on('weberror', (e) => errors.push(e.error().stack ?? String(e.error()))),
      );
      await use(errors);
      expect(errors, 'Sayfada JavaScript hatası çıktı').toEqual([]);
    },
    { auto: true },
  ],
});

/** Kayıt olmadan demo hesabı açar, "Genel Kültür" için lobiyi kurar ve PIN'i döner. */
export async function openLobby(host: Page): Promise<string> {
  await host.goto('/');
  await host.getByRole('button', { name: 'Kayıt olmadan dene' }).first().click();
  await expect(host).toHaveURL(/\/panel$/);
  await host
    .getByRole('listitem')
    .filter({ hasText: 'Genel Kültür' })
    .first()
    .getByRole('link', { name: 'Başlat' })
    .click();

  const label = await host.getByLabel(/^Oyun PIN'i:/).getAttribute('aria-label');
  const pin = label!.replace(/\D/g, '');
  expect(pin).toMatch(/^\d{6}$/);
  return pin;
}

/** Yeni bir telefondan ana sayfaya girer, PIN ve takma adla oyuna katılır. */
export async function joinFromPhone(browser: Browser, pin: string, nickname: string) {
  const context = await browser.newContext(devices['Pixel 7']);
  const phone = await context.newPage();
  await phone.goto('/');
  await phone.getByPlaceholder("Oyun PIN'i").fill(pin);
  await phone.getByPlaceholder("Oyun PIN'i").press('Enter');
  await phone.getByLabel('Takma adın').fill(nickname);
  await phone.getByRole('button', { name: 'Oyuna katıl' }).click();
  await expect(phone.getByRole('heading', { name: 'Oyundasın!' })).toBeVisible();
  return phone;
}

/** "1.234" gibi Türkçe yazılmış bir puanı sayıya çevirir. */
export function parsePoints(text: string): number {
  return Number(text.replace(/\D/g, ''));
}
