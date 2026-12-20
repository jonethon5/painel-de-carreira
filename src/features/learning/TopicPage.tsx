import {
  Check,
  ClipboardCopy,
  ExternalLink,
  GraduationCap,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import { useState, type CSSProperties, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { DatePick } from '../../components/DatePick';
import { StatusIcon } from '../../components/StatusIcon';
import { Topbar } from '../../components/Topbar';
import { formatDayMonth } from '../../domain/dates';
import {
  LINK_KIND_LABELS,
  LINK_KINDS,
  TASK_STATUS_LABELS,
  TOPIC_STATUS_LABELS,
  TOPIC_STATUSES,
  type LinkKind,
} from '../../domain/enums';
import {
  compareLanguage,
  cycleSteps,
  exercisePrompt,
  explanationCheckPrompt,
  masteryBlockers,
  materialPrompt,
  reviewStepLabel,
  solutionCheckPrompt,
  solvedAnyAlone,
} from '../../domain/learning';
import { REVIEW_STEPS, reviewQuestionSchema, studyLinkSchema } from '../../domain/schemas';
import type { EntityPatch, Mistake, Topic, Track } from '../../domain/types';
import { AutoField } from './AutoField';
import { ExtraExercises } from './ExtraExercises';
import { MaterialsList } from './MaterialsList';
import { MistakeForm } from './MistakeForm';
import { StudySources } from './StudySources';
import { StudyTimer } from './StudyTimer';
import { LINK_KIND_ICON, TOPIC_STATUS_ICON, trackColor } from './presentation';
import { useLearningActions } from './useLearningActions';

export function TopicPage() {
  const { topicId } = useParams();
  const { topics, tracks, ready } = useData();
  if (!ready) return null;
  const topic = topics.find((t) => t.id === topicId);
  if (!topic) return <Navigate to="/aprendizado" replace />;
  const track = tracks.find((t) => t.id === topic.trackId);
  // A chave mantém os rascunhos dos campos enquanto o tópico é salvo.
  return <TopicLesson key={topic.id} topic={topic} track={track} />;
}

type MistakeEditing = { mistake?: Mistake } | null;

function TopicLesson({ topic, track }: { topic: Topic; track: Track | undefined }) {
  const { topics, mistakes } = useData();
  const { today } = useToday();
  const navigate = useNavigate();
  const actions = useLearningActions();
  const [mistakeEditing, setMistakeEditing] = useState<MistakeEditing>(null);

  const save = (changes: EntityPatch<Topic>) => void actions.updateTopic(topic, changes);
  const language = track?.name ?? 'a linguagem';
  const compare = compareLanguage(track);
  const steps = cycleSteps(topic);
  const blockers = masteryBlockers(topic);
  const position = topics
    .filter((t) => t.trackId === topic.trackId)
    .sort((a, b) => a.order - b.order)
    .findIndex((t) => t.id === topic.id);
  const ownMistakes = mistakes
    .filter((m) => m.topicId === topic.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const ownTasks = actions.topicTasks(topic);
  const studyTask = actions.studyTask(topic);

  return (
    <>
      <Topbar
        crumbs={[
          {
            label: 'Aprendizado',
            to: '/aprendizado',
            icon: <GraduationCap size={14} aria-hidden />,
          },
          ...(track ? [{ label: track.name, to: `/aprendizado/trilha/${track.id}` }] : []),
          { label: topic.title },
        ]}
        actions={<span className="muted hide-mobile">Salvo automaticamente</span>}
      />

      <div className="content lesson">
        <div className="lesson-main">
          <header
            className="lesson-head"
            style={{ '--track': trackColor(track?.color ?? 'gray') } as CSSProperties}
          >
            <span className="lesson-kicker">
              <span className="dot" style={{ '--dot': 'var(--track)' } as CSSProperties} />
              {track?.name}
              {position >= 0 && ` · Tópico ${position + 1}`}
            </span>
            <TitleInput topic={topic} onSave={(title) => save({ title })} />
            <ol className="cycle" aria-label="Ciclo do tópico">
              {steps.map((step, index) => (
                <li key={step.key} data-done={step.done || undefined}>
                  <a href={`#${step.key}`}>
                    <span className="cycle-mark">
                      {step.done ? <Check size={12} aria-hidden /> : index + 1}
                    </span>
                    {step.label}
                    {step.done && <span className="sr-only"> (feito)</span>}
                  </a>
                </li>
              ))}
            </ol>
          </header>

          <section className="lesson-section" id="guess">
            <h2>
              <span>1</span> Antes de estudar
            </h2>
            <AutoField
              label="O que você acha que é?"
              value={topic.guess}
              onSave={(guess) => save({ guess })}
              rows={2}
              maxLength={1000}
              placeholder="Escreva em 1 ou 2 linhas, sem pesquisar."
              hint="Errar o palpite faz a resposta certa fixar melhor."
            />
          </section>

          <section className="lesson-section" id="sources">
            <h2>Onde estudar</h2>
            <p className="section-hint">
              Buscas prontas sobre “{topic.title}”. Abrem em outra aba; nada sai daqui antes do
              clique.
            </p>
            <StudySources track={track} topicTitle={topic.title} />
            <div className="lesson-actions">
              <button
                type="button"
                className="btn"
                onClick={() => void actions.copyPrompt(materialPrompt(track, topic))}
              >
                <ClipboardCopy size={14} aria-hidden />
                Copiar prompt de material
              </button>
              <span className="side-hint">
                O que é, pra que serve, exemplos, erros comuns, entrevista e perguntas. Salve a
                resposta em PDF e guarde abaixo.
              </span>
            </div>
            <h3 className="lesson-sub">Materiais em PDF</h3>
            <MaterialsList trackId={topic.trackId} topicId={topic.id} />
            <h3 className="lesson-sub">Fontes</h3>
            <p className="section-hint">
              Conversas com IA, vídeos, cursos. A IA não abre conversas privadas nem vídeos: use os
              pedidos prontos.
            </p>
            <LinksEditor topic={topic} onSave={save} />
          </section>

          <section className="lesson-section" id="exercise">
            <h2>
              <span>2</span> Mão na massa
            </h2>
            <p className="section-hint">
              Tente sozinho por uns 15 minutos antes de pedir ajuda ou ver a resposta.
            </p>
            <div className="lesson-actions">
              <button
                type="button"
                className="btn"
                onClick={() => void actions.copyPrompt(exercisePrompt(track, topic))}
              >
                <ClipboardCopy size={14} aria-hidden />
                Copiar pedido de exercício
              </button>
              <StudyTimer />
            </div>
            {(topic.exercises?.length ?? 0) > 0 && <h3 className="lesson-sub">Exercício 1</h3>}
            <AutoField
              label="Enunciado"
              value={topic.exercise}
              onSave={(exercise) => save({ exercise })}
              rows={3}
              placeholder="Cole aqui o enunciado."
            />
            <AutoField
              label="Minha solução"
              value={topic.attempt}
              onSave={(attempt) => save({ attempt })}
              rows={8}
              maxLength={20000}
              code
            />
            <div className="lesson-row">
              <label className="check">
                <input
                  type="checkbox"
                  checked={topic.solvedAlone}
                  onChange={(e) => save({ solvedAlone: e.target.checked })}
                />
                Resolvi sem ajuda
              </label>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={!topic.attempt?.trim()}
                onClick={() => void actions.copyPrompt(solutionCheckPrompt(track, topic))}
              >
                <ClipboardCopy size={14} aria-hidden />
                Copiar pedido para conferir a solução
              </button>
            </div>
            <ExtraExercises
              topic={topic}
              track={track}
              save={save}
              copyPrompt={(text) => void actions.copyPrompt(text)}
            />
          </section>

          <section className="lesson-section">
            <h2>
              <span>3</span> {compare ? 'Comparar com o que você já sabe' : 'Exemplo mínimo'}
            </h2>
            <div className={compare ? 'code-pair' : undefined}>
              <AutoField
                label={`Exemplo mínimo em ${language}`}
                value={topic.example}
                onSave={(example) => save({ example })}
                rows={9}
                maxLength={20000}
                code
              />
              {compare && (
                <AutoField
                  label={`Equivalente em ${compare}`}
                  value={topic.compareExample}
                  onSave={(compareExample) => save({ compareExample })}
                  rows={9}
                  maxLength={20000}
                  code
                />
              )}
            </div>
            {!compare && (
              <p className="section-hint">
                Quer o exemplo lado a lado com uma linguagem que você já sabe? Ative “Comparar com”
                em Editar trilha.
              </p>
            )}
          </section>

          <section className="lesson-section" id="explanation">
            <h2>
              <span>4</span> Com as suas palavras
            </h2>
            <AutoField
              label="Explique sem olhar"
              value={topic.explanation}
              onSave={(explanation) => save({ explanation })}
              rows={5}
              placeholder="Como você explicaria numa entrevista: o que é, como funciona e por que usar."
              hint="Escrever a explicação agenda as revisões."
            />
            <div className="lesson-row">
              <label className="check">
                <input
                  type="checkbox"
                  checked={topic.explainedAlone}
                  onChange={(e) => save({ explainedAlone: e.target.checked })}
                />
                Expliquei sem consultar nada
              </label>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={!topic.explanation?.trim()}
                onClick={() => void actions.copyPrompt(explanationCheckPrompt(track, topic))}
              >
                <ClipboardCopy size={14} aria-hidden />
                Copiar pedido de correção
              </button>
            </div>
          </section>

          <section className="lesson-section">
            <h2>
              <span>5</span> Ficha do tópico
            </h2>
            <AutoField
              label="Em uma frase"
              value={topic.oneLiner}
              onSave={(oneLiner) => save({ oneLiner })}
              single
              maxLength={300}
              placeholder="O que é, curto e direto."
            />
            <AutoField
              label="Quando usar"
              value={topic.whenToUse}
              onSave={(whenToUse) => save({ whenToUse })}
              rows={2}
              maxLength={1000}
            />
            <AutoField
              label="Onde já usei"
              value={topic.usedAt}
              onSave={(usedAt) => save({ usedAt })}
              rows={2}
              maxLength={2000}
              hint="No trabalho ou num projeto. Vira resposta de entrevista."
            />
            <div className="field">
              <span className="field-label">Armadilhas (do seu diário de erros)</span>
              {ownMistakes.length > 0 && (
                <ul className="mini-list">
                  {ownMistakes.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        className="mini-item"
                        onClick={() => setMistakeEditing({ mistake: m })}
                      >
                        <strong>{m.title}</strong>
                        {m.cause && <span className="muted"> — {m.cause}</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-start"
                onClick={() => setMistakeEditing({})}
              >
                <Plus size={14} aria-hidden />
                Registrar erro
              </button>
            </div>
          </section>

          <section className="lesson-section" id="review">
            <h2>
              <span>6</span> Perguntas de revisão
            </h2>
            <p className="section-hint">
              Aparecem na revisão com a resposta escondida. Ex.: “por que usar for-each em vez do
              for com índice?”
            </p>
            <QuestionsEditor topic={topic} onSave={save} />
          </section>

          <details className="lesson-section lesson-ref">
            <summary>Resposta do Claude e anotações</summary>
            <AutoField
              label="Resposta do Claude (só para conferir)"
              value={topic.reference}
              onSave={(reference) => save({ reference })}
              rows={8}
              maxLength={30000}
              hint="Guarde aqui para consultar. O que vale como estudo é o que você escreveu acima."
            />
            <AutoField
              label="Anotações e dúvidas"
              value={topic.notes}
              onSave={(notes) => save({ notes })}
              rows={4}
            />
          </details>
        </div>

        <aside className="lesson-side">
          <div className="side-card">
            <h3>Status</h3>
            <div className="status-list" role="group" aria-label="Status do tópico">
              {TOPIC_STATUSES.map((status) => {
                const blocked = status === 'mastered' && blockers.length > 0;
                return (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={topic.status === status}
                    disabled={blocked && topic.status !== status}
                    onClick={() => void actions.setTopicStatus(topic, status)}
                  >
                    <StatusIcon kind={TOPIC_STATUS_ICON[status]} />
                    {TOPIC_STATUS_LABELS[status]}
                  </button>
                );
              })}
            </div>
            <ul className="rule-list" aria-label="Regra para Dominado">
              {[
                ['Explicação escrita', Boolean(topic.explanation?.trim())],
                ['Explicou sem olhar', topic.explainedAlone],
                ['Exercício sem ajuda', solvedAnyAlone(topic)],
              ].map(([label, done]) => (
                <li key={String(label)} data-done={done || undefined}>
                  {done ? <Check size={13} aria-hidden /> : <X size={13} aria-hidden />}
                  {label}
                </li>
              ))}
            </ul>
            <p className="side-hint">“Li e entendi” fica como Estudando.</p>
          </div>

          <div className="side-card">
            <h3>Revisões</h3>
            <div className="side-row">
              <span>Próxima</span>
              <DatePick
                label="Próxima revisão"
                value={topic.reviewDue}
                today={today}
                emptyLabel="Agendar"
                highlightDue
                onChange={(date) => void actions.setReviewDate(topic, date)}
              />
            </div>
            {topic.reviewDue ? (
              <>
                <span className="step-dots" aria-label={reviewStepLabel(topic.reviewStep)}>
                  {REVIEW_STEPS.map((days, index) => (
                    <span key={days} data-done={index < topic.reviewStep || undefined}>
                      {days}d
                    </span>
                  ))}
                </span>
                <p className="side-hint">{reviewStepLabel(topic.reviewStep)}</p>
                <button
                  type="button"
                  className="btn"
                  onClick={() => navigate(`/aprendizado/revisao?topico=${topic.id}`)}
                >
                  <Repeat size={14} aria-hidden />
                  Revisar agora
                </button>
              </>
            ) : (
              <p className="side-hint">
                Começam sozinhas quando você escrever a explicação ({REVIEW_STEPS.join(', ')} dias
                depois), ou agende acima.
              </p>
            )}
          </div>

          <div className="side-card">
            <h3>Planejamento</h3>
            <div className="side-row">
              <span>Estudar em</span>
              <DatePick
                label="Estudar em"
                value={studyTask?.dueDate}
                today={today}
                emptyLabel="Marcar data"
                clearLabel="Tirar a data"
                highlightDue
                onChange={(date) => void actions.planStudy(topic, track, date)}
              />
            </div>
            <p className="side-hint">A data vira uma tarefa em Tarefas, ligada a este tópico.</p>
            {ownTasks.length > 0 && (
              <ul className="mini-list">
                {ownTasks.map((task) => (
                  <li key={task.id}>
                    <Link to={`/tarefas?abrir=${task.id}`} className="mini-item">
                      {task.title}
                      <span className="muted">
                        {' '}
                        · {TASK_STATUS_LABELS[task.status]}
                        {task.dueDate && ` · ${formatDayMonth(task.dueDate)}`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-danger-text"
            onClick={async () => {
              if (await actions.removeTopic(topic)) {
                navigate(track ? `/aprendizado/trilha/${track.id}` : '/aprendizado');
              }
            }}
          >
            <Trash2 size={14} aria-hidden />
            Excluir tópico
          </button>
        </aside>
      </div>

      <MistakeForm
        open={mistakeEditing !== null}
        mistake={mistakeEditing?.mistake}
        defaults={{ trackId: topic.trackId, topicId: topic.id }}
        onClose={() => setMistakeEditing(null)}
        onSubmit={async (fields) => {
          await actions.saveMistake(mistakeEditing?.mistake?.id, fields);
          setMistakeEditing(null);
        }}
        onDelete={
          mistakeEditing?.mistake
            ? async () => {
                const m = mistakeEditing.mistake;
                if (m && (await actions.removeMistake(m.id, m.title))) setMistakeEditing(null);
              }
            : undefined
        }
      />
    </>
  );
}

/** Título editável no próprio cabeçalho. */
function TitleInput({ topic, onSave }: { topic: Topic; onSave: (title: string) => void }) {
  const [draft, setDraft] = useState(topic.title);
  const commit = () => {
    const title = draft.trim();
    if (!title) setDraft(topic.title);
    else if (title !== topic.title) onSave(title);
  };
  return (
    <h1 className="lesson-title">
      <label className="sr-only" htmlFor="topic-title">
        Nome do tópico
      </label>
      <input
        id="topic-title"
        value={draft}
        maxLength={160}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </h1>
  );
}

function QuestionsEditor({
  topic,
  onSave,
}: {
  topic: Topic;
  onSave: (changes: EntityPatch<Topic>) => void;
}) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');

  const add = (event: FormEvent) => {
    event.preventDefault();
    const result = reviewQuestionSchema.safeParse({
      id: crypto.randomUUID(),
      question,
      answer: answer.trim() || undefined,
    });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Pergunta inválida');
      return;
    }
    onSave({ questions: [...topic.questions, result.data] });
    setQuestion('');
    setAnswer('');
    setError('');
  };

  return (
    <>
      {topic.questions.length > 0 && (
        <ol className="question-list">
          {topic.questions.map((q) => (
            <li key={q.id}>
              <div className="question-text">
                <strong>{q.question}</strong>
                {q.answer ? (
                  <details>
                    <summary>Ver minha resposta</summary>
                    <p>{q.answer}</p>
                  </details>
                ) : (
                  <span className="muted">Sem resposta escrita</span>
                )}
              </div>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label={`Remover pergunta: ${q.question}`}
                onClick={() => onSave({ questions: topic.questions.filter((x) => x.id !== q.id) })}
              >
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ol>
      )}
      <form className="inline-form" onSubmit={add}>
        <input
          className="input"
          aria-label="Nova pergunta"
          placeholder="Nova pergunta"
          value={question}
          maxLength={500}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <textarea
          className="input"
          aria-label="Sua resposta"
          placeholder="Sua resposta, com as suas palavras (fica escondida na revisão)"
          rows={2}
          value={answer}
          maxLength={3000}
          onChange={(e) => setAnswer(e.target.value)}
        />
        {error && <span className="field-error">{error}</span>}
        <button type="submit" className="btn" disabled={!question.trim()}>
          <Plus size={14} aria-hidden />
          Adicionar pergunta
        </button>
      </form>
    </>
  );
}

function LinksEditor({
  topic,
  onSave,
}: {
  topic: Topic;
  onSave: (changes: EntityPatch<Topic>) => void;
}) {
  const [kind, setKind] = useState<LinkKind>('ai');
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');

  const add = (event: FormEvent) => {
    event.preventDefault();
    const result = studyLinkSchema.safeParse({
      id: crypto.randomUUID(),
      kind,
      label,
      url: url.trim() || undefined,
    });
    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Fonte inválida');
      return;
    }
    onSave({ links: [...topic.links, result.data] });
    setLabel('');
    setUrl('');
    setError('');
  };

  return (
    <>
      {topic.links.length > 0 && (
        <ul className="link-list">
          {topic.links.map((link) => {
            const Icon = LINK_KIND_ICON[link.kind];
            return (
              <li key={link.id}>
                <Icon size={15} aria-hidden />
                <span className="link-text">
                  {link.url ? (
                    <a href={link.url} target="_blank" rel="noopener noreferrer">
                      {link.label}
                      <ExternalLink size={12} aria-hidden />
                    </a>
                  ) : (
                    link.label
                  )}
                  <span className="muted"> · {LINK_KIND_LABELS[link.kind]}</span>
                </span>
                <button
                  type="button"
                  className="icon-btn icon-btn-sm"
                  aria-label={`Remover fonte: ${link.label}`}
                  onClick={() => onSave({ links: topic.links.filter((l) => l.id !== link.id) })}
                >
                  <X size={14} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <form className="inline-form inline-form-row" onSubmit={add}>
        <select
          className="input"
          aria-label="Tipo de fonte"
          value={kind}
          onChange={(e) => setKind(e.target.value as LinkKind)}
        >
          {LINK_KINDS.map((k) => (
            <option key={k} value={k}>
              {LINK_KIND_LABELS[k]}
            </option>
          ))}
        </select>
        <input
          className="input"
          aria-label="Nome da fonte"
          placeholder={kind === 'ai' ? 'Nome da conversa' : 'Nome'}
          value={label}
          maxLength={200}
          onChange={(e) => setLabel(e.target.value)}
        />
        <input
          className="input"
          type="url"
          inputMode="url"
          aria-label="Link (opcional)"
          placeholder="https:// (opcional)"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button type="submit" className="btn" disabled={!label.trim()}>
          <Plus size={14} aria-hidden />
          Adicionar
        </button>
        {error && <span className="field-error">{error}</span>}
      </form>
    </>
  );
}
