import { Eye, GraduationCap, PartyPopper, Repeat } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { EmptyState } from '../../components/EmptyState';
import { Topbar } from '../../components/Topbar';
import { formatDayMonth, toLocalDate } from '../../domain/dates';
import { REVIEW_GRADE_LABELS, REVIEW_GRADES, type ReviewGrade } from '../../domain/enums';
import { exerciseCode, exerciseStatus, topicExerciseList } from '../../domain/exercises';
import { compareLanguage, dueTopics, reviewStepLabel } from '../../domain/learning';
import { reviewSchedule } from '../../domain/review';
import { REVIEW_STEPS } from '../../domain/schemas';
import type { Topic } from '../../domain/types';
import { DifficultyBadge, ExerciseStatusPill } from './ExerciseBits';
import { exercisePath } from './presentation';
import { useLearningActions } from './useLearningActions';

export function ReviewPage() {
  const { topics, ready } = useData();
  const [params] = useSearchParams();
  if (!ready) return null;
  // A fila é montada uma vez ao abrir; cada tópico aparece uma vez só.
  const single = params.get('topico');
  const queue = single
    ? topics.filter((t) => t.id === single).map((t) => t.id)
    : dueTopics(topics, toLocalDate(new Date())).map((t) => t.id);
  return <ReviewSession key={single ?? 'due'} initialQueue={queue} />;
}

const crumbs = [
  { label: 'Aprendizado', to: '/aprendizado', icon: <GraduationCap size={14} aria-hidden /> },
  { label: 'Revisão' },
];

function ReviewSession({ initialQueue }: { initialQueue: string[] }) {
  const { topics } = useData();
  const actions = useLearningActions();
  const [queue] = useState(initialQueue);
  const [index, setIndex] = useState(0);
  const [grades, setGrades] = useState<ReviewGrade[]>([]);

  if (queue.length === 0) {
    return (
      <>
        <Topbar crumbs={crumbs} />
        <EmptyState
          icon={<Repeat size={32} strokeWidth={1.5} aria-hidden />}
          title="Nada para revisar hoje"
          action={
            <Link to="/aprendizado" className="btn">
              Voltar ao Aprendizado
            </Link>
          }
        >
          Os tópicos entram aqui depois de você escrever a explicação ou marcar a revisão num
          exercício. Os intervalos crescem com a nota: {REVIEW_STEPS.join(', ')} dias.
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
        </EmptyState>
      </>
    );
  }

  const topic = topics.find((t) => t.id === queue[index]);
  const advance = () => setIndex((i) => i + 1);

  if (!topic) {
    // O tópico foi excluído durante a revisão: segue para o próximo.
    return (
      <>
        <Topbar crumbs={crumbs} />
        <div className="content content-narrow">
          <button type="button" className="btn" onClick={advance}>
            Próximo
          </button>
        </div>
      </>
    );
  }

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
        {/* A chave zera o que foi mostrado ao passar para o próximo tópico. */}
        <ReviewCard
          key={topic.id}
          topic={topic}
          onGrade={async (grade) => {
            await actions.review(topic, grade);
            setGrades((list) => [...list, grade]);
            advance();
          }}
        />
      </div>
    </>
  );
}

function ReviewCard({
  topic,
  onGrade,
}: {
  topic: Topic;
  onGrade: (grade: ReviewGrade) => Promise<void>;
}) {
  const { tracks, exercises } = useData();
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  const [explanationShown, setExplanationShown] = useState(false);
  const [attempt, setAttempt] = useState('');
  const [busy, setBusy] = useState(false);
  const track = tracks.find((t) => t.id === topic.trackId);
  const linked = topicExerciseList(exercises, topic.id);
  const today = toLocalDate(new Date());
  // As notas aparecem depois de ver alguma resposta.
  const canGrade = explanationShown || shown.size > 0;

  const reveal = (id: string) => setShown((current) => new Set(current).add(id));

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
    <article className="review-card">
      <span className="lesson-kicker">
        {track?.name ?? 'Sem trilha'} · {reviewStepLabel(topic.reviewStep)}
      </span>
      <h1>{topic.title}</h1>

      <section className="review-block" aria-labelledby="review-questions-title">
        <h2 id="review-questions-title">Perguntas de revisão</h2>
        {topic.questions.length === 0 ? (
          <p className="muted">
            Sem perguntas ainda.{' '}
            <Link to={`/aprendizado/topico/${topic.id}`}>Escreva algumas no tópico</Link>.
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

      <label className="field">
        <span className="field-label">Explique agora, sem olhar (não é salvo)</span>
        <textarea
          className="input"
          rows={4}
          value={attempt}
          onChange={(e) => setAttempt(e.target.value)}
          placeholder="Escreva ou fale em voz alta, depois compare com a sua explicação."
        />
      </label>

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
              <div className="code-pair">
                <pre className="code-block">{topic.example}</pre>
                {topic.compareExample && (
                  <pre className="code-block" aria-label={compareLanguage(track)}>
                    {topic.compareExample}
                  </pre>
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

      {canGrade ? (
        <div className="review-grades" role="group" aria-label="Nota da revisão">
          {REVIEW_GRADES.map((value) => {
            const due = reviewSchedule(topic, value, today).due;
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
        <p className="side-hint">Veja uma resposta ou a sua explicação para dar a nota.</p>
      )}
      <p className="side-hint">
        Errei volta amanhã; Difícil repete o intervalo; Bom avança; Fácil pula um passo.{' '}
        <Link to={`/aprendizado/topico/${topic.id}`}>Abrir o tópico</Link>
      </p>
    </article>
  );
}
