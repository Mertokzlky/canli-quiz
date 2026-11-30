import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Logo } from '../components/Logo';
import { buttonClass, Card } from '../components/ui';
import { DEMO_ACCOUNT_TTL_HOURS, PASSWORD_RESET_TTL_MINUTES } from '@canli-quiz/shared';

const REPO_URL = 'https://github.com/Mertokzlky/canli-quiz';

export function PrivacyPage() {
  return (
    <div className="bg-app theme-scope min-h-screen">
      <header className="border-b border-slate-200/70 bg-white/75 backdrop-blur-lg">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/" aria-label="Canlı Quiz ana sayfası" className="rounded-lg">
            <Logo size={30} />
          </Link>
          <Link to="/" className={buttonClass('ghost', 'sm')}>
            ← Ana sayfa
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Gizlilik</h1>
        <p className="mt-2 text-slate-500">Son güncelleme: 29 Kasım 2026</p>

        <Card className="mt-6 p-5 sm:p-6">
          <p className="text-lg font-semibold text-slate-800">Kısaca</p>
          <ul className="mt-3 grid gap-2 text-slate-700 sm:grid-cols-2">
            <Summary icon="🚫">Reklam, çerez ya da takip aracı yok</Summary>
            <Summary icon="🔒">Şifren geri çözülemeyecek şekilde saklanır</Summary>
            <Summary icon="📱">Oyuncular hesap açmadan katılır</Summary>
            <Summary icon="🤝">Bilgilerin satılmaz, kimseyle paylaşılmaz</Summary>
          </ul>
        </Card>

        <div className="mt-8 space-y-8 leading-relaxed text-slate-700">
          <Section title="Hesap açınca saklananlar">
            <p>
              Adın, e-posta adresin ve şifren. Şifren düz metin olarak değil, bcrypt ile geri
              çözülemeyecek şekilde saklanır; biz dahil kimse göremez. E-posta adresin giriş yapman
              ve sadece sen istersen "Şifremi unuttum" bağlantısını göndermek için kullanılır; bunun
              dışında sana e-posta gönderilmez. Sıfırlama e-postaları bir e-posta sağlayıcısı
              (Gmail) üzerinden gider ve bağlantı {PASSWORD_RESET_TTL_MINUTES} dakika sonra geçersiz
              olur.
            </p>
            <p>
              Hazırladığın quizler ve sunucusu olduğun oyunların sonuçları da hesabında durur. Bir
              quizi "herkese açık" yaparsan başlığı, soruları ve adın diğer kullanıcılara görünür;
              doğru cevaplar gösterilmez, ama quizi kopyalayan kişi kopyasında görür.
            </p>
          </Section>

          <Section title="Oyunculardan saklananlar">
            <p>
              Oyuna katılmak için hesap gerekmez. Yazdığın takma ad ve seçtiğin avatar oyun
              sırasında diğer oyunculara görünür; avatar veritabanına kaydedilmez. Oyun bitince
              takma adın, puanın, doğru cevap sayın ve sıran o oyunun sonucu olarak oyunu yöneten
              kişinin hesabına kaydedilir. Bunun dışında oyuncular hakkında bir şey saklanmaz.
            </p>
          </Section>

          <Section title="Tarayıcında tutulanlar">
            <p>
              Çerez kullanılmaz. Tarayıcının kendi deposunda sadece şunlar tutulur: giriş yaptığında
              oturum anahtarın (7 gün geçerlidir, çıkış yapınca silinir), ses açık mı kapalı mı
              tercihin, açık/koyu tema seçimin, bir sonraki oyunda hazır gelsin diye son seçtiğin
              avatar ve bir oyundayken sayfa yenilenirse aynı oyuncu olarak dönebilmen için geçici
              bir anahtar (sekme kapanınca silinir).
            </p>
          </Section>

          <Section title="Teknik kayıtlar">
            <p>
              Kötüye kullanımı önlemek için (ör. çok sayıda hatalı giriş ya da PIN denemesi) IP
              adresin kısa süreliğine sunucunun belleğinde tutulur, veritabanına yazılmaz. Site
              Vercel (arayüz), Render (sunucu) ve Neon (veritabanı) üzerinde çalışır; bu hizmetler
              çalışmaları için standart erişim kayıtları tutabilir.
            </p>
            <p>
              Quiz hazırlayanlar sorulara başka bir sitedeki görselin adresini ekleyebilir. Bu
              görseller o siteden yüklenir, yani o site IP adresini görebilir. Görseller hangi
              sayfadan açıldığı bilgisi gönderilmeden yüklenir.
            </p>
          </Section>

          <Section title="Demo hesapları">
            <p>
              "Kayıt olmadan dene" ile açılan hesaplara e-posta ya da şifre girilmez. Bu hesaplar ve
              içlerinde hazırlanan quizler, oynanan oyunların sonuçlarıyla birlikte{' '}
              {DEMO_ACCOUNT_TTL_HOURS} saat sonra kendiliğinden silinir.
            </p>
          </Section>

          <Section title="Verilerini silmek">
            <p>
              Quizlerini ve oyun sonuçlarını panelden istediğin zaman silebilirsin. Hesabını tamamen
              silmek için{' '}
              <Link
                to="/hesap"
                className="font-semibold text-brand-600 underline underline-offset-4 hover:text-brand-700"
              >
                Hesabım
              </Link>{' '}
              sayfasındaki "Hesabımı sil" butonunu kullan. Hesabınla birlikte quizlerin ve oyun
              geçmişin de hemen ve kalıcı olarak silinir.
            </p>
          </Section>

          <p className="rounded-2xl bg-brand-50 p-4 text-sm text-brand-900 ring-1 ring-brand-100">
            Canlı Quiz bir öğrenci portföy projesidir; ticari bir amacı yoktur. Kodun tamamı açık
            kaynaktır, nasıl çalıştığını{' '}
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="font-semibold underline underline-offset-4"
            >
              GitHub'da
            </a>{' '}
            inceleyebilirsin.
          </p>
        </div>
      </main>
    </div>
  );
}

function Summary({ icon, children }: { icon: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5">
      <span aria-hidden className="text-lg">
        {icon}
      </span>
      {children}
    </li>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-bold text-slate-900">{title}</h2>
      <div className="mt-2 space-y-3">{children}</div>
    </section>
  );
}
