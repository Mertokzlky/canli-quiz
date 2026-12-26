import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import {
  quizColorSchema,
  quizEmojiSchema,
  quizInputSchema,
  type QuizCover,
  type QuizDetail,
  type QuizInputParsed,
  type QuizSummary,
} from '@canli-quiz/shared';
import { currentUserId, optionalAuth, requireAuth } from '../auth/middleware';
import { prisma } from '../db';
import { HttpError, notFound } from '../errors';
import { assertCanPublish, assertQuizQuota, findAuthor, quizCreationLimiter } from '../quizLimits';

const summarySelect = {
  id: true,
  title: true,
  description: true,
  emoji: true,
  color: true,
  isPublic: true,
  origin: true,
  updatedAt: true,
  ownerId: true,
  owner: { select: { displayName: true } },
  _count: { select: { questions: true } },
} satisfies Prisma.QuizSelect;

type SummaryRow = Prisma.QuizGetPayload<{ select: typeof summarySelect }>;

/** Veritabanındaki kapak metin olarak durur; listeden çıkarılmış bir değer varsa boş sayılır. */
const toCover = (q: { emoji: string | null; color: string | null }): QuizCover => ({
  emoji: quizEmojiSchema.safeParse(q.emoji).data ?? null,
  color: quizColorSchema.safeParse(q.color).data ?? null,
});

const toSummary = (q: SummaryRow, userId?: string): QuizSummary => ({
  id: q.id,
  title: q.title,
  description: q.description,
  ...toCover(q),
  isPublic: q.isPublic,
  questionCount: q._count.questions,
  ownerName: q.owner.displayName,
  isOwner: q.ownerId === userId,
  isQuick: q.origin === 'QUICK',
  updatedAt: q.updatedAt.toISOString(),
});

export const detailInclude = {
  questions: {
    orderBy: { order: 'asc' },
    include: { choices: { orderBy: { order: 'asc' } } },
  },
} satisfies Prisma.QuizInclude;

export type QuizWithQuestions = Prisma.QuizGetPayload<{ include: typeof detailInclude }>;

/** Soruları ve şıkları, sıralarıyla birlikte iç içe oluşturma verisine çevirir. */
const questionsCreateData = (input: QuizInputParsed) => ({
  create: input.questions.map((q, qi) => ({
    order: qi,
    text: q.text,
    imageUrl: q.imageUrl ?? null,
    timeLimitSec: q.timeLimitSec,
    doublePoints: q.doublePoints,
    explanation: q.explanation || null,
    choices: {
      create: q.choices.map((c, ci) => ({ order: ci, text: c.text, isCorrect: c.isCorrect })),
    },
  })),
});

/** Doğrulanmış quiz girdisinden, verilen kullanıcıya ait yeni quiz oluşturma verisi. */
export const createQuizData = (input: QuizInputParsed, ownerId: string) => ({
  title: input.title,
  description: input.description ?? null,
  emoji: input.emoji ?? null,
  color: input.color ?? null,
  isPublic: input.isPublic,
  ownerId,
  questions: questionsCreateData(input),
});

/** Quizi bulur; sahibi değilse ve quiz gizliyse 404 döner (varlığı sızmasın). */
async function findReadableQuiz(id: string, userId?: string) {
  const quiz = await prisma.quiz.findUnique({ where: { id }, include: detailInclude });
  if (!quiz || (!quiz.isPublic && quiz.ownerId !== userId)) throw notFound('Quiz');
  return quiz;
}

async function assertOwner(id: string, userId: string) {
  const quiz = await prisma.quiz.findUnique({
    where: { id },
    select: { ownerId: true, origin: true },
  });
  if (!quiz) throw notFound('Quiz');
  if (quiz.ownerId !== userId) throw new HttpError(403, 'Bu quiz üzerinde yetkin yok');
  return quiz;
}

export const quizzesRouter = Router();

/** Giriş yapan kullanıcının quizleri. */
quizzesRouter.get('/', requireAuth, async (req, res) => {
  const userId = currentUserId(req);
  const rows = await prisma.quiz.findMany({
    where: { ownerId: userId },
    select: summarySelect,
    orderBy: { updatedAt: 'desc' },
  });
  res.json(rows.map((q) => toSummary(q, userId)));
});

/** Herkese açık quizler (hazır demo quizler dahil). */
quizzesRouter.get('/public', optionalAuth, async (req, res) => {
  const rows = await prisma.quiz.findMany({
    where: { isPublic: true },
    select: summarySelect,
    orderBy: { updatedAt: 'desc' },
    take: 50,
  });
  res.json(rows.map((q) => toSummary(q, req.userId)));
});

quizzesRouter.get('/:id', optionalAuth, async (req, res) => {
  const quiz = await findReadableQuiz(req.params.id as string, req.userId);
  const isOwner = quiz.ownerId === req.userId;

  const body: QuizDetail = {
    id: quiz.id,
    title: quiz.title,
    description: quiz.description,
    ...toCover(quiz),
    isPublic: quiz.isPublic,
    isOwner,
    questions: quiz.questions.map((q) => ({
      id: q.id,
      text: q.text,
      imageUrl: q.imageUrl,
      timeLimitSec: q.timeLimitSec,
      doublePoints: q.doublePoints,
      // Doğru cevaplar ve onları ele verebilecek açıklamalar sadece sahibine gider.
      explanation: isOwner ? q.explanation : null,
      choices: q.choices.map((c) =>
        isOwner ? { id: c.id, text: c.text, isCorrect: c.isCorrect } : { id: c.id, text: c.text },
      ),
    })),
  };
  res.json(body);
});

quizzesRouter.post('/', requireAuth, quizCreationLimiter, async (req, res) => {
  const input = quizInputSchema.parse(req.body);
  const userId = currentUserId(req);
  const author = await findAuthor(userId);
  assertCanPublish(author, input.isPublic);
  await assertQuizQuota(userId, author);
  const quiz = await prisma.quiz.create({
    data: createQuizData(input, userId),
    select: { id: true },
  });
  res.status(201).json(quiz);
});

/**
 * Quizi bütün olarak günceller: eski sorular silinip yenileri yazılır. Düzenlenip kaydedilen
 * hızlı quiz kalıcı hale gelir (otomatik temizlikte silinmez).
 */
quizzesRouter.put('/:id', requireAuth, async (req, res) => {
  const id = req.params.id as string;
  const userId = currentUserId(req);
  const existing = await assertOwner(id, userId);
  const input = quizInputSchema.parse(req.body);
  const author = await findAuthor(userId);
  assertCanPublish(author, input.isPublic);
  // Düzenlenen hızlı quiz kalıcı olur; bu da kalıcı quiz sayısına eklenir.
  if (existing.origin === 'QUICK') await assertQuizQuota(userId, author);

  await prisma.$transaction([
    prisma.question.deleteMany({ where: { quizId: id } }),
    prisma.quiz.update({
      where: { id },
      data: {
        title: input.title,
        description: input.description ?? null,
        emoji: input.emoji,
        color: input.color,
        isPublic: input.isPublic,
        origin: 'MANUAL',
        questions: questionsCreateData(input),
      },
    }),
  ]);
  res.json({ id });
});

quizzesRouter.delete('/:id', requireAuth, async (req, res) => {
  const id = req.params.id as string;
  await assertOwner(id, currentUserId(req));
  await prisma.quiz.delete({ where: { id } });
  res.status(204).end();
});

/** Bir quizin sorularını ve şıklarını, sıralarıyla birlikte başka bir quize kopyalama verisi. */
export const copyQuestionsData = (source: QuizWithQuestions) => ({
  create: source.questions.map((q) => ({
    order: q.order,
    text: q.text,
    imageUrl: q.imageUrl,
    timeLimitSec: q.timeLimitSec,
    doublePoints: q.doublePoints,
    explanation: q.explanation,
    choices: {
      create: q.choices.map((c) => ({ order: c.order, text: c.text, isCorrect: c.isCorrect })),
    },
  })),
});

/** Okunabilen bir quizi (ör. herkese açık demo) kullanıcının hesabına gizli kopya olarak ekler. */
quizzesRouter.post('/:id/copy', requireAuth, quizCreationLimiter, async (req, res) => {
  const userId = currentUserId(req);
  const source = await findReadableQuiz(req.params.id as string, userId);
  await assertQuizQuota(userId, await findAuthor(userId));

  const copy = await prisma.quiz.create({
    data: {
      title: `${source.title} (kopya)`.slice(0, 100),
      description: source.description,
      emoji: source.emoji,
      color: source.color,
      isPublic: false,
      ownerId: userId,
      questions: copyQuestionsData(source),
    },
    select: { id: true },
  });
  res.status(201).json(copy);
});
