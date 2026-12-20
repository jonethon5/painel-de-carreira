import {
  Award,
  BookOpen,
  CalendarClock,
  Check,
  ListTodo,
  Pencil,
  Plus,
  School,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { EmptyState } from '../../components/EmptyState';
import { Tile } from '../../components/Tile';
import { Topbar } from '../../components/Topbar';
import {
  collegeAgenda,
  courseProgress,
  disciplineGrade,
  isActiveDiscipline,
  nextDeadline,
  pendingCount,
  shouldSuggestCompletion,
  sortDisciplines,
  timeLeftLabel,
} from '../../domain/college';
import { formatDayMonth } from '../../domain/dates';
import type { Assessment, Discipline } from '../../domain/types';
import { AssessmentStateChip, DisciplineStatusChip } from './CollegeChips';
import { CompletionNotice } from './CompletionNotice';
import { CourseDialog } from './CourseDialog';
import { DisciplineForm } from './DisciplineForm';
import { assessmentKindLabel, formatGrade, toneClass } from './presentation';
import { SubmitDialog } from './SubmitDialog';
import { useCollegeActions } from './useCollegeActions';

const DAY_MS = 86_400_000;

export function CollegePage() {
  const { disciplines, assessments, settings, ready } = useData();
  const { now, today } = useToday();
  const actions = useCollegeActions();
  const [creating, setCreating] = useState(false);
  const [editingCourse, setEditingCourse] = useState(false);
  const [submitting, setSubmitting] = useState<Assessment | null>(null);

  const sorted = useMemo(() => sortDisciplines(disciplines), [disciplines]);
  const agenda = useMemo(
    () => collegeAgenda(disciplines, assessments, now),
    [disciplines, assessments, now],
  );
  const progress = courseProgress(disciplines);
  const active = sorted.filter(isActiveDiscipline);
  const upcoming = sorted.filter((d) => d.status === 'upcoming');
  const done = sorted.filter((d) => d.status === 'done');

  const closingIn = (days: number) =>
    agenda.filter((e) => e.closes && e.closes.getTime() - now.getTime() <= days * DAY_MS).length;
  const activeAverage = average(
    active
      .map((d) => disciplineGrade(assessments.filter((a) => a.disciplineId === d.id)).average)
      .filter((v): v is number => v !== null),
  );
  const college = settings.college;
  const finished = sorted.filter((d) => shouldSuggestCompletion(d, assessments, now));

  const newButton = (
    <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
      <Plus size={15} aria-hidden />
      <span className="hide-mobile">Nova disciplina</span>
      <span className="hide-desktop">Nova</span>
    </button>
  );

  return (
    <>
      <Topbar
        crumbs={[{ label: 'Faculdade', icon: <School size={14} aria-hidden /> }]}
        actions={
          <>
            <button type="button" className="btn" onClick={() => setEditingCourse(true)}>
              <Pencil size={14} aria-hidden />
              <span className="hide-mobile">Editar curso</span>
            </button>
            {newButton}
          </>
        }
      />

      {ready && disciplines.length === 0 ? (
        <EmptyState
          icon={<School size={32} strokeWidth={1.5} aria-hidden />}
          title="Sua faculdade aparece aqui"
          action={newButton}
        >
          Cadastre as disciplinas, as provas e os trabalhos com as datas de abertura e fechamento.
          Os prazos entram no calendário, no Início e nos alertas, com cor: vermelho quando faltam
          menos de 3 dias, amarelo com menos de 10.
        </EmptyState>
      ) : (
        <div className="content content-wide">
          <CompletionNotice disciplines={finished} />
          <header className="college-head">
            <div>
              <h1>{college?.course ?? 'Seu curso'}</h1>
              <p className="muted">
                {[college?.institution, college?.phase].filter(Boolean).join(' · ') || (
                  <button type="button" className="link-btn" onClick={() => setEditingCourse(true)}>
                    Informar instituição e fase
                  </button>
                )}
              </p>
            </div>
            {progress.total > 0 && <CourseBar progress={progress} />}
          </header>

          <div className="tiles">
            <Tile
              icon={<BookOpen size={16} aria-hidden />}
              value={active.length}
              label={active.length === 1 ? 'disciplina em andamento' : 'disciplinas em andamento'}
            />
            <Tile
              icon={<ListTodo size={16} aria-hidden />}
              value={agenda.length}
              label={agenda.length === 1 ? 'pendência' : 'pendências'}
              highlight={agenda.length > 0}
            />
            <Tile
              icon={<CalendarClock size={16} aria-hidden />}
              value={closingIn(7)}
              label={`fecham em 7 dias · ${closingIn(30)} em 30`}
              highlight={closingIn(7) > 0}
            />
            <Tile
              icon={<Award size={16} aria-hidden />}
              value={activeAverage === null ? '—' : formatGrade(activeAverage)}
              label="média parcial das disciplinas em andamento"
            />
          </div>

          <section className="college-section">
            <h2 className="section-title">O que fazer agora</h2>
            {agenda.length === 0 ? (
              <p className="college-empty">Nada pendente. Tudo entregue por aqui.</p>
            ) : (
              <ul className="college-agenda">
                {agenda.map(({ assessment, discipline, state }) => (
                  <li key={assessment.id}>
                    <AssessmentStateChip item={assessment} now={now} />
                    <Link to={`/faculdade/${discipline.id}`} className="college-agenda-main">
                      <strong>{assessment.title}</strong>
                      <span className="muted">
                        {[discipline.name, assessmentKindLabel(assessment)]
                          .filter((part) => part !== assessment.title)
                          .join(' · ')}
                        {assessment.weight !== undefined &&
                          ` · peso ${formatGrade(assessment.weight)}%`}
                        {assessment.closesDate &&
                          ` · fecha ${formatDayMonth(assessment.closesDate)}${assessment.closesTime ? ` às ${assessment.closesTime}` : ''}`}
                      </span>
                    </Link>
                    {state === 'open' && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setSubmitting(assessment)}
                      >
                        <Check size={13} aria-hidden />
                        {assessment.kind === 'exam' ? 'Fiz' : 'Entreguei'}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {active.length > 0 && (
            <section className="college-section">
              <h2 className="section-title">Em andamento</h2>
              <div className="college-cards">
                {active.map((d) => (
                  <DisciplineCard key={d.id} discipline={d} assessments={assessments} now={now} />
                ))}
              </div>
            </section>
          )}

          {upcoming.length > 0 && <DisciplineList title="Pendentes ou futuras" items={upcoming} />}
          {done.length > 0 && <DisciplineList title="Concluídas" items={done} showGrade />}
        </div>
      )}

      <DisciplineForm
        open={creating}
        currentPhase={college?.phase}
        onClose={() => setCreating(false)}
        onSubmit={async (fields) => {
          await actions.saveDiscipline(undefined, fields);
          setCreating(false);
        }}
      />
      <CourseDialog
        open={editingCourse}
        college={college}
        onClose={() => setEditingCourse(false)}
        onSave={actions.saveCollege}
      />
      <SubmitDialog
        item={submitting}
        today={today}
        onClose={() => setSubmitting(null)}
        onConfirm={actions.markSubmitted}
      />
    </>
  );
}

function DisciplineCard({
  discipline,
  assessments,
  now,
}: {
  discipline: Discipline;
  assessments: Assessment[];
  now: Date;
}) {
  const own = assessments.filter((a) => a.disciplineId === discipline.id);
  const pending = pendingCount(discipline.id, own, now);
  const next = nextDeadline(discipline.id, own, now);
  const grade = disciplineGrade(own);
  return (
    <Link to={`/faculdade/${discipline.id}`} className="college-card">
      <div className="college-card-head">
        <strong>{discipline.name}</strong>
        <DisciplineStatusChip status={discipline.status} />
      </div>
      <span className="muted">
        {[
          discipline.code,
          discipline.endDate && `até ${formatDayMonth(discipline.endDate)}`,
          `${own.length} ${own.length === 1 ? 'item' : 'itens'}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
      <dl className="college-card-stats">
        <div>
          <dt>Média parcial</dt>
          <dd>{grade.average === null ? '—' : formatGrade(grade.average)}</dd>
        </div>
        <div>
          <dt>Pendências</dt>
          <dd className={pending > 0 ? 'is-pending' : undefined}>{pending}</dd>
        </div>
      </dl>
      {next ? (
        <span className={`chip ${toneClass(next, now)} college-card-next`}>
          <CalendarClock size={12} aria-hidden />
          {next.title}: {timeLeftLabel(next, now)}
        </span>
      ) : (
        <span className="muted college-card-next">Nenhum prazo em aberto</span>
      )}
    </Link>
  );
}

function DisciplineList({
  title,
  items,
  showGrade = false,
}: {
  title: string;
  items: Discipline[];
  showGrade?: boolean;
}) {
  return (
    <section className="college-section">
      <h2 className="section-title">
        {title} ({items.length})
      </h2>
      <ul className="college-list">
        {items.map((d) => (
          <li key={d.id}>
            <Link to={`/faculdade/${d.id}`}>
              <span className="college-list-name">{d.name}</span>
              <span className="muted">{[d.code, d.phase].filter(Boolean).join(' · ')}</span>
              {showGrade && (
                <span className="college-list-grade">
                  {d.finalGrade !== undefined ? formatGrade(d.finalGrade) : '—'}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CourseBar({ progress }: { progress: ReturnType<typeof courseProgress> }) {
  const parts = [
    {
      key: 'done',
      value: progress.done,
      label: progress.done === 1 ? 'concluída' : 'concluídas',
    },
    { key: 'active', value: progress.in_progress + progress.extended, label: 'em andamento' },
    {
      key: 'upcoming',
      value: progress.upcoming,
      label: progress.upcoming === 1 ? 'pendente ou futura' : 'pendentes ou futuras',
    },
  ];
  return (
    <div className="course-bar">
      <div className="course-bar-track" aria-hidden>
        {parts.map(
          (p) =>
            p.value > 0 && (
              <span key={p.key} className={`course-bar-${p.key}`} style={{ flexGrow: p.value }} />
            ),
        )}
      </div>
      <p className="course-bar-legend">
        {parts.map((p) => (
          <span key={p.key}>
            <span className={`course-bar-dot course-bar-${p.key}`} aria-hidden />
            {p.value} {p.label}
          </span>
        ))}
      </p>
    </div>
  );
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}
