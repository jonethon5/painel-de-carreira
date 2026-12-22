import { Eye, GraduationCap, PartyPopper, Repeat } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { EmptyState } from '../../components/EmptyState';
import { Topbar } from '../../components/Topbar';
import { dailyQueue, dailyReview, studyLimitsOf, type ReviewItem } from '../../domain/dailyReview';
import { formatDayMonth, toLocalDate } from '../../domain/dates';
import { REVIEW_GRADE_LABELS, REVIEW_GRADES, type ReviewGrade } from '../../domain/enums';
import { exerciseCode, exerciseStatus, topicExerciseList } from '../../domain/exercises';
import { fileNameFor, languageFor } from '../../domain/highlight';
import { compareLanguage, reviewStepLabel } from '../../domain/learning';
import { reviewSchedule } from '../../domain/review';
import { REVIEW_STEPS } from '../../domain/schemas';
import { termLabel } from '../../domain/terms';
import type { Term, Topic } from '../../domain/types';
import { CodeView } from './CodeEditor';
import { DifficultyBadge, ExerciseStatusPill } from './ExerciseBits';
import { exercisePath, termPath, topicPath } from './presentation';
import { useLearningActions } from './useLearningActions';
import { useTermActions } from './useTermActions';

/** Fila de hoje (com os limites do dia) ou um item só (?topico= ou ?termo=). */
function useReviewQueue() {
  const { topics, terms, tracks, settings } = useData();
  const [params] = useSearchParams();
  const topicId = params.get('topico');
  const termId = params.get('termo');
  const limits = studyLimitsOf(settings);
  // A ordem das trilhas decide a divisão do limite de tópicos (posição 1 recebe mais).
  const daily = dailyReview(topics, terms, toLocalDate(new Date()), limits, tracks);
  if (topicId) {
    return {
      key: `topico-${topicId}`,
      items: topics.filter((t) => t.id === topicId).map((t) => ({ kind: 'topic', id: t.id })),
      deferred: 0,
      split: '',
      limits,
    } as const;
  }
  if (termId) {
    return {
      key: `termo-${termId}`,
      items: terms.filter((t) => t.id === termId).map((t) => ({ kind: 'term', id: t.id })),
      deferred: 0,
      split: '',
      limits,
    } as const;
  }
  const names = new Map(tracks.map((t) => [t.id, t.name]));
  const termCount = daily.doneTerms + daily.terms.length;
  const split = [
    daily.byTrack.length > 0 &&
      `Tópicos: ${daily.byTrack.map((s) => `${names.get(s.trackId) ?? 'Sem trilha'} ${s.count}`).join(', ')}`,
    termCount > 0 && `Termos: ${termCount}`,
  ]
    .filter(Boolean)
    .join(' · ');
  return {
    key: 'hoje',
    items: dailyQueue(daily),
    deferred: daily.deferredTopics + daily.deferredTerms,
    split,
    limits,
  } as const;
}

export function ReviewPage() {
  const { ready } = useData();
  const queue = useReviewQueue();
  if (!ready) return null;
  return (
    <ReviewSession
      key={queue.key}
      latest={queue.items as ReviewItem[]}
      deferred={queue.deferred}
      split={queue.split}
      limitsText={`${queue.limits.topicReviewsPerDay} tópicos e ${queue.limits.termReviewsPerDay} termos por dia`}
    />
  );
}

const crumbs = [
  { label: 'Aprendizado', to: '/aprendizado', icon: <GraduationCap size={14} aria-hidden /> },
  { label: 'Revisão' },
];

const sameItem = (a: ReviewItem, b: ReviewItem) => a.kind === b.kind && a.id === b.id;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function ReviewSession({
  latest,
  deferred,
  split,
  limitsText,
}: {
  latest: ReviewItem[];
  deferred: number;
  /** A conta do dia por trilha, ex.: "Tópicos: Java 2, SQL 1 · Termos: 3". */
  split: string;
  limitsText: string;
}) {
  const { topics, terms } = useData();
  const actions = useLearningActions();
  const termActions = useTermActions();
  const [queue, setQueue] = useState(latest);
  const [index, setIndex] = useState(0);
  const [grades, setGrades] = useState<ReviewGrade[]>([]);
  // Cada item aparece uma vez na sessão; o que entrar depois de abrir (termo liberado agora)
  // vai para o fim da fila.
  const extra = latest.filter((item) => !queue.some((q) => sameItem(q, item)));
  if (extra.length > 0) setQueue([...queue, ...extra]);

  const deferredText =
    deferred > 0
      ? `${plural(deferred, 'ficou', 'ficaram')} para amanhã (limite de ${limitsText}).`
      : '';

  if (queue.length === 0) {
    return (
      <>
        <Topbar crumbs={crumbs} />
        <EmptyState
          icon={<Repeat size={32} strokeWidth={1.5} aria-hidden />}
          title={deferred > 0 ? 'Revisões de hoje concluídas' : 'Nada para revisar hoje'}
          action={
            <Link to="/aprendizado" className="btn">
              Voltar ao Aprendizado
            </Link>
          }
        >
          {deferred > 0
            ? `${split ? `Hoje — ${split}. ` : ''}${deferredText}`
            : `Os tópicos entram aqui depois de você escrever a explicação ou marcar a revisão num exercício; os termos, quando são liberados. Os intervalos crescem com a nota: ${REVIEW_STEPS.join(', ')} dias.`}
        </EmptyState>
      </>
    );
  }

  if (index >= queue.length) {
    const count = (grade: ReviewGrade) => grades.filter((g) => g === grade).length;
    return (
      <>
        <Topbar crumbs={crumbs} />
        <EmptyState
          icon={<PartyPopper size={32} strokeWidth={1.5} aria-hidden />}
          title="Revisão concluída"
          action={
            <Link to="/aprendizado" className="btn btn-primary">
              Voltar ao Aprendizado
            </Link>
          }
        >
          {REVIEW_GRADES.filter((g) => count(g) > 0)
            .map((g) => `${REVIEW_GRADE_LABELS[g]}: ${count(g)}`)
            .join(' · ')}
          {count('again') > 0 ? '. Os que você errou voltam amanhã.' : '.'}
          {split && ` Hoje — ${split}.`}
          {deferredText && ` ${deferredText}`}
        </EmptyState>
      </>
    );
  }

  const item = queue[index];
  const topic = item?.kind === 'topic' ? topics.find((t) => t.id === item.id) : undefined;
  const term = item?.kind === 'term' ? terms.find((t) => t.id === item.id) : undefined;
  const advance = () => setIndex((i) => i + 1);
  const left = queue.length - index;

  const done = async (grade: ReviewGrade, save: () => Promise<unknown>) => {
    await save();
    setGrades((list) => [...list, grade]);
    advance();
  };

  return (
    <>
      <Topbar
        crumbs={crumbs}
        actions={
          <span className="muted">
            {index + 1} de {queue.length}
          </span>
        }
      />
      <div className="content content-narrow">
        <div
          className="review-progress"
          role="progressbar"
          aria-label="Progresso da revisão"
          aria-valuenow={index}
          aria-valuemin={0}
          aria-valuemax={queue.length}
        >
          <span style={{ width: `${(index / queue.length) * 100}%` }} />
        </div>
        <p className="review-meta" aria-live="polite">
          {left === 1 ? 'Falta 1' : `Faltam ${left}`}
          {deferred > 0 && ` · ${plural(deferred, 'ficou', 'ficaram')} para amanhã`}
        </p>
        {split && (
          <p className="review-split" title="Pela ordem das trilhas em Aprendizado">
            Conta do dia — {split}
          </p>
        )}
        {/* A chave zera o que foi mostrado ao passar para o próximo item. */}
        {topic ? (
          <TopicReviewCard
            key={`topic-${topic.id}`}
            topic={topic}
            onGrade={(grade) => done(grade, () => actions.review(topic, grade))}
          />
        ) : term ? (
          <TermReviewCard
            key={`term-${term.id}`}
            term={term}
            onGrade={(grade) => done(grade, () => termActions.review(term, grade))}
          />
        ) : (
          // Excluído durante a revisão: segue para o próximo.
          <button type="button" className="btn" onClick={advance}>
            Próximo
          </button>
        )}
      </div>
    </>
  );
}

/** As quatro notas, cada uma com a data em que o item volta. */
function GradeButtons({
  item,
  ready,
  onGrade,
  hint,
}: {
  item: { reviewStep: number };
  ready: boolean;
  onGrade: (grade: ReviewGrade) => Promise<void>;
  hint: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const today = toLocalDate(new Date());

  const grade = async (value: ReviewGrade) => {
    if (busy) return;
    setBusy(true);
    try {
      await onGrade(value);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {ready ? (
        <div className="review-grades" role="group" aria-label="Nota da revisão">
          {REVIEW_GRADES.map((value) => {
            const due = reviewSchedule(item, value, today).due;
            return (
              <button
                key={value}
                type="button"
                className="btn btn-lg review-grade"
                data-grade={value}
                aria-label={`${REVIEW_GRADE_LABELS[value]}: ${formatDayMonth(due)}`}
                disabled={busy}
                onClick={() => void grade(value)}
              >
                <strong>{REVIEW_GRADE_LABELS[value]}</strong>
                <span>{formatDayMonth(due)}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="side-hint">Veja a resposta para dar a nota.</p>
      )}
      <p className="side-hint">
        Errei volta amanhã; Difícil repete o intervalo; Bom avança; Fácil pula um passo. {hint}
      </p>
    </>
  );
}

function AttemptField({ hint }: { hint: string }) {
  const [attempt, setAttempt] = useState('');
  return (
    <label className="field">
      <span className="field-label">Explique agora, sem olhar (não é salvo)</span>
      <textarea
        className="input"
        rows={4}
        value={attempt}
        onChange={(e) => setAttempt(e.target.value)}
        placeholder={hint}
      />
    </label>
  );
}

function TopicReviewCard({
  topic,
  onGrade,
}: {
  topic: Topic;
  onGrade: (grade: ReviewGrade) => Promise<void>;
}) {
  const { tracks, exercises } = useData();
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  const [explanationShown, setExplanationShown] = useState(false);
  const track = tracks.find((t) => t.id === topic.trackId);
  const linked = topicExerciseList(exercises, topic.id);
  const compare = compareLanguage(track);

  const reveal = (id: string) => setShown((current) => new Set(current).add(id));

  return (
    <article className="review-card">
      <span className="lesson-kicker">
        <span className="review-kind">Tópico</span>
        {track?.name ?? 'Sem trilha'} · {reviewStepLabel(topic.reviewStep)}
      </span>
      <h1>{topic.title}</h1>

      <section className="review-block" aria-labelledby="review-questions-title">
        <h2 id="review-questions-title">Perguntas de revisão</h2>
        {topic.questions.length === 0 ? (
          <p className="muted">
            Sem perguntas ainda. <Link to={topicPath(topic.id)}>Escreva algumas no tópico</Link>.
          </p>
        ) : (
          <ol className="review-question-list">
            {topic.questions.map((q) => (
              <li key={q.id}>
                <p className="review-question">{q.question}</p>
                {shown.has(q.id) ? (
                  <p className="review-question-answer prewrap">
                    {q.answer?.trim() || 'Sem resposta escrita.'}
                  </p>
                ) : (
                  <button type="button" className="btn btn-ghost" onClick={() => reveal(q.id)}>
                    <Eye size={14} aria-hidden />
                    Mostrar resposta
                  </button>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      <AttemptField hint="Escreva ou fale em voz alta, depois compare com a sua explicação." />

      <section className="review-block" aria-labelledby="review-explanation-title">
        <h2 id="review-explanation-title">Com as suas palavras</h2>
        {explanationShown ? (
          <div className="review-answer">
            {topic.oneLiner && (
              <p>
                <strong>Em uma frase:</strong> {topic.oneLiner}
              </p>
            )}
            <p className="prewrap">{topic.explanation?.trim() || 'Sem explicação escrita.'}</p>
            {topic.example && (
              <div className={compare && topic.compareExample ? 'code-pair' : undefined}>
                <CodeView
                  code={topic.example}
                  fileName={fileNameFor(track?.name, 'exemplo')}
                  language={languageFor(track?.name)}
                  label={`Exemplo em ${track?.name ?? 'código'}`}
                />
                {compare && topic.compareExample && (
                  <CodeView
                    code={topic.compareExample}
                    fileName={fileNameFor(compare, 'exemplo')}
                    language={languageFor(compare)}
                    label={`Equivalente em ${compare}`}
                  />
                )}
              </div>
            )}
          </div>
        ) : (
          <button type="button" className="btn" onClick={() => setExplanationShown(true)}>
            <Eye size={14} aria-hidden />
            Mostrar minha explicação
          </button>
        )}
      </section>

      {linked.length > 0 && (
        <section className="review-block" aria-labelledby="review-exercises-title">
          <h2 id="review-exercises-title">Exercícios deste tópico</h2>
          <ul className="topic-exercises-list">
            {linked.map((exercise) => (
              <li key={exercise.id}>
                <Link to={exercisePath(exercise.id)}>
                  <span className="exercise-number">{exerciseCode(exercise)}</span>
                  <span className="exercise-name">{exercise.title}</span>
                  <DifficultyBadge difficulty={exercise.difficulty} />
                  <ExerciseStatusPill status={exerciseStatus(exercise)} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <GradeButtons
        item={topic}
        ready={explanationShown || shown.size > 0}
        onGrade={onGrade}
        hint={<Link to={topicPath(topic.id)}>Abrir o tópico</Link>}
      />
    </article>
  );
}

function TermReviewCard({
  term,
  onGrade,
}: {
  term: Term;
  onGrade: (grade: ReviewGrade) => Promise<void>;
}) {
  const { tracks } = useData();
  const [shown, setShown] = useState(false);
  const track = tracks.find((t) => t.id === term.trackId);

  return (
    <article className="review-card">
      <span className="lesson-kicker">
        <span className="review-kind review-kind-term">Termo</span>
        {[track?.name, term.area ?? 'Sem área', reviewStepLabel(term.reviewStep)]
          .filter(Boolean)
          .join(' · ')}
      </span>
      <h1>{termLabel(term)}</h1>

      <section className="review-block" aria-labelledby="review-term-question">
        <h2 id="review-term-question">Pergunta</h2>
        <p className="review-question">Explique sem olhar: o que é e para que serve?</p>
      </section>

      <AttemptField hint="Escreva ou fale em voz alta, depois compare com o que você escreveu." />

      <section className="review-block" aria-labelledby="review-term-answer">
        <h2 id="review-term-answer">O que você escreveu</h2>
        {shown ? (
          <div className="review-answer">
            <p>
              <strong>O que é:</strong>{' '}
              <span className="prewrap">{term.meaning?.trim() || 'Sem texto ainda.'}</span>
            </p>
            {term.purpose && (
              <p>
                <strong>Para que serve:</strong> <span className="prewrap">{term.purpose}</span>
              </p>
            )}
            {term.example && (
              <CodeView
                code={term.example}
                fileName={fileNameFor(track?.name, 'exemplo')}
                language={languageFor(track?.name)}
                label={`Exemplo de ${term.name}`}
              />
            )}
          </div>
        ) : (
          <button type="button" className="btn" onClick={() => setShown(true)}>
            <Eye size={14} aria-hidden />
            Mostrar resposta
          </button>
        )}
      </section>

      <GradeButtons
        item={term}
        ready={shown}
        onGrade={onGrade}
        hint={<Link to={termPath(term.id)}>Abrir o termo</Link>}
      />
    </article>
  );
}
