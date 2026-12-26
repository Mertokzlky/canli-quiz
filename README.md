# Canlı Quiz

[![CI](https://github.com/Mertokzlky/canli-quiz/actions/workflows/ci.yml/badge.svg)](https://github.com/Mertokzlky/canli-quiz/actions/workflows/ci.yml)
[![Canlı demo](https://img.shields.io/badge/canl%C4%B1%20demo-canli--quiz.vercel.app-7c3aed)](https://canli-quiz.vercel.app)
[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-blue)](LICENSE)

Gerçek zamanlı, çok oyunculu bir quiz platformu. Sunucu bir quiz başlatır, oyuncular telefonlarından
6 haneli PIN ile katılır, sorular herkese aynı anda gider ve cevap hızına göre puan kazanılır.

**🔗 Canlı demo: [canli-quiz.vercel.app](https://canli-quiz.vercel.app)** — kayıt olmadan denemek için
ana sayfadaki "Kayıt olmadan dene" butonunu kullanın; oyuncu olarak katılmak için oyunu ikinci bir
sekmeden ya da telefondan açabilirsiniz.

> Sunucu ücretsiz barındırmada çalıştığı için bir süredir kullanılmadıysa ilk açılış bir dakikayı
> bulabilir; bu sırada sayfada "Sunucu uyanıyor" yazar.

![Sunucu ekranında bir oyun: oyuncular avatarlarıyla katılır, soru açılır, cevaplar gelir ve sıralama çıkar](docs/ekran/oyun.gif)

## Ekran görüntüleri

| Lobi (projeksiyon ekranı)                                              | Cevap dağılımı                                                         |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| ![Büyük QR kod, PIN ve avatarlı oyuncular](docs/ekran/sunucu-lobi.jpg) | ![Doğru cevap ve şık başına cevap sayısı](docs/ekran/sunucu-cevap.jpg) |
| **Podyum**                                                             | **Panel (koyu tema)**                                                  |
| ![Oyun sonu podyumu ve günün enleri](docs/ekran/sunucu-podyum.jpg)     | ![Quiz paneli koyu temada](docs/ekran/panel-koyu.jpg)                  |

<p align="center">
  <img src="docs/ekran/telefon.png" width="720" alt="Oyuncunun telefonu: avatar seçimi, soru ekranı ve doğru cevap" />
  <br />
  <sub>Oyuncunun telefonu: avatar seçimi, soru ve doğru cevap ekranı</sub>
</p>

> Görüntüler canlı sitede, demo hesabı ve sanal oyuncularla alınmıştır.

## Teknolojiler

| Katman            | Teknoloji                                                |
| ----------------- | -------------------------------------------------------- |
| Frontend          | React, TypeScript, Vite, Tailwind CSS                    |
| Gerçek zamanlı    | Socket.io                                                |
| Backend           | Node.js, Express, TypeScript                             |
| Veritabanı        | PostgreSQL, Prisma                                       |
| Anlık oyun durumu | Sunucu belleği                                           |
| Araçlar           | npm workspaces, ESLint, Prettier, Vitest, Playwright, CI |

## Mimari

```
[Sunucu ekranı (React)] ─┐
                         ├── Socket.io ──► [Node sunucusu: oyun durumu bellekte]
[Oyuncu telefonları] ────┘                       │
                                                 └──► PostgreSQL (quizler, sonuçlar)
```

Devam eden oyunlar sunucunun belleğinde tutulur; veritabanına sadece biten oyunların sonuçları
yazılır. Render'ın ücretsiz sunucusu (0,1 CPU) 500 oyunculu bir oyunu hatasız oynattı; 500 kişi aynı anda
cevap verdiğinde bile hepsi 1,5 saniyenin altında işleniyor (bkz. "Yük testi"). Birden fazla
sunucuya geçmek gerekirse oyun durumu Redis gibi ortak bir yere taşınabilir.

Zamanlama ve puanlama tamamen sunucuda yapılır; istemcinin gönderdiği zamana güvenilmez.

## Proje yapısı

```
apps/
  web/       React arayüzü (sunucu ekranı ve oyuncu ekranı)
  server/    Express + Socket.io backend, Prisma şeması
packages/
  shared/    Ortak tipler, socket olayları, puanlama mantığı
```

## Hızlı quiz ve soru bankası

Soru yazmak istemeyenler için 14 kategoride 713 soruluk (her kategoride en az 50 soru, bunların en az 15'i zor) bir banka var: Genel Kültür, Futbol,
Sinema, Dizi, Oyunlar, Counter-Strike 2, League of Legends, Tarih, Türkçe Müzik, Anime, Yemek ve
Mutfak, Coğrafya, Mitoloji ve Hayvanlar. Kullanıcı kategori, soru sayısı ve zorluk seçer; sorular rastgele seçilip hesabına quiz olarak
eklenir. Hızlı quizler geçicidir: panel dolmasın diye en son 10 tanesi saklanır, eskileri
kendiliğinden silinir. Editörde düzenlenip kaydedilen hızlı quiz kalıcı olur; oynanan oyunların
sonuçları quiz silinse de kalır.

- Birden fazla kategori seçilirse sorular kategoriler arasında dengeli dağıtılır.
- Şıkların sırası her seferinde karıştırılır; doğru cevap hep aynı yerde olmaz.
- Zor sorulara 30, diğerlerine 20 saniye verilir.
- Zamanla değişebilecek bilgiler (güncel şampiyonlar, rekorlar, oyun yamalarıyla değişen
  değerler) bilerek sorulmaz.
- Yeni kategori eklemek için `apps/server/src/bank/categories/` altına bir dosya yazıp
  `bank/index.ts` içindeki listeye eklemek yeterli. Bütünlük testleri boş ya da tekrar eden
  şıkları, aynı sorunun iki kez yazılmasını ve uzunluk sınırlarını CI'da yakalar.

## Oyun deneyimi

- **Kayıt olmadan dene:** ana sayfadaki ve giriş sayfasındaki butonla ziyaretçiye özel, geçici bir
  demo hesabı açılır. Hazır demo quizlerin birer kopyası bu hesaba eklenir; herkes kendi kopyasıyla
  oynar, biri quizi değiştirse diğerleri etkilenmez. Demo hesaplarının şifresi yoktur ve 24 saat
  sonra quizleri ve oyun geçmişleriyle birlikte silinir. Bir IP saatte en fazla 10 demo hesabı açabilir.
- **Doğru/Yanlış soruları:** editörde tek tıkla "Doğru" ve "Yanlış" şıklarıyla hazır gelen soru.
- **Çift puanlı soru:** editörde işaretlenen soruda kazanılan puan (seri bonusu dahil) iki katına
  çıkar; soru açıldığında hem sunucu ekranında hem oyuncu telefonunda "×2 puan" rozeti görünür.
- **Cevap açıklaması:** editörde soruya isteğe bağlı bir "neden doğru?" notu yazılır; cevap
  gösterilince hem sunucu ekranında hem telefonlarda çıkar. Not doğru cevabı ele verebileceği için
  daha önce hiçbir oyuncuya, API'de de quizin sahibi olmayan kimseye gönderilmez.
- **Oyun ayarları:** lobide soruları karıştırma, şıkları karıştırma ve otomatik geçiş seçilir;
  seçim sonraki oyunlarda hatırlanır. "Doğru/Yanlış" sorularının şıkları karıştırılmaz. Otomatik
  geçişte cevap 6 (açıklama varsa 10), sıralama 5 saniye kalır; butonda geri sayım görünür ve oyun
  sırasında tek tıkla durdurulabilir.

- **Quiz kapağı:** her quize editörde 32 emoji ve 10 renk arasından bir kapak seçilir; paneldeki
  kartlar böylece bir bakışta ayrılır. Hızlı quizler kapağını seçilen kategoriden alır. Sunucu sadece
  listedeki değerleri kabul eder.
- **Avatar seçimi:** oyuncu katılırken 32 emoji ve 10 renk arasından kendi avatarını seçer; avatar
  lobide, sıralamada, podyumda ve kendi ekranında adının yanında görünür. Sunucu sadece bu
  listedeki değerleri kabul eder, böylece herkesin ekranına keyfi içerik yazılamaz. Son seçim
  tarayıcıda hatırlanır.
- **Koyu tema:** panel, editör, hesap, geçmiş ve giriş sayfaları için Sistem / Açık / Koyu seçimi
  (üst menüdeki düğme ve Hesabım sayfası). Seçim tarayıcıda hatırlanır ve sayfa çizilmeden
  uygulanır; açılışta beyaz bir an görünmez. Sınıfları tek tek değiştirmek yerine bu sayfalarda
  kullanılan renk değişkenleri koyu tonlarla yeniden tanımlanır (`src/index.css`); oyun ekranları
  zaten koyu olduğu için etkilenmez.
- **Projeksiyon lobisi:** sunucu ekranındaki lobi uzaktan okunabilecek şekilde büyük QR kod ve
  rakam rakam PIN gösterir; katılan oyuncular avatarlarıyla canlı olarak belirir.
- **Bot oyuncular:** lobiye tek tıkla 5, toplamda en fazla 10 bot eklenir; siteyi tek başına gezen
  biri de cevapların gelişini, sıralamayı ve podyumu görebilir. Botların bilgi seviyesi ve hızı
  farklıdır, adlarının yanında 🤖 işareti vardır. Gerçek oyuncuların hepsi cevap verince kalan
  botlar beklenmez. Botlar oyun geçmişine ve soru istatistiklerine yazılmaz.
- **Günün enleri:** podyumun altında ödül kartları çıkar: ⚡ en hızlı doğru cevap, 🔥 en uzun seri,
  🎯 hiç yanlış yapmayan. Kazanan oyuncu ödülünü kendi telefonunda da görür.
- **Emoji tepkileri:** cevap, sıralama ve sonuç ekranlarında oyuncular telefondan 👏 😂 😱 🔥 😭 ❤️
  gönderir, tepkiler büyük ekranda uçuşur. Sunucu sadece bu altı emojiyi kabul eder, oyuncu başına
  sınır uygular ve tepkileri toplu gönderir; soru sırasında tepkiler kapalıdır.
- **QR kod ile katılım:** lobide gösterilen QR kod oyuncuyu doğrudan takma ad ekranına götürür.
  Kod tarayıcıda üretilir; bağlantı hiçbir dış servise gönderilmez.
- **Küfür filtresi:** açık küfür içeren takma adlar ve görünen adlar baştan reddedilir.
  "s1kt1r", "o.r.o.s.p.u" gibi atlatma denemelerini yakalar; "Işık", "Kamil", "kayarak" gibi
  masum kelimeleri engellemez. Filtre soru bankasındaki 2.700'den fazla metinde tek bir yanlış
  alarm vermeyecek şekilde denendi.
- **Lobiden çıkarma:** sunucu, filtreden kaçan uygunsuz takma adlı bir oyuncuyu tek tıkla
  çıkarabilir.
- **Soru görselleri:** editörde bir görsel bağlantısı eklenebilir; sadece `http(s)` adreslerine
  izin verilir, görsel yüklenemezse oyun aksamaz. Görseller referrer bilgisi gönderilmeden yüklenir.
- **Sesler ve titreşim:** ses dosyası yerine Web Audio ile üretilir (telif ve indirme yok); açılıp
  kapatılabilir. Telefonda doğru/yanlış cevapta titreşim olur.
- **Animasyonlar:** işletim sisteminde "hareketi azalt" açıksa kayma ve büyüme efektleri kapanır.
- **Ekran açık kalır:** sunucu ekranı oyun boyunca uykuya geçmez (Wake Lock).
- **Oyun geçmişi:** biten oyunların sonuçları ve soru bazında istatistikler (doğru oranı, en zor
  soru, ortalama cevap süresi). Quiz sonradan silinse de geçmiş kalır.
- **Parçalı yükleme:** sayfalar ihtiyaç duyuldukça yüklenir; telefondan katılan oyuncu editör ya da
  panel kodunu indirmez.

## Canlı ortam için

- **Uyuyan sunucu:** ücretsiz barındırmada sunucu bir süre kullanılmayınca uyur ve ilk istek bir
  dakikayı bulabilir. Bu sırada hata yerine "Sunucu uyanıyor" şeridi görünür; istemci sunucuyu
  yoklar ve uyanınca isteği kendiliğinden tekrarlar. Veri değiştiren istekler, sunucunun gerçekten
  kapalı olduğu anlaşılmadan tekrarlanmaz (iki kez işlenmesin diye). Sayfa açılır açılmaz sunucu
  arka planda uyandırılmaya başlanır.
- **Hata ekranı ve 404:** bir sayfa çökerse beyaz ekran yerine yenileme seçeneği olan bir ekran
  çıkar. Yeni sürüm yayınlandığında açık kalan sekmeler eski sayfa parçalarını bulamazsa site bir
  kez kendiliğinden yenilenir.
- **Paylaşım kartı:** link paylaşılınca görünen Open Graph görseli ve açıklaması. Görselin tam
  adresi derlemede `VITE_SITE_URL`'den ya da Vercel'in verdiği alan adından alınır.
- **Gizlilik sayfası:** hangi bilgilerin neden saklandığı `/gizlilik` adresinde anlatılır. Çerez,
  reklam ya da takip aracı yoktur.
- **Sağlık kontrolü:** `/health` sunucunun ayakta olduğunu söyler ve veritabanına dokunmaz; Render
  bunu birkaç saniyede bir yokladığı için veritabanı sorgusu olsaydı Neon hiç uyuyamaz, ücretsiz
  işlem süresi boşa giderdi. Veritabanını da kontrol etmek için `/health/db` kullanılır (ulaşılamazsa
  503 döner).
- **Bağımlılık güncellemeleri:** Dependabot ayda bir küçük sürüm güncellemelerini tek bir PR'da
  önerir; her PR CI'dan geçer. Büyük sürüm geçişleri kırıcı olabildiği için elle yapılır.

## Oyun motoru

- Oyun akışı bir durum makinesidir: `LOBBY → QUESTION → REVEAL → LEADERBOARD → … → ENDED`.
  Kurallar [`apps/server/src/game/game.ts`](apps/server/src/game/game.ts) içinde, soket ve
  veritabanından bağımsızdır; bu sayede sahte saatle birim testleri yazılabilir.
- **Zamanı sunucu ölçer.** Cevap süresi, sorunun sunucuda açıldığı andan itibaren hesaplanır;
  süre dolduktan sonra gelen cevap reddedilir. Telefonların saati farklı olabileceği için her
  mesajda sunucu saati (`serverNow`) gönderilir ve geri sayım bu farka göre gösterilir.
- **Doğru cevap, açıklanana kadar istemciye hiç gönderilmez.** Tarayıcı araçlarıyla bakan biri de
  göremez.
- **Durum yerine görünüm gönderilir.** Her değişiklikte sunucu ekranına ve her oyuncuya kendi
  rolüne özel tam bir görünüm gider. Bağlantısı kopup dönen biri tek mesajla kaldığı yere gelir.
- **Kalabalık oyunlar için:** bir oyuncunun cevabı sadece sunucu ekranını ve o oyuncunun ekranını
  günceller; sıralama sadece puanlar değişince bir kez hesaplanıp önbellekte tutulur. İlk sürümde
  her cevapta tüm oyunculara görünüm üretiliyordu ve 500 oyunculu bir soruda sunucu 30 saniyede
  ancak 184 cevabı işleyebiliyordu; şimdi 500 cevabın tamamı yaklaşık 60 ms'de işleniyor.
- **Çift geçiş koruması:** `host:next`, butona basıldığında ekranda görünen aşamayı da taşır. Tam o
  anda süre dolduysa ya da otomatik geçiş olduysa istek yok sayılır; aksi halde bir ekran atlanırdı.
- **Yeniden bağlanma:** oyuncu katılırken tahmin edilemez bir token alır; sayfayı yenilese veya
  telefonu kilitlense de bu token ile aynı oyuncu olarak döner. Sunucu ekranı da yenilenince
  oyununa geri bağlanır; 5 dakika dönmezse oyun kapanır ve oyunculara bildirilir.
- Herkes cevap verince süre beklenmeden cevap açıklanır; bağlantısı kopan oyuncular beklenmez.
- Biten oyunların sonuçları veritabanına kaydedilir.

## Socket olayları

| Olay             | Yön              | Açıklama                                                  |
| ---------------- | ---------------- | --------------------------------------------------------- |
| `host:create`    | Sunucu → backend | Giriş yapmış kullanıcı oyun açar, PIN döner               |
| `host:rejoin`    | Sunucu → backend | Yenilenen sunucu ekranı oyununa döner                     |
| `host:start`     | Sunucu → backend | Oyun başlar                                               |
| `host:next`      | Sunucu → backend | Sonraki aşama (soru sırasında: cevabı göster)             |
| `host:kick`      | Sunucu → backend | Lobideki bir oyuncuyu çıkarır                             |
| `host:bots`      | Sunucu → backend | Lobideki bot sayısını ayarlar (0: hepsini çıkarır)        |
| `host:settings`  | Sunucu → backend | Karıştırma (sadece lobide) ve otomatik geçiş ayarları     |
| `host:end`       | Sunucu → backend | Oyunu erkenden bitirir                                    |
| `player:join`    | Oyuncu → backend | PIN ve takma adla katılım, yeniden bağlanma token'ı döner |
| `player:rejoin`  | Oyuncu → backend | Token ile kaldığı yere dönüş                              |
| `player:answer`  | Oyuncu → backend | Cevap gönderilir                                          |
| `player:react`   | Oyuncu → backend | Emoji tepkisi gönderilir                                  |
| `host:view`      | Backend → sunucu | Sunucu ekranının tam görünümü                             |
| `host:reactions` | Backend → sunucu | Son tepkilerin emoji başına toplu sayıları                |
| `player:view`    | Backend → oyuncu | Oyuncunun kendi görünümü                                  |
| `game:closed`    | Backend → oyuncu | Oyun kapandı veya oyuncu çıkarıldı                        |

Tipler: [`packages/shared/src/events.ts`](packages/shared/src/events.ts),
[`packages/shared/src/types.ts`](packages/shared/src/types.ts)

## Puanlama

`puan = (1000 × (kalan süre / toplam süre) + seri bonusu) × çarpan`. Seri bonusu, üst üste her
doğru cevap için 100 puandır ve en fazla 500 olabilir. Çarpan normal sorularda 1, çift puanlı
sorularda 2'dir. Ayrıntılar:
[`packages/shared/src/scoring.ts`](packages/shared/src/scoring.ts)

## Kurulum

Gereksinim: Node.js 24 veya üstü. Docker gerekmez.

```bash
npm install
cp apps/server/.env.example apps/server/.env
cp apps/web/.env.example apps/web/.env

npm run db:start -w @canli-quiz/server     # yerel PostgreSQL 17'yi oluşturur ve başlatır
npm run db:deploy -w @canli-quiz/server    # tabloları oluşturur
npm run db:seed -w @canli-quiz/server      # hazır demo quizleri ekler

npm run dev
```

- Frontend: http://localhost:5173
- Backend: http://localhost:4000/health

Yerel veritabanı, [embedded-postgres](https://github.com/leinelissen/embedded-postgres) paketiyle
gelen gerçek PostgreSQL 17'dir; kurulum, Docker veya yönetici izni gerekmez
(`apps/server/scripts/db.mjs`). `npm run dev` önce onu kontrol eder: açıksa dokunmaz, kapalıysa
5433 portunda arka planda başlatır. Veriler `%LOCALAPPDATA%\canli-quiz` (macOS/Linux'ta kullanıcının
uygulama verisi klasörü) altında durur. Windows'ta PostgreSQL Türkçe karakterli yollarla
çalışamadığı için veriler proje klasöründe tutulmaz.

| Komut (`-w @canli-quiz/server` ile) | Açıklama                              |
| ----------------------------------- | ------------------------------------- |
| `npm run db:start`                  | Veritabanını başlatır                 |
| `npm run db:stop`                   | Veritabanını düzgünce durdurur        |
| `npm run db:status`                 | Çalışıp çalışmadığını gösterir        |
| `npm run db:migrate`                | Şema değişikliği için yeni migration  |
| `npm run db:studio`                 | Verileri tarayıcıda gösterir (Prisma) |

Yerel veritabanı yerine Neon'un ücretsiz katmanı ya da başka bir PostgreSQL de kullanılabilir;
bunun için `apps/server/.env` içindeki `DATABASE_URL` değiştirilir.

## Yayına alma (ücretsiz)

Üç parça üç ücretsiz servise gider. Arayüz statik dosyalardan oluştuğu için Vercel'de durur.
Sunucu sürekli açık bağlantılar (Socket.io) ve bellekteki oyun durumu gerektirdiği için Vercel
fonksiyonlarında çalışamaz; Render'da çalışır. Veritabanı Neon'dadır; Render'ın diski geçici
olduğu için veriler sunucunun yanında tutulmaz.

| Parça      | Servis | Not                                                                |
| ---------- | ------ | ------------------------------------------------------------------ |
| Arayüz     | Vercel | `vercel.json` derleme, yönlendirme ve güvenlik başlıklarını içerir |
| Sunucu     | Render | Ücretsiz katmanda 15 dk boşta kalınca uyur; ilk istek ~1 dk sürer  |
| Veritabanı | Neon   | PostgreSQL                                                         |

İki adres birbirine yazıldığı için önce isimleri seçin: ör. Render'da `canli-quiz-api` →
`https://canli-quiz-api.onrender.com`, Vercel'de `canli-quiz` → `https://canli-quiz.vercel.app`.

1. **Neon:** proje açın (bölge olarak Render'la aynı yeri, ör. Frankfurt seçin), bağlantı adresini
   kopyalayın. "Connection pooling" kapalıyken görünen doğrudan adresi kullanın; Prisma'nın tablo
   güncellemeleri havuz üzerinden çalışmaz. Adresin sonundaki `&channel_binding=require` kısmını
   silin, `?sslmode=require` kalsın (bağlantı yine şifreli olur).
2. **Render** → New Web Service, bu depo:
   - Build Command: `npm ci --include=dev && npm run build:prod -w @canli-quiz/server`
     (derler, tabloları günceller, demo quizler yoksa ekler)
   - Start Command: `npm start -w @canli-quiz/server`
   - Health Check Path: `/health`
   - Ortam değişkenleri: `NODE_ENV=production`, `DATABASE_URL` (Neon), `JWT_SECRET` (rastgele,
     en az 32 karakter), `CLIENT_ORIGIN` (Vercel adresi). `TRUST_PROXY` Render'da kendiliğinden 3 olur.
3. **Vercel** → Add New Project, bu depo. Kök klasör deponun kökü kalır. Vercel depoda iki uygulama
   görünce "Services" önerir; **Application Preset olarak "Other"** seçin, ayarlar `vercel.json`'dan
   gelir. Ortam değişkeni: `VITE_SERVER_URL` (Render adresi).
4. **Testler geçmeden yayınlanmasın:** Render'da Settings → Auto-Deploy → "After CI Checks Pass";
   Vercel'de Settings → Deployment Checks bölümünden GitHub'daki `CI` kontrolünü zorunlu yapın.
5. **Şifre sıfırlama (isteğe bağlı):** Render'a `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` girilirse
   "Şifremi unuttum" açılır (ayrıntılar `apps/server/.env.example`'da). Ücretsiz e-posta
   servisleri başkalarına gönderim için alan adı istediğinden, alan adı olmadan en pratik yol
   proje için açılmış bir Gmail hesabının uygulama şifresidir (günde ~500 e-posta).

Sunucu canlı ortamda eksik ya da örnek değerle açılmaz: `CLIENT_ORIGIN` yoksa ya da `JWT_SECRET`
`.env.example`'daki örnekse ne olduğunu yazıp durur. Vercel'de `VITE_SERVER_URL` unutulursa derleme
durur. Adreslerin sonundaki `/` sorun çıkarmaz.

Devam eden oyunlar sunucu belleğinde tutulduğu için yeni bir sürüm yayınlanırken süren oyunlar
kapanır; biten oyunların sonuçları veritabanında kalır.

## REST API

| Metot  | Adres                   | Yetki   | Açıklama                                            |
| ------ | ----------------------- | ------- | --------------------------------------------------- |
| POST   | `/api/auth/register`    | -       | Kayıt olur, token döner                             |
| POST   | `/api/auth/login`       | -       | Giriş yapar, token döner                            |
| POST   | `/api/auth/demo`        | -       | Geçici demo hesabı açar, token döner                |
| GET    | `/api/auth/features`    | -       | Açık özellikler (ör. şifre sıfırlama)               |
| POST   | `/api/auth/forgot`      | -       | Şifre sıfırlama bağlantısı e-postalar               |
| POST   | `/api/auth/reset`       | -       | Bağlantıyla yeni şifre belirler, token döner        |
| GET    | `/api/auth/me`          | Giriş   | Oturumdaki kullanıcı                                |
| PATCH  | `/api/auth/me`          | Giriş   | Görünen adı değiştirir                              |
| POST   | `/api/auth/password`    | Giriş   | Şifreyi değiştirir, diğer oturumları kapatır        |
| DELETE | `/api/auth/me`          | Giriş   | Hesabı, quizleri ve oyun geçmişiyle birlikte siler  |
| GET    | `/api/quizzes`          | Giriş   | Kullanıcının quizleri                               |
| GET    | `/api/quizzes/public`   | -       | Herkese açık quizler                                |
| GET    | `/api/quizzes/:id`      | -/Giriş | Quiz ayrıntısı; doğru cevaplar sadece sahibine      |
| POST   | `/api/quizzes`          | Giriş   | Quiz oluşturur                                      |
| PUT    | `/api/quizzes/:id`      | Sahibi  | Quizi bütün olarak günceller                        |
| DELETE | `/api/quizzes/:id`      | Sahibi  | Quizi siler                                         |
| POST   | `/api/quizzes/:id/copy` | Giriş   | Okunabilen bir quizi kullanıcının hesabına kopyalar |
| GET    | `/api/bank/categories`  | -       | Soru bankası kategorileri ve soru sayıları          |
| POST   | `/api/bank/quick-quiz`  | Giriş   | Bankadan rastgele quiz oluşturur                    |
| GET    | `/api/games`            | Giriş   | Sunucusu olunan biten oyunlar                       |
| GET    | `/api/games/stats`      | Giriş   | Tüm biten oyunların ve oyuncuların toplam sayısı    |
| GET    | `/api/games/:id`        | Sahibi  | Oyun sonuçları ve soru bazında istatistikler        |
| DELETE | `/api/games/:id`        | Sahibi  | Oyun kaydını siler                                  |

Güvenlik notları:

- Şifreler bcrypt ile saklanır; giriş ve kayıt adreslerinde IP başına deneme sınırı vardır.
- Her token kullanıcının token sürümünü taşır ve her istekte veritabanındaki sürümle karşılaştırılır.
  Şifre değişince sürüm artar: diğer cihazlardaki oturumlar (canlı bağlantılar dahil) kapanır,
  şifreyi değiştiren cihaz yeni token'la devam eder. Silinen hesabın token'ı da hemen geçersiz olur.
- "Şifremi unuttum" bağlantısı 30 dakika geçerli ve tek kullanımlıktır; veritabanında anahtarın
  kendisi değil SHA-256 özeti saklanır, anahtar adresin `#` kısmında taşınır (sunucu kayıtlarına
  düşmez). E-posta kayıtlı olsa da olmasa da aynı cevap aynı hızda döner, aynı hesaba 2 dakikada
  bir e-posta gönderilir ve yeni şifre tüm oturumları kapatır.
- Şifre değiştirme ve hesap silme mevcut şifreyi ister. Yanlış şifre 401 değil 400 döner; 401
  istemcide "oturum bitti" sayılıp kullanıcıyı çıkış yaptırırdı.
- Hatalı giriş mesajı, e-postanın kayıtlı olup olmadığını belli etmez.
- Gizli quizler sahibi dışındakilere 404 döner, varlıkları sızmaz. Herkese açık bir quizin
  doğru cevapları API'de gösterilmez, ama quizi kopyalayan kişi kopyada cevapları görür; editör
  bunu açıkça söyler.
- Herkese açık quizler tüm kullanıcıların panelinde göründüğü için başlık, açıklama, soru ve şık
  metinleri küfür filtresinden geçer; uygunsuz ifade editörde ilgili alanın altında gösterilir.
  Gizli quizlere bu kontrol uygulanmaz. Demo hesapları quiz yayınlayamaz.
- Quiz oluşturma sınırlıdır: hesap başına en fazla 100 kalıcı quiz (demo hesaplarında 10; hızlı
  quizler sayılmaz, onlar zaten son 10 taneyle sınırlı) ve saatte en fazla 30 yeni quiz (yeni,
  kopya ve hızlı quiz birlikte). Saatlik sayaç IP'ye değil hesaba bağlıdır ve sadece başarılı
  oluşturmaları sayar.
- Socket olaylarında kötüye kullanıma karşı sınırlar vardır: bağlantı başına olay sınırı, IP başına
  katılma ve hatalı PIN sınırı (6 haneli PIN'ler deneme yanılmayla taranamaz) ve aynı bağlantının
  aynı oyuna ikinci kez katılamaması.
- Sınırlar gerçek istemci IP'sine göre uygulanır. Sunucunun önündeki güvenilir ara sunucu sayısı
  `TRUST_PROXY` ile verilir; ayarlanmazsa `X-Forwarded-For` başlığına hiç güvenilmez. Render'da
  istek Cloudflare ve Render'ın yük dengeleyicilerinden geçtiği için bu sayı 3'tür ve kendiliğinden
  kullanılır. Bu sayı canlıda ölçülerek bulundu: 1 ve 2'de sunucu kullanıcı yerine ara sunucunun
  IP'sini görüyor ve tüm kullanıcılar aynı sınırı paylaşıyordu. 3'te sınır kullanıcının gerçek
  IP'sine bağlanıyor ve sahte `X-Forwarded-For` başlığıyla değiştirilemiyor.
- Girdi doğrulama kuralları (`packages/shared/src/schemas.ts`) hem frontend'de hem backend'de
  aynı Zod şemasıyla çalışır.

## Komutlar

| Komut               | Açıklama                                   |
| ------------------- | ------------------------------------------ |
| `npm run dev`       | Veritabanını, backend'i ve frontend'i açar |
| `npm test`          | Tüm testleri çalıştırır (aşağıya bakın)    |
| `npm run test:e2e`  | Gerçek tarayıcıda baştan sona oyun oynar   |
| `npm run lint`      | ESLint                                     |
| `npm run typecheck` | TypeScript kontrolü                        |
| `npm run build`     | Üretim derlemesi                           |

## Yük testi

`apps/server/scripts/load-test.mjs` sanal oyuncularla gerçek bir oyun oynar: geçici bir demo
hesabıyla oyun açar, oyuncuları Socket.io ile bağlar, soruları oynatır, gecikmeleri ölçer ve
sonunda demo hesabını siler.

```bash
node apps/server/scripts/load-test.mjs --url https://canli-quiz-api.onrender.com --players 50,100,200,300 --questions 3
```

Canlı sunucuda (Render ücretsiz katman, Frankfurt, 0,1 CPU / 512 MB) Türkiye'den ölçülen sonuçlar,
3 soru, milisaniye cinsinden p50 / p95 / en kötü:

| Oyuncu | Soru ekrana ulaşma | Cevap onayı     | Herkesin cevabı işlendi | Sonuç ekrana ulaşma | Hata |
| ------ | ------------------ | --------------- | ----------------------- | ------------------- | ---- |
| 100    | 54 / 57 / 69       | 58 / 159 / 246  | 308 / 324 / 324         | 166 / 236 / 238     | 0    |
| 300    | 62 / 97 / 192      | 145 / 380 / 493 | 607 / 698 / 698         | 386 / 485 / 697     | 0    |
| 500    | 95 / 331 / 378     | 350 / 681 / 974 | 1190 / 1401 / 1401      | 825 / 961 / 966     | 0    |

Nasıl okunmalı:

- Ölçümler en kötü durumdur: tüm oyuncular soruyu görür görmez **aynı anda** cevap verir. Gerçek
  oyunda cevaplar süreye yayıldığı için kuyruk çok daha kısadır.
- Cevap süresi sunucunun cevabı işlediği andan ölçülür. 500 oyuncuda en son işlenen cevap ~1 saniye
  gecikmeyle işlendiği için 20 saniyelik bir soruda en fazla ~50 puan (1000 üzerinden) kaybedebilir.
- Katılma süresi (~280 ms) çoğunlukla Türkiye–Frankfurt arasındaki bağlantı kurulumudur. Oyuncular
  tek bilgisayardan katıldığı için sunucunun IP başına katılma sınırına takılmamak adına katılımlar
  dakikada ~100'e yayıldı; sınırlar normal kullanımda kişi başına uygulanır.

### Yük testinin bulduğu darboğaz

İlk ölçümde her cevapta sunucu ekranına tüm oyuncu listesini içeren görünüm yeniden gönderiliyordu;
her katılımda da tüm oyunculara yeni görünüm gidiyordu. 500 kişi aynı anda cevap verdiğinde sunucu
bununla saniyelerce meşgul oldu ve Render'ın 5 saniyelik sağlık kontrolü zaman aşımına uğradı
(Render uyarı e-postası gönderdi; bu, kalabalık bir oyunda sunucunun yeniden başlatılması riski
demekti). Çözüm: aşama değişiklikleri (soru açılması, cevabın gösterilmesi) hemen, sık güncellemeler
(cevap sayacı, oyuncu listesi) ise en fazla saniyede 4 kez toplu gönderiliyor. Sakin bir anda gelen
ilk güncelleme beklemeden gittiği için küçük oyunlarda gecikme olmuyor. Aynı testte önce / sonra:

| Ölçüm (en kötü)                  | 300 oyuncu önce | 300 oyuncu sonra | 500 oyuncu önce | 500 oyuncu sonra |
| -------------------------------- | --------------- | ---------------- | --------------- | ---------------- |
| Cevap onayı                      | 1427 ms         | 493 ms           | 2721 ms         | 974 ms           |
| Herkesin cevabı işlendi          | 1532 ms         | 698 ms           | 3838 ms         | 1401 ms          |
| Sonuç ekrana ulaşma              | 1398 ms         | 697 ms           | 3674 ms         | 966 ms           |
| 20 kişi katılırken sunucu ekranı | 20 görünüm      | 2 görünüm        |                 |                  |

`apps/server/scripts/check-batching.mjs` canlı sunucunun bu sürümde olup olmadığını davranışından
kontrol eder; `src/test/batching.test.ts` toplu gönderim kapatılırsa başarısız olur.

## Testler

`npm test` üç katmanı da test eder; CI her push'ta hepsini çalıştırır.

- **Paylaşılan kod:** puanlama, doğrulama şemaları, küfür filtresi.
- **Backend:** oyun motoru (sahte saatle), REST API ve gerçek soket bağlantılarıyla baştan sona
  oyun akışı; testler gerçek bir PostgreSQL üzerinde çalışır.
- **Frontend:** React Testing Library ve jsdom ile ana sayfa, giriş/kayıt, panel ve oyun
  bileşenleri; kullanıcının gördüğü metin ve yaptığı tıklamalar üzerinden.

### Tarayıcıda uçtan uca testler

`npm run test:e2e`, siteyi ve sunucuyu canlıdaki komutlarla derleyip ayrı portlarda ve ayrı bir
veritabanıyla açar, sonra [Playwright](https://playwright.dev) ile gerçek Chrome'da oynar.
Bilgisayarda Chrome kurulu olmalıdır; ayrıca tarayıcı indirilmez. CI da her push'ta çalıştırır.

- **Baştan sona oyun:** sunucu ekranı demo hesabıyla lobiyi açar ve 5 bot ekler, bir telefon PIN ile
  katılıp 7 soruyu cevaplar. Emoji tepkisinin büyük ekrana düştüğü, soru soru kazanılan puanların
  toplamının son puana eşit olduğu, ödüller ve oyun geçmişi kontrol edilir.
- **Yeniden bağlanma:** oyunun ortasında bir oyuncu ve sunucu ekranı sayfayı yeniler; ikisi de
  kaldığı yerden devam eder.
- **Otomatik geçiş:** lobide ayarlar açılır, cevap açıklaması iki ekranda da görünür ve oyun, sunucu
  hiç dokunmadan sonraki soruya geçer; geri sayım durdurulup yeniden başlatılır.

Herhangi bir ekranda JavaScript hatası çıkarsa test başarısız olur. Kodlar `e2e/` klasöründedir;
CI'da başarısız olan testin ekran görüntüleri ve adım adım kaydı çalışmanın sayfasından indirilir.

## Yol haritası

- [x] 1. hafta: monorepo, veri modeli, socket olayları, CI
- [x] 2. hafta: kimlik doğrulama, quiz editörü, hazır demo quizler, API testleri
- [x] 3-4. hafta: oyun motoru (lobi, durum makinesi, sunucu taraflı zamanlama, yeniden bağlanma)
- [x] 5. hafta: QR kod, soru görselleri, sesler, animasyonlar, oyun geçmişi ve istatistikler
- [x] 6. hafta: canlıya alma (Vercel + Render + Neon), hata ve 404 ekranları, hesap ayarları, demo hesabı
- [x] Yük testi: canlı ücretsiz sunucuda 500 oyuncuya kadar hatasız; bulunan darboğaz giderildi
      (cevap işleme ~3 kat hızlandı)
- [x] Bot oyuncular, günün enleri, emoji tepkileri ve tarayıcıda uçtan uca testler (Playwright)
- [x] Cevap açıklamaları ve oyun ayarları (karıştırma, otomatik geçiş)
- [ ] Sırada: Prisma'nın yeni büyük sürümüne geçiş

## Lisans

[MIT](LICENSE)
