import { Check, Eye, GraduationCap, PartyPopper, Repeat, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { EmptyState } from '../../components/EmptyState';
import { Topbar } from '../../components/Topbar';
import { toLocalDate } from '../../domain/dates';
import { compareLanguage, dueTopics, reviewStepLabel } from '../../domain/learning';
import { useLearningActions } from './useLearningActions';

export function ReviewPage() {
  const { topics, ready } = useData();
  const [params] = useSearchParams();
  if (!ready) return null;
  // A fila é montada uma vez ao abrir; revisar não tira o tópico da tela no meio.
  const single = params.get('topico');
  const queue = single
    ? topics.filter((t) => t.id === single).map((t) => t.id)
    : dueTopics(topics, toLocalDate(new Date())).map((t) => t.id);
  return <ReviewSession key={single ?? 'due'} initialQueue={queue} />;
}

function ReviewSession({ initialQueue }: { initialQueue: string[] }) {
  const { topics, tracks } = useData();
  const actions = useLearningActions();
  const [queue] = useState(initialQueue);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [attempt, setAttempt] = useState('');
  const [remembered, setRemembered] = useState(0);

  const crumbs = [
    { label: 'Aprendizado', to: '/aprendizado', icon: <GraduationCap size={14} aria-hidden /> },
    { label: 'Revisão' },
  ];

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
          Os tópicos entram aqui 1, 3, 7 e 21 dias depois de você escrever a explicação.
        </EmptyState>
      </>
    );
  }

  if (index >= queue.length) {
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
          Você conseguiu explicar {remembered} de {queue.length}.{' '}
          {remembered < queue.length
            ? 'Os que não foram voltam amanhã.'
            : 'As próximas revisões ficaram mais espaçadas.'}
        </EmptyState>
      </>
    );
  }

  const topic = topics.find((t) => t.id === queue[index]);
  const track = topic ? tracks.find((t) => t.id === topic.trackId) : undefined;

  const next = async (ok: boolean) => {
    if (topic) await actions.review(topic, ok);
    if (ok) setRemembered((n) => n + 1);
    setRevealed(false);
    setAttempt('');
    setIndex((i) => i + 1);
  };

  if (!topic) {
    // O tópico foi excluído durante a revisão: segue para o próximo.
    return (
      <>
        <Topbar crumbs={crumbs} />
        <div className="content content-narrow">
          <button type="button" className="btn" onClick={() => setIndex((i) => i + 1)}>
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

        <article className="review-card">
          <span className="lesson-kicker">
            {track?.name} · {reviewStepLabel(topic.reviewStep)}
          </span>
          <h1>Explique: {topic.title}</h1>
          {topic.questions.length > 0 && (
            <ul className="review-questions">
              {topic.questions.map((q) => (
                <li key={q.id}>{q.question}</li>
              ))}
            </ul>
          )}

          <label className="field">
            <span className="field-label">Sua resposta agora, sem olhar (não é salva)</span>
            <textarea
              className="input"
              rows={5}
              value={attempt}
              onChange={(e) => setAttempt(e.target.value)}
              placeholder="Escreva ou fale em voz alta, depois compare."
              disabled={revealed}
            />
          </label>

          {!revealed ? (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={() => setRevealed(true)}
            >
              <Eye size={15} aria-hidden />
              Mostrar o que eu escrevi
            </button>
          ) : (
            <>
              <div className="review-answer">
                {topic.oneLiner && (
                  <p>
                    <strong>Em uma frase:</strong> {topic.oneLiner}
                  </p>
                )}
                <h2>Sua explicação</h2>
                <p className="prewrap">{topic.explanation ?? 'Sem explicação escrita.'}</p>
                {topic.questions.some((q) => q.answer) && (
                  <>
                    <h2>Suas respostas</h2>
                    <dl>
                      {topic.questions
                        .filter((q) => q.answer)
                        .map((q) => (
                          <div key={q.id}>
                            <dt>{q.question}</dt>
                            <dd className="prewrap">{q.answer}</dd>
                          </div>
                        ))}
                    </dl>
                  </>
                )}
                {topic.example && (
                  <>
                    <h2>Exemplo</h2>
                    <div className="code-pair">
                      <pre className="code-block">{topic.example}</pre>
                      {topic.compareExample && (
                        <pre className="code-block" aria-label={compareLanguage(track)}>
                          {topic.compareExample}
                        </pre>
                      )}
                    </div>
                  </>
                )}
              </div>
              <div className="review-actions">
                <button type="button" className="btn btn-lg" onClick={() => void next(false)}>
                  <X size={15} aria-hidden />
                  Não consegui
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  onClick={() => void next(true)}
                >
                  <Check size={15} aria-hidden />
                  Consegui explicar
                </button>
              </div>
              <p className="side-hint">
                Não conseguiu? Volta amanhã e, se estava Dominado, volta para Praticando.{' '}
                <Link to={`/aprendizado/topico/${topic.id}`}>Abrir o tópico</Link>
              </p>
            </>
          )}
        </article>
      </div>
    </>
  );
}
