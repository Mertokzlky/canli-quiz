import { expect } from '@playwright/test';
import { GENERAL_KNOWLEDGE, joinFromPhone, openLobby, parsePoints, test } from './helpers';

test('botlu bir oyun lobiden podyuma kadar oynanır', async ({ page: host, browser }) => {
  const pin = await openLobby(host);
  const players = host.getByRole('region', { name: 'Katılan oyuncular' });
  await expect(players.getByRole('button', { name: 'Oyunu başlat' })).toBeDisabled();

  await players.getByRole('button', { name: '5 bot ekle' }).click();
  const phone = await joinFromPhone(browser, pin, 'Ayşe');
  await expect(players.getByRole('button', { name: /oyuncusunu çıkar$/ })).toHaveCount(6);
  await expect(players.getByText('Ayşe')).toBeVisible();
  await players.getByRole('button', { name: 'Oyunu başlat' }).click();

  const total = GENERAL_KNOWLEDGE.length;
  let score = 0;
  for (const [i, question] of GENERAL_KNOWLEDGE.entries()) {
    await test.step(`Soru ${i + 1}: ${question.text}`, async () => {
      await expect(host.getByRole('heading', { name: question.text })).toBeVisible();
      await expect(host.getByText(`Soru ${i + 1} / ${total}`)).toBeVisible();
      await phone.getByRole('button', { name: question.correct, exact: true }).click();

      // Tek gerçek oyuncu cevap verince botlar da hızlanır ve cevap kendiliğinden açıklanır.
      await expect(phone.getByRole('heading', { name: 'Doğru!' })).toBeVisible();
      await expect(host.getByLabel('Doğru cevap')).toBeVisible();
      await expect(host.getByText('6 / 6')).toBeVisible();
      const points = parsePoints(await phone.getByText(/^\+[\d.]+$/).innerText());
      expect(points).toBeGreaterThan(0);
      score += points;

      if (i === 0) {
        await phone.getByRole('button', { name: 'Alkış gönder' }).click();
        await expect(host.getByTestId('tepkiler')).toContainText('👏');
      }
      if (i < total - 1) {
        await host.getByRole('button', { name: 'Devam' }).click();
        await expect(host.getByRole('heading', { name: 'Sıralama' })).toBeVisible();
        await expect(phone.getByText(/\. sıradasın/)).toBeVisible();
        await host.getByRole('button', { name: 'Sonraki soru' }).click();
      } else {
        await host.getByRole('button', { name: 'Sonuçlar' }).click();
      }
    });
  }

  await test.step('Podyum ve günün enleri', async () => {
    await expect(host.getByRole('heading', { name: 'Oyun bitti!' })).toBeVisible();
    await expect(host.getByRole('region', { name: 'Günün enleri' })).toContainText(
      'En hızlı cevap',
    );
    await expect(phone.getByRole('heading', { name: 'Oyun bitti!' })).toBeVisible();
    // Soru soru kazanılan puanların toplamı, oyun sonundaki puanla aynı olmalı.
    await expect(phone.getByRole('banner')).toContainText(`${score.toLocaleString('tr-TR')} puan`);
    // Bütün soruları bilen oyuncu bu iki ödülü botlar ne yaparsa yapsın kazanır.
    const myAwards = phone.getByRole('list', { name: 'Kazandığın ödüller' });
    await expect(myAwards).toContainText('Hiç yanlış yapmadı');
    await expect(myAwards).toContainText('En uzun seri');
  });

  await test.step('Oyun geçmişe botlar olmadan yazılır', async () => {
    await host.getByRole('link', { name: 'Panele dön' }).click();
    await expect(host.getByText(/· 1 oyuncu · 🥇 Ayşe/)).toBeVisible();
  });
});

test('sayfasını yenileyen oyuncu ve sunucu oyuna kaldığı yerden döner', async ({
  page: host,
  browser,
}) => {
  const [first, second] = GENERAL_KNOWLEDGE;
  const pin = await openLobby(host);
  const ayse = await joinFromPhone(browser, pin, 'Ayşe');
  const mehmet = await joinFromPhone(browser, pin, 'Mehmet');
  await host.getByRole('button', { name: 'Oyunu başlat' }).click();

  // Cevap verdikten sonra yenileyen oyuncu ikinci kez cevap veremez.
  await ayse.getByRole('button', { name: first.correct, exact: true }).click();
  await expect(ayse.getByRole('heading', { name: 'Cevabın alındı' })).toBeVisible();
  await ayse.reload();
  await expect(ayse.getByRole('heading', { name: 'Cevabın alındı' })).toBeVisible();

  await host.reload();
  await expect(host.getByRole('heading', { name: first.text })).toBeVisible();
  await expect(host.getByText('1 / 2')).toBeVisible();

  await mehmet.getByRole('button', { name: first.wrong, exact: true }).click();
  await expect(ayse.getByRole('heading', { name: 'Doğru!' })).toBeVisible();
  await expect(mehmet.getByRole('heading', { name: 'Yanlış' })).toBeVisible();

  await host.getByRole('button', { name: 'Devam' }).click();
  await host.getByRole('button', { name: 'Sonraki soru' }).click();
  await expect(mehmet.getByText(second.text)).toBeVisible();

  // Oyunu yarıda bitirmek de herkesi sonuç ekranına götürür.
  host.once('dialog', (dialog) => void dialog.accept());
  await host.getByRole('button', { name: 'Oyunu bitir' }).click();
  await expect(ayse.getByText('1.', { exact: true }).first()).toBeVisible();
  await expect(ayse.getByRole('heading', { name: 'Oyun bitti!' })).toBeVisible();
  await expect(mehmet.getByRole('banner')).toContainText('0 puan');
});

test('otomatik geçişte oyun kendiliğinden ilerler ve cevap açıklaması görünür', async ({
  page: host,
  browser,
}) => {
  const [first, second] = GENERAL_KNOWLEDGE;
  const explanation = "Ankara, 13 Ekim 1923'te başkent oldu.";
  const pin = await openLobby(host);
  await host.getByText('Şıkları karıştır').click();
  await host.getByText('Otomatik geç').click();
  await expect(host.getByLabel('Şıkları karıştır')).toBeChecked();
  await expect(host.getByLabel('Otomatik geç')).toBeChecked();
  const phone = await joinFromPhone(browser, pin, 'Ayşe');
  await host.getByRole('button', { name: 'Oyunu başlat' }).click();

  await expect(phone.getByText(first.text)).toBeVisible();
  await expect(host.getByText(explanation)).toBeHidden();
  await phone.getByRole('button', { name: first.correct, exact: true }).click();
  await expect(host.getByText(explanation)).toBeVisible();
  await expect(phone.getByText(explanation)).toBeVisible();

  // Durdurulunca geri sayım kaybolur, yeniden başlatılınca sunucu hiç dokunmadan oyun ilerler.
  await host.getByRole('button', { name: 'Otomatik geçişi durdur' }).click();
  await expect(host.getByTestId('otomatik-geri-sayim')).toBeHidden();
  await host.getByRole('button', { name: 'Otomatik geçişi başlat' }).click();
  await expect(host.getByTestId('otomatik-geri-sayim')).toBeVisible();
  await expect(host.getByRole('heading', { name: 'Sıralama' })).toBeVisible({ timeout: 15_000 });
  await expect(host.getByRole('heading', { name: second.text })).toBeVisible();
});
