import {
  Award,
  CalendarClock,
  ExternalLink,
  ListTodo,
  Pencil,
  PlayCircle,
  Plus,
  School,
  Trophy,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { Tile } from '../../components/Tile';
import { Topbar } from '../../components/Topbar';
import {
  disciplineGrade,
  nextDeadline,
  pendingCount,
  shouldSuggestCompletion,
  sortAssessments,
  timeLeftLabel,
} from '../../domain/college';
import { lessonsEngagement } from '../../domain/lessons';
import { formatFullDate } from '../../domain/dates';
import type { AssessmentKind } from '../../domain/enums';
import type { Assessment } from '../../domain/types';
import { AssessmentForm } from './AssessmentForm';
import { AssessmentTable } from './AssessmentTable';
import { CompletionNotice } from './CompletionNotice';
import { CourseDialog } from './CourseDialog';
import { GradeSimulator } from './GradeSimulator';
import { LessonsSection } from './LessonsSection';
import { DisciplineStatusChip } from './CollegeChips';
import { DisciplineForm } from './DisciplineForm';
import { capitalize, formatGrade, toneClass } from './presentation';
import { SubmitDialog } from './SubmitDialog';
import { useCollegeActions } from './useCollegeActions';

type Editing = { kind: AssessmentKind; item?: Assessment } | null;

export function DisciplinePage() {
  const { disciplineId } = useParams();
  const { disciplines, assessments, settings, ready } = useData();
  const { now, today } = useToday();
  const navigate = useNavigate();
  const actions = useCollegeActions();
  const [editingDiscipline, setEditingDiscipline] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [submitting, setSubmitting] = useState<Assessment | null>(null);
  const [editingCourse, setEditingCourse] = useState(false);

  const discipline = disciplines.find((d) => d.id === disciplineId);
  const own = useMemo(
    () => sortAssessments(assessments.filter((a) => a.disciplineId === disciplineId)),
    [assessments, disciplineId],
  );

  if (!ready) return null;
  if (!discipline) return <Navigate to="/faculdade" replace />;

  const exams = own.filter((a) => a.kind === 'exam');
  const assignments = own.filter((a) => a.kind === 'assignment');
  const grade = disciplineGrade(own);
  const pending = pendingCount(discipline.id, own, now);
  const next = nextDeadline(discipline.id, own, now);
  const engagement = lessonsEngagement(discipline.lessons);

  const meta = [
    discipline.code && `Código ${discipline.code}`,
    discipline.uta && `UTA ${discipline.uta}`,
    discipline.block && `Bloco ${discipline.block}`,
    discipline.phase,
    discipline.startDate &&
      discipline.endDate &&
      `${formatFullDate(discipline.startDate)} a ${formatFullDate(discipline.endDate)}`,
  ].filter(Boolean);

  const tableProps = {
    now,
    onOpen: (item: Assessment) => setEditing({ kind: item.kind, item }),
    onSubmit: setSubmitting,
    onUndo: (item: Assessment) => void actions.undoSubmitted(item),
    onDelete: (item: Assessment) => void actions.removeAssessment(item),
  };

  return (
    <>
      <Topbar
        crumbs={[
          { label: 'Faculdade', to: '/faculdade', icon: <School size={14} aria-hidden /> },
          { label: discipline.name },
        ]}
        actions={
          <>
            {discipline.url && (
              <a className="btn" href={discipline.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={14} aria-hidden />
                <span className="hide-mobile">Abrir no AVA</span>
              </a>
            )}
            <button type="button" className="btn" onClick={() => setEditingDiscipline(true)}>
              <Pencil size={14} aria-hidden />
              <span className="hide-mobile">Editar</span>
            </button>
          </>
        }
      />

      <div className="content content-wide">
        {shouldSuggestCompletion(discipline, own, now) && (
          <CompletionNotice disciplines={[discipline]} />
        )}
        <header className="college-head">
          <div>
            <h1>{discipline.name}</h1>
            <p className="muted">{meta.join(' · ') || 'Sem detalhes ainda'}</p>
          </div>
          <DisciplineStatusChip status={discipline.status} />
        </header>

        <div className="tiles">
          <Tile
            icon={<Award size={16} aria-hidden />}
            value={grade.average === null ? '—' : formatGrade(grade.average)}
            label={
              grade.average === null
                ? 'média parcial · nenhuma nota ainda'
                : `média parcial · ${formatGrade(grade.gradedWeight)}% de ${formatGrade(grade.totalWeight)}% avaliado`
            }
          />
          {discipline.status === 'done' && discipline.finalGrade !== undefined && (
            <Tile
              icon={<Trophy size={16} aria-hidden />}
              value={formatGrade(discipline.finalGrade)}
              label="nota final"
              highlight
            />
          )}
          <Tile
            icon={<ListTodo size={16} aria-hidden />}
            value={pending}
            label={pending === 1 ? 'pendência' : 'pendências'}
            highlight={pending > 0}
          />
          <Tile
            icon={<CalendarClock size={16} aria-hidden />}
            value={next ? capitalize(timeLeftLabel(next, now)) : '—'}
            label={next ? `próximo prazo · ${next.title}` : 'nenhum prazo em aberto'}
            highlight={next !== undefined && toneClass(next, now) === 'chip-danger'}
          />
          <Tile
            icon={<PlayCircle size={16} aria-hidden />}
            value={engagement === null ? '—' : `${engagement}%`}
            label={
              engagement === null
                ? 'engajamento · cadastre as aulas'
                : `engajamento · ${discipline.lessons?.length ?? 0} aulas`
            }
          />
        </div>

        <LessonsSection discipline={discipline} />

        <section className="college-section">
          <div className="college-section-head">
            <h2 className="section-title">Avaliações</h2>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setEditing({ kind: 'exam' })}
            >
              <Plus size={14} aria-hidden />
              Nova avaliação
            </button>
          </div>
          {exams.length === 0 ? (
            <p className="college-empty">
              Cadastre as provas: APOLs, prova objetiva, discursiva, 2ª chamada, exame. Com a janela
              de cada uma, os prazos aparecem no calendário e no Início.
            </p>
          ) : (
            <AssessmentTable items={exams} {...tableProps} />
          )}
        </section>

        <section className="college-section">
          <div className="college-section-head">
            <h2 className="section-title">Trabalhos</h2>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setEditing({ kind: 'assignment' })}
            >
              <Plus size={14} aria-hidden />
              Novo trabalho
            </button>
          </div>
          {assignments.length === 0 ? (
            <p className="college-empty">
              Nem toda disciplina tem trabalho. Se esta tiver, cadastre aqui.
            </p>
          ) : (
            <AssessmentTable items={assignments} {...tableProps} />
          )}
        </section>

        <GradeSimulator
          assessments={own}
          passing={settings.college?.passingGrade}
          onEditPassing={() => setEditingCourse(true)}
        />

        {discipline.notes && (
          <section className="college-section">
            <h2 className="section-title">Anotações</h2>
            <p className="college-notes">{discipline.notes}</p>
          </section>
        )}
      </div>

      <DisciplineForm
        open={editingDiscipline}
        discipline={discipline}
        onClose={() => setEditingDiscipline(false)}
        onSubmit={async (fields) => {
          await actions.saveDiscipline(discipline, fields);
          setEditingDiscipline(false);
        }}
        onDelete={async () => {
          if (await actions.removeDiscipline(discipline)) {
            setEditingDiscipline(false);
            void navigate('/faculdade');
          }
        }}
      />

      <AssessmentForm
        open={editing !== null}
        kind={editing?.kind ?? 'exam'}
        disciplineId={discipline.id}
        item={editing?.item}
        onClose={() => setEditing(null)}
        onSubmit={async (fields) => {
          await actions.saveAssessment(editing?.item, fields);
          setEditing(null);
        }}
        onDelete={
          editing?.item
            ? async () => {
                if (editing.item && (await actions.removeAssessment(editing.item)))
                  setEditing(null);
              }
            : undefined
        }
      />

      <CourseDialog
        open={editingCourse}
        college={settings.college}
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
