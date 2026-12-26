import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  MAX_CHOICES,
  MAX_EXPLANATION_LENGTH,
  MAX_QUESTIONS_PER_QUIZ,
  MIN_CHOICES,
  QUESTION_TIME_LIMITS,
  quizInputSchema,
  randomQuizCover,
  type QuizCover,
  type QuizDetail,
} from '@canli-quiz/shared';
import { ChoiceShape } from '../components/ChoiceShape';
import { ImageUrlField } from '../components/ImageUrlField';
import { QuizCoverPicker } from '../components/QuizCover';
import {
  Alert,
  BackLink,
  Button,
  Card,
  FieldError,
  inputClass,
  PageHeader,
  Spinner,
  TextField,
} from '../components/ui';
import { api, ApiRequestError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { choiceStyle } from '../lib/game';
import { zodFieldErrors } from '../lib/errors';

// Editördeki her öğenin React listeleri için sabit bir anahtarı olur.
interface ChoiceDraft {
  key: string;
  text: string;
  isCorrect: boolean;
}
interface QuestionDraft {
  key: string;
  text: string;
  imageUrl: string;
  timeLimitSec: number;
  doublePoints: boolean;
  explanation: string;
  choices: ChoiceDraft[];
}
interface QuizDraft {
  title: string;
  description: string;
  cover: QuizCover;
  isPublic: boolean;
  questions: QuestionDraft[];
}

const newKey = () => crypto.randomUUID();

const emptyQuestion = (): QuestionDraft => ({
  key: newKey(),
  text: '',
  imageUrl: '',
  timeLimitSec: 20,
  doublePoints: false,
  explanation: '',
  choices: Array.from({ length: 4 }, (_, i) => ({ key: newKey(), text: '', isCorrect: i === 0 })),
});

/** "Doğru" ve "Yanlış" şıklarıyla hazır gelen soru; doğru cevap sonradan değiştirilebilir. */
const trueFalseQuestion = (): QuestionDraft => ({
  ...emptyQuestion(),
  timeLimitSec: 10,
  choices: [
    { key: newKey(), text: 'Doğru', isCorrect: true },
    { key: newKey(), text: 'Yanlış', isCorrect: false },
  ],
});

const emptyDraft = (): QuizDraft => ({
  title: '',
  description: '',
  cover: randomQuizCover(),
  isPublic: false,
  questions: [emptyQuestion()],
});

const fromDetail = (quiz: QuizDetail): QuizDraft => ({
  title: quiz.title,
  description: quiz.description ?? '',
  cover: { emoji: quiz.emoji ?? null, color: quiz.color ?? null },
  isPublic: quiz.isPublic,
  questions: quiz.questions.map((q) => ({
    key: newKey(),
    text: q.text,
    imageUrl: q.imageUrl ?? '',
    timeLimitSec: q.timeLimitSec,
    doublePoints: q.doublePoints,
    explanation: q.explanation ?? '',
    choices: q.choices.map((c) => ({ key: newKey(), text: c.text, isCorrect: !!c.isCorrect })),
  })),
});

const toInput = (draft: QuizDraft) => ({
  title: draft.title,
  description: draft.description.trim() || null,
  ...draft.cover,
  isPublic: draft.isPublic,
  questions: draft.questions.map((q) => ({
    text: q.text,
    // Boş bırakılan görsel alanı "görsel yok" demektir.
    imageUrl: q.imageUrl.trim() || null,
    timeLimitSec: q.timeLimitSec,
    doublePoints: q.doublePoints,
    explanation: q.explanation.trim() || null,
    choices: q.choices.map((c) => ({ text: c.text, isCorrect: c.isCorrect })),
  })),
});

export function QuizEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  // Demo hesapları quiz yayınlayamaz (herkese açık quizler herkesin panelinde görünür).
  const canPublish = !user?.isDemo;
  const isNew = !id;

  const [draft, setDraft] = useState<QuizDraft | null>(isNew ? emptyDraft() : null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  useEffect(() => {
    if (!id) return;
    api
      .getQuiz(id)
      .then((quiz) => {
        if (!quiz.isOwner) {
          setError('Bu quizi sadece sahibi düzenleyebilir. Panelden kopyalayabilirsin.');
          return;
        }
        setDraft(fromDetail(quiz));
      })
      .catch((err) => setError(err instanceof ApiRequestError ? err.message : 'Quiz yüklenemedi'));
  }, [id]);

  if (error && !draft) {
    return (
      <div className="flex flex-col items-start gap-4">
        <Alert>{error}</Alert>
        <BackLink to="/panel">Panele dön</BackLink>
      </div>
    );
  }
  if (!draft) return <Spinner />;

  const update = (fn: (d: QuizDraft) => QuizDraft) => {
    setDraft((d) => (d ? fn(d) : d));
    setSavedAt(null);
  };

  const updateQuestion = (qi: number, fn: (q: QuestionDraft) => QuestionDraft) =>
    update((d) => ({ ...d, questions: d.questions.map((q, i) => (i === qi ? fn(q) : q)) }));

  const moveQuestion = (qi: number, delta: -1 | 1) =>
    update((d) => {
      const questions = [...d.questions];
      const target = qi + delta;
      if (target < 0 || target >= questions.length) return d;
      [questions[qi], questions[target]] = [questions[target]!, questions[qi]!];
      return { ...d, questions };
    });

  async function save() {
    if (!draft) return;
    setError(null);
    const input = toInput(draft);
    const parsed = quizInputSchema.safeParse(input);
    if (!parsed.success) {
      setFields(zodFieldErrors(parsed.error));
      setError('Kaydetmeden önce işaretli alanları düzelt.');
      return;
    }
    setFields({});
    setSaving(true);
    try {
      if (isNew) {
        const { id: createdId } = await api.createQuiz(input);
        navigate(`/quiz/${createdId}/duzenle`, { replace: true });
      } else {
        await api.updateQuiz(id, input);
      }
      setSavedAt(new Date());
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setError(err.message);
        setFields(err.fields);
      } else {
        setError('Beklenmeyen bir hata oluştu');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6 pb-24">
      <PageHeader
        back={{ to: '/panel', label: 'Panele dön' }}
        title={isNew ? 'Yeni quiz' : 'Quizi düzenle'}
        description="Soruları yaz, doğru şıkkı işaretle ve kaydet. Kaydettikten sonra panelden başlatabilirsin."
      />

      <Card as="section" className="flex flex-col gap-4 p-5 sm:p-6">
        <TextField
          id="title"
          label="Başlık"
          value={draft.title}
          maxLength={100}
          onChange={(e) => update((d) => ({ ...d, title: e.target.value }))}
          error={fields.title}
        />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="description" className="text-sm font-semibold text-slate-700">
            Açıklama <span className="font-normal text-slate-500">(isteğe bağlı)</span>
          </label>
          <textarea
            id="description"
            rows={2}
            maxLength={300}
            value={draft.description}
            onChange={(e) => update((d) => ({ ...d, description: e.target.value }))}
            className={`${inputClass(Boolean(fields.description))} resize-y`}
          />
          <FieldError message={fields.description} />
        </div>
        <QuizCoverPicker
          value={draft.cover}
          title={draft.title}
          onChange={(cover) => update((d) => ({ ...d, cover }))}
        />
        <label
          className={`flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700 ring-1 ring-slate-200/70 ${canPublish ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'}`}
        >
          <input
            type="checkbox"
            checked={draft.isPublic}
            disabled={!canPublish}
            onChange={(e) => update((d) => ({ ...d, isPublic: e.target.checked }))}
            className="mt-0.5 h-4 w-4 shrink-0 rounded accent-brand-600"
          />
          <span>
            <strong className="font-semibold text-slate-900">Herkese açık</strong>
            <span className="block text-slate-500">
              {canPublish
                ? 'Diğer kullanıcılar bu quizi oynatabilir ve kendi hesaplarına kopyalayabilir. Kopyalayan kişi doğru cevapları da görür; sınav gibi kullanacaksan gizli tut. Herkese açık quizlerde uygunsuz ifade kullanılamaz.'
                : 'Demo hesabında quizler herkese açık yapılamaz. Yayınlamak için ücretsiz bir hesap açabilirsin.'}
            </span>
          </span>
        </label>
        <FieldError message={fields.isPublic} />
      </Card>

      <FieldError message={fields.questions} />

      <ol className="flex flex-col gap-4">
        {draft.questions.map((q, qi) => {
          const prefix = `questions.${qi}`;
          return (
            <Card as="li" key={q.key} className="flex flex-col gap-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2.5 font-bold text-slate-900">
                  <span className="bg-brand-gradient grid h-8 w-8 place-items-center rounded-lg text-sm text-white">
                    {qi + 1}
                  </span>
                  Soru {qi + 1}
                  {q.doublePoints && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800 ring-1 ring-amber-200">
                      ×2 puan
                    </span>
                  )}
                </h2>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Soru ${qi + 1}'i yukarı taşı`}
                    disabled={qi === 0}
                    onClick={() => moveQuestion(qi, -1)}
                  >
                    ↑
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Soru ${qi + 1}'i aşağı taşı`}
                    disabled={qi === draft.questions.length - 1}
                    onClick={() => moveQuestion(qi, 1)}
                  >
                    ↓
                  </Button>
                  <Button
                    variant="ghost-danger"
                    size="sm"
                    disabled={draft.questions.length === 1}
                    onClick={() =>
                      update((d) => ({ ...d, questions: d.questions.filter((_, i) => i !== qi) }))
                    }
                  >
                    Sil
                  </Button>
                </div>
              </div>

              <TextField
                id={`${q.key}-text`}
                label="Soru metni"
                value={q.text}
                maxLength={200}
                onChange={(e) => updateQuestion(qi, (old) => ({ ...old, text: e.target.value }))}
                error={fields[`${prefix}.text`]}
              />

              <ImageUrlField
                id={`${q.key}-image`}
                value={q.imageUrl}
                onChange={(imageUrl) => updateQuestion(qi, (old) => ({ ...old, imageUrl }))}
                error={fields[`${prefix}.imageUrl`]}
              />

              <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
                <fieldset className="flex flex-wrap items-center gap-2">
                  <legend className="mb-1.5 text-sm font-semibold text-slate-700">Süre</legend>
                  {QUESTION_TIME_LIMITS.map((sec) => (
                    <label
                      key={sec}
                      className={`cursor-pointer rounded-xl px-3 py-1.5 text-sm font-semibold transition has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-500 ${q.timeLimitSec === sec ? 'bg-brand-gradient text-white shadow-sm' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'}`}
                    >
                      <input
                        type="radio"
                        className="sr-only"
                        name={`${q.key}-time`}
                        checked={q.timeLimitSec === sec}
                        onChange={() =>
                          updateQuestion(qi, (old) => ({ ...old, timeLimitSec: sec }))
                        }
                      />
                      {sec} sn
                    </label>
                  ))}
                </fieldset>
                <label
                  className={`flex cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-semibold transition has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-500 ${q.doublePoints ? 'bg-amber-400 text-amber-950 shadow-sm' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'}`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={q.doublePoints}
                    onChange={(e) =>
                      updateQuestion(qi, (old) => ({ ...old, doublePoints: e.target.checked }))
                    }
                  />
                  <span aria-hidden>⚡</span>
                  Çift puan
                  <span
                    className={q.doublePoints ? 'text-amber-950/70' : 'font-normal text-slate-500'}
                  >
                    (×2)
                  </span>
                </label>
              </div>

              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1.5 text-sm font-semibold text-slate-700">
                  Şıklar <span className="font-normal text-slate-500">(doğru cevabı işaretle)</span>
                </legend>
                {q.choices.map((c, ci) => (
                  <div key={c.key} className="flex items-center gap-2">
                    <span
                      className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white ${choiceStyle(ci).dot}`}
                      aria-hidden
                    >
                      <ChoiceShape index={ci} className="h-4 w-4" />
                    </span>
                    <input
                      type="radio"
                      name={`${q.key}-correct`}
                      checked={c.isCorrect}
                      aria-label={`${ci + 1}. şık doğru cevap`}
                      className="h-5 w-5 shrink-0 accent-green-600"
                      onChange={() =>
                        updateQuestion(qi, (old) => ({
                          ...old,
                          choices: old.choices.map((x, i) => ({ ...x, isCorrect: i === ci })),
                        }))
                      }
                    />
                    <input
                      value={c.text}
                      maxLength={80}
                      placeholder={`${ci + 1}. şık`}
                      aria-label={`${ci + 1}. şık`}
                      onChange={(e) =>
                        updateQuestion(qi, (old) => ({
                          ...old,
                          choices: old.choices.map((x, i) =>
                            i === ci ? { ...x, text: e.target.value } : x,
                          ),
                        }))
                      }
                      className={`${inputClass(Boolean(fields[`${prefix}.choices.${ci}.text`]), c.isCorrect)} min-w-0 flex-1`}
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`${ci + 1}. şıkkı sil`}
                      disabled={q.choices.length <= MIN_CHOICES}
                      onClick={() =>
                        updateQuestion(qi, (old) => {
                          const choices = old.choices.filter((_, i) => i !== ci);
                          // Doğru cevap silindiyse ilk şık doğru olsun.
                          if (!choices.some((x) => x.isCorrect) && choices[0]) {
                            choices[0] = { ...choices[0], isCorrect: true };
                          }
                          return { ...old, choices };
                        })
                      }
                    >
                      ✕
                    </Button>
                  </div>
                ))}
                <FieldError message={fields[`${prefix}.choices`]} />
                {/* Şık metinlerindeki hatalardan ilki (ör. herkese açık quizde uygunsuz ifade). */}
                <FieldError
                  message={q.choices
                    .map((_, ci) => fields[`${prefix}.choices.${ci}.text`])
                    .find(Boolean)}
                />
                {q.choices.length < MAX_CHOICES && (
                  <Button
                    variant="ghost-brand"
                    size="sm"
                    className="self-start"
                    onClick={() =>
                      updateQuestion(qi, (old) => ({
                        ...old,
                        choices: [...old.choices, { key: newKey(), text: '', isCorrect: false }],
                      }))
                    }
                  >
                    + Şık ekle
                  </Button>
                )}
              </fieldset>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor={`${q.key}-explanation`}
                  className="text-sm font-semibold text-slate-700"
                >
                  Cevap açıklaması{' '}
                  <span className="font-normal text-slate-500">
                    (isteğe bağlı, cevap gösterilince ekranda çıkar)
                  </span>
                </label>
                <textarea
                  id={`${q.key}-explanation`}
                  rows={2}
                  maxLength={MAX_EXPLANATION_LENGTH}
                  value={q.explanation}
                  placeholder="Neden bu cevap doğru?"
                  onChange={(e) =>
                    updateQuestion(qi, (old) => ({ ...old, explanation: e.target.value }))
                  }
                  className={`${inputClass(Boolean(fields[`${prefix}.explanation`]))} resize-y`}
                />
                <FieldError message={fields[`${prefix}.explanation`]} />
              </div>
            </Card>
          );
        })}
      </ol>

      {draft.questions.length < MAX_QUESTIONS_PER_QUIZ && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Button
            variant="dashed"
            size="lg"
            onClick={() => update((d) => ({ ...d, questions: [...d.questions, emptyQuestion()] }))}
          >
            + Soru ekle
          </Button>
          <Button
            variant="dashed"
            size="lg"
            onClick={() =>
              update((d) => ({ ...d, questions: [...d.questions, trueFalseQuestion()] }))
            }
          >
            + Doğru/Yanlış sorusu
          </Button>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200/70 bg-white/85 shadow-[0_-8px_24px_-12px_rgb(15_23_42/0.15)] backdrop-blur-lg">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <div className="min-w-0 text-sm">
            {error ? (
              <span className="font-medium text-red-600">{error}</span>
            ) : savedAt ? (
              <span className="font-semibold text-emerald-700">Kaydedildi ✓</span>
            ) : (
              <span className="text-slate-500">{draft.questions.length} soru</span>
            )}
          </div>
          <Button onClick={save} disabled={saving}>
            {saving ? 'Kaydediliyor...' : 'Kaydet'}
          </Button>
        </div>
      </div>
    </div>
  );
}
