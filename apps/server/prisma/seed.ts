// Hazır demo quizleri ekler. Tekrar çalıştırılabilir: demo quizleri silip yeniden yazar.
// Çalıştırmak için: npm run db:seed -w @canli-quiz/server
// `-- --if-empty` ile çalıştırılırsa zaten var olan demo quizleri yeniden yazmaz, sadece eksik cevap
// açıklamalarını ve kapakları tamamlar (canlı ortamda her deploy'da çalışır; quizlerin adresleri değişmemeli).

import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// src/demo.ts'deki DEMO_CONTENT_EMAIL ile aynı olmalı: "Demo olarak dene" bu hesabın quizlerini
// kopyalar. (Seed sunucu modüllerini içe aktarmaz; ortam değişkeni kontrolüne takılmasın diye.)
const DEMO_EMAIL = 'demo@canliquiz.local';

type SeedQuestion = [
  text: string,
  timeLimitSec: number,
  choices: string[],
  correctIndex: number,
  /** Cevap açıklandıktan sonra gösterilen not. */
  explanation: string,
  /** Çift puanlı final sorusu. */
  doublePoints?: boolean,
];

const quizzes: {
  title: string;
  description: string;
  emoji: string;
  color: string;
  questions: SeedQuestion[];
}[] = [
  {
    title: 'Genel Kültür',
    description: 'Herkesin katılabileceği karışık sorular.',
    emoji: '🧠',
    color: 'violet',
    questions: [
      [
        "Türkiye'nin başkenti hangi şehirdir?",
        10,
        ['İstanbul', 'Ankara', 'İzmir', 'Bursa'],
        1,
        "Ankara, 13 Ekim 1923'te başkent oldu.",
      ],
      [
        'Güneş sistemindeki en büyük gezegen hangisidir?',
        20,
        ['Mars', 'Satürn', 'Jüpiter', 'Neptün'],
        2,
        "Jüpiter'in kütlesi, diğer bütün gezegenlerin toplamının iki katından fazladır.",
      ],
      [
        '"Mona Lisa" tablosunun ressamı kimdir?',
        20,
        ['Leonardo da Vinci', 'Michelangelo', 'Van Gogh', 'Picasso'],
        0,
        "Leonardo da Vinci tabloya 1503 civarında başladı; tablo bugün Paris'teki Louvre Müzesi'nde.",
      ],
      [
        "Suyun deniz seviyesinde kaynama noktası kaç °C'dir?",
        10,
        ['90', '100', '110', '120'],
        1,
        'Yükseklere çıkıldıkça hava basıncı düşer ve su daha düşük sıcaklıkta kaynar.',
      ],
      [
        'Hangisi bir memeli hayvandır?',
        20,
        ['Köpek balığı', 'Yunus', 'Penguen', 'Timsah'],
        1,
        'Yunuslar akciğerleriyle solunum yapar ve yavrularını sütle besler.',
      ],
      [
        "Dünya'nın tek doğal uydusu Ay'dır.",
        10,
        ['Doğru', 'Yanlış'],
        0,
        "Ay, Dünya'ya ortalama 384.400 km uzaklıktadır.",
      ],
      [
        'Bir yılda kaç ay 31 gün çeker?',
        20,
        ['5', '6', '7', '8'],
        2,
        'Ocak, Mart, Mayıs, Temmuz, Ağustos, Ekim ve Aralık 31 gün çeker.',
        true,
      ],
    ],
  },
  {
    title: 'Yazılım Temelleri',
    description: 'Web, Git ve algoritmalar üzerine sorular.',
    emoji: '💻',
    color: 'sky',
    questions: [
      [
        'HTML kısaltmasındaki "M" harfi neyi ifade eder?',
        20,
        ['Machine', 'Markup', 'Module', 'Method'],
        1,
        'HTML, HyperText Markup Language (hiper metin işaretleme dili) demektir.',
      ],
      [
        "Git'te commit'leri uzak depoya göndermek için hangi komut kullanılır?",
        20,
        ['git pull', 'git push', 'git commit', 'git fetch'],
        1,
        "git push yerel commit'leri uzak depoya gönderir; git pull ise uzaktakileri indirir.",
      ],
      [
        'Hangisi bir NoSQL veritabanıdır?',
        20,
        ['PostgreSQL', 'MySQL', 'MongoDB', 'SQLite'],
        2,
        "MongoDB verileri tablolarda değil, JSON'a benzeyen belgelerde tutar.",
      ],
      [
        'HTML bir programlama dilidir.',
        10,
        ['Doğru', 'Yanlış'],
        1,
        'HTML bir işaretleme dilidir: sayfanın yapısını tanımlar, koşul ya da döngü içermez.',
      ],
      [
        'HTTP 404 durum kodu ne anlama gelir?',
        10,
        ['Sunucu hatası', 'Bulunamadı', 'Yetkisiz', 'Başarılı'],
        1,
        '4xx kodları istek hatalarını anlatır; 404, istenen sayfanın bulunamadığını söyler.',
      ],
      [
        "JavaScript'te typeof null ifadesi ne döner?",
        30,
        ['"null"', '"undefined"', '"object"', '"number"'],
        2,
        "Bu, JavaScript'in ilk sürümünden kalma bir hatadır; eski siteler bozulmasın diye düzeltilmedi.",
      ],
      [
        'İkili aramanın (binary search) zaman karmaşıklığı nedir?',
        30,
        ['O(n)', 'O(log n)', 'O(n log n)', 'O(1)'],
        1,
        'Her adımda aranacak bölüm yarıya iner: 1.000 öğede en fazla 10 adım yeter.',
        true,
      ],
    ],
  },
  {
    title: 'Türkiye Coğrafyası',
    description: 'Dağlar, göller, nehirler ve bölgeler.',
    emoji: '🗺️',
    color: 'emerald',
    questions: [
      [
        "Türkiye'nin en yüksek dağı hangisidir?",
        20,
        ['Erciyes', 'Ağrı Dağı', 'Uludağ', 'Süphan Dağı'],
        1,
        'Ağrı Dağı 5.137 metre yüksekliğindedir.',
      ],
      [
        "Türkiye'nin yüzölçümü en büyük gölü hangisidir?",
        20,
        ['Tuz Gölü', 'Van Gölü', 'Beyşehir Gölü', 'Eğirdir Gölü'],
        1,
        'Van Gölü yaklaşık 3.713 km² büyüklüğündedir ve dünyanın en büyük sodalı gölüdür.',
      ],
      [
        "Türkiye'de kaç il vardır?",
        10,
        ['79', '80', '81', '82'],
        2,
        "81. il, 1999'da il olan Düzce'dir.",
      ],
      [
        'Kızılırmak, tamamı Türkiye sınırları içinde kalan en uzun nehirdir.',
        10,
        ['Doğru', 'Yanlış'],
        0,
        "Kızılırmak 1.355 km uzunluğundadır; Sivas'ta doğar, Samsun'da Karadeniz'e dökülür.",
      ],
      [
        "Hangisi Karadeniz Bölgesi'nde yer alan bir ildir?",
        20,
        ['Konya', 'Rize', 'Muğla', 'Edirne'],
        1,
        'Rize, Doğu Karadeniz kıyısında yer alır ve çayıyla ünlüdür.',
      ],
      [
        'Kapadokya hangi coğrafi bölgededir?',
        20,
        ['İç Anadolu', 'Ege', 'Akdeniz', 'Doğu Anadolu'],
        0,
        "Kapadokya, Nevşehir başta olmak üzere İç Anadolu'daki birkaç ile yayılır.",
        true,
      ],
    ],
  },
];

/**
 * Açıklama özelliğinden önce eklenmiş demo quizlerdeki boş açıklamaları tamamlar. Quizler yeniden
 * yazılmadığı için adresleri değişmez; dolu açıklamalara dokunulmaz.
 */
async function fillMissingExplanations(ownerId: string): Promise<number> {
  const updates = quizzes.flatMap((quiz) =>
    quiz.questions.map(([text, , , , explanation]) =>
      prisma.question.updateMany({
        where: { text, explanation: null, quiz: { ownerId } },
        data: { explanation },
      }),
    ),
  );
  const results = await prisma.$transaction(updates);
  return results.reduce((sum, r) => sum + r.count, 0);
}

/** Kapağı olmayan demo quizlere kapaklarını ekler. */
async function fillMissingCovers(ownerId: string): Promise<number> {
  const results = await prisma.$transaction(
    quizzes.map(({ title, emoji, color }) =>
      prisma.quiz.updateMany({ where: { ownerId, title, emoji: null }, data: { emoji, color } }),
    ),
  );
  return results.reduce((sum, r) => sum + r.count, 0);
}

async function main() {
  // Demo hesabıyla giriş yapılamaz: şifresi rastgele ve kimseyle paylaşılmaz.
  const demoUser = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: {},
    create: {
      email: DEMO_EMAIL,
      displayName: 'Canlı Quiz',
      passwordHash: await bcrypt.hash(randomBytes(32).toString('hex'), 10),
    },
  });

  if (process.argv.includes('--if-empty')) {
    const existing = await prisma.quiz.count({ where: { ownerId: demoUser.id } });
    if (existing > 0) {
      const filled = await fillMissingExplanations(demoUser.id);
      const covers = await fillMissingCovers(demoUser.id);
      console.log(
        `Demo quizler zaten var (${existing}); ${filled} soruya açıklama, ${covers} quize kapak eklendi.`,
      );
      return;
    }
  }

  await prisma.quiz.deleteMany({ where: { ownerId: demoUser.id } });

  for (const quiz of quizzes) {
    await prisma.quiz.create({
      data: {
        title: quiz.title,
        description: quiz.description,
        emoji: quiz.emoji,
        color: quiz.color,
        isPublic: true,
        ownerId: demoUser.id,
        questions: {
          create: quiz.questions.map(
            (
              [text, timeLimitSec, choices, correctIndex, explanation, doublePoints = false],
              order,
            ) => ({
              order,
              text,
              timeLimitSec,
              doublePoints,
              explanation,
              choices: {
                create: choices.map((choiceText, i) => ({
                  order: i,
                  text: choiceText,
                  isCorrect: i === correctIndex,
                })),
              },
            }),
          ),
        },
      },
    });
  }

  console.log(`${quizzes.length} demo quiz eklendi.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
