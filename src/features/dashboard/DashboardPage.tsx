import {
  Award,
  Briefcase,
  CalendarCheck,
  ClipboardCopy,
  Flame,
  GraduationCap,
  Home,
  ListChecks,
  ListTodo,
  MessagesSquare,
  Repeat,
  School,
  Target,
} from 'lucide-react';
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useData, useToast } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { copyToClipboard } from '../../components/clipboard';
import { EmptyState } from '../../components/EmptyState';
import { Tile } from '../../components/Tile';
import { Topbar } from '../../components/Topbar';
import {
  applicationFunnel,
  applicationsInPeriod,
  applicationStreak,
  buildSummary,
  dailyDetails,
  dashboardDeadlines,
  type PeriodPreset,
  periodLabel,
  periodPhrase,
  periodTotals,
  resolvePeriod,
  todayTasks,
} from '../../domain/dashboard';
import { deadlineTone, timeLeftLabel } from '../../domain/college';
import { formatDeadline } from '../../domain/dates';
import { closeReasonBreakdown, studyRecommendations } from '../../domain/insights';
import { dailyReview, dailyReviewCount, studyLimitsOf } from '../../domain/dailyReview';
import { collegeSnapshot, learningSnapshot, submissionsInPeriod } from '../../domain/overview';
import { DEADLINE_KIND_LABELS, deadlineHref } from '../alerts/deadlineLinks';
import { ApplicationsChart } from './ApplicationsChart';
import { CloseReasonsCard } from './CloseReasonsCard';
import { FunnelChart } from './FunnelChart';
import { PeriodPicker } from './PeriodPicker';
import { ResultsCard } from './ResultsCard';
import { StudyNowCard } from './StudyNowCard';
import { TechDemandCard } from './TechDemandCard';

export function DashboardPage() {
  const {
    applications,
    tasks,
    topics,
    terms,
    tracks,
    mistakes,
    gaps,
    resumes,
    disciplines,
    assessments,
    settings,
    ready,
  } = useData();
  const { now, today } = useToday();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const period = useMemo(
    () =>
      resolvePeriod(params.get('periodo'), today, {
        start: params.get('de'),
        end: params.get('ate'),
      }),
    [params, today],
  );
  const setPeriod = (preset: PeriodPreset, custom?: { start: string; end: string }) => {
    const next = new URLSearchParams(params);
    next.set('periodo', preset);
    next.delete('de');
    next.delete('ate');
    if (custom) {
      next.set('de', custom.start);
      next.set('ate', custom.end);
    }
    setParams(next, { replace: true });
  };

  const inPeriod = useMemo(
    () => applicationsInPeriod(applications, period),
    [applications, period],
  );
  const chartDays = useMemo(
    () => dailyDetails(applications, tasks, topics, period),
    [applications, tasks, topics, period],
  );

  const streak = useMemo(() => applicationStreak(applications, today), [applications, today]);
  const funnel = useMemo(() => applicationFunnel(inPeriod), [inPeriod]);
  /** Situação atual, sem o filtro de período (para os indicadores do topo). */
  const current = useMemo(() => applicationFunnel(applications), [applications]);
  const deadlines = useMemo(
    () => dashboardDeadlines(applications, tasks, now, { disciplines, assessments }),
    [applications, tasks, disciplines, assessments, now],
  );
  const reasons = useMemo(() => closeReasonBreakdown(inPeriod), [inPeriod]);
  const recommendations = useMemo(
    () => studyRecommendations({ topics, mistakes, gaps, today }),
    [topics, mistakes, gaps, today],
  );
  const trackById = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);
  const day = todayTasks(tasks, today);
  const reviews = dailyReviewCount(
    dailyReview(topics, terms, today, studyLimitsOf(settings), tracks),
  );
  const college = useMemo(
    () => collegeSnapshot(disciplines, assessments, now),
    [disciplines, assessments, now],
  );
  const learning = learningSnapshot(topics);
  const submitted = submissionsInPeriod(assessments, period);
  const hasCollege = disciplines.length > 0;
  const tasksLeftToday = day.total - day.done;
  const nextCollege = college.next;
  const goal = settings.dailyGoal;
  const totals = periodTotals(chartDays, goal);
  const phrase = periodPhrase(period);
  const goalMet = totals.goal > 0 && totals.sent >= totals.goal;

  const copySummary = async () => {
    const text = buildSummary({ applications, tasks, topics, dailyGoal: goal, now, today });
    toast((await copyToClipboard(text)) ? 'Resumo copiado' : 'Não deu para copiar');
  };

  const isEmpty = ready && applications.length === 0 && tasks.length === 0 && topics.length === 0;

  return (
    <>
      <Topbar
        crumbs={[{ label: 'Início', icon: <Home size={14} aria-hidden /> }]}
        actions={
          !isEmpty && (
            <button type="button" className="btn" onClick={() => void copySummary()}>
              <ClipboardCopy size={15} aria-hidden />
              <span className="hide-mobile">Copiar resumo</span>
              <span className="hide-desktop">Resumo</span>
            </button>
          )
        }
      />

      {isEmpty ? (
        <EmptyState
          icon={<Home size={32} strokeWidth={1.5} aria-hidden />}
          title="Seu painel aparece aqui"
          action={
            <Link to="/candidaturas?novo=1" className="btn btn-primary">
              Adicionar candidatura
            </Link>
          }
        >
          Meta do dia, sequência, funil das candidaturas e prazos. Comece cadastrando uma
          candidatura ou uma tarefa. Quer só ver como fica? Em <Link to="/ajustes">Ajustes</Link> dá
          para carregar dados de exemplo.
        </EmptyState>
      ) : (
        <div className="content content-wide">
          <div className="dash-toolbar dash-toolbar-top">
            <PeriodPicker period={period} today={today} onChange={setPeriod} />
            <span className="muted">
              Vale para a primeira fileira e os gráficos. A fileira Agora, os Prazos e o Estudar
              agora mostram o momento atual.
            </span>
          </div>

          <h2 className="tiles-heading">No período</h2>
          <div className="tiles">
            <Tile
              to="/candidaturas"
              icon={<Target size={16} aria-hidden />}
              value={`${totals.sent}/${totals.goal}`}
              label={goalMet ? `meta batida ${phrase}` : `candidaturas ${phrase}`}
              highlight={goalMet}
            >
              <span
                className="goal-bar"
                role="progressbar"
                aria-label="Meta do período"
                aria-valuemin={0}
                aria-valuemax={totals.goal}
                aria-valuenow={Math.min(totals.sent, totals.goal)}
              >
                <span
                  style={{
                    width: `${totals.goal === 0 ? 0 : Math.min(100, (totals.sent / totals.goal) * 100)}%`,
                  }}
                />
              </span>
            </Tile>
            <Tile
              icon={<Flame size={16} aria-hidden />}
              value={`${totals.activeDays}/${totals.days}`}
              label={
                streak.days > 0
                  ? `${totals.days === 1 ? 'dia' : 'dias'} com envio · sequência de ${streak.days}`
                  : `${totals.days === 1 ? 'dia' : 'dias'} com envio`
              }
            />
            <Tile
              icon={<MessagesSquare size={16} aria-hidden />}
              value={funnel.interviews}
              label={`${funnel.interviews === 1 ? 'chegou' : 'chegaram'} a entrevista · ${funnel.interviewRate}% das enviadas`}
            />
            <Tile
              to="/tarefas"
              icon={<ListChecks size={16} aria-hidden />}
              value={totals.tasksDone}
              label={`tarefas feitas ${phrase}`}
            />
            <Tile
              to="/aprendizado/revisao"
              icon={<Repeat size={16} aria-hidden />}
              value={totals.reviews}
              label={`revisões feitas ${phrase}`}
            />
            {hasCollege && (
              <Tile
                to="/faculdade"
                icon={<CalendarCheck size={16} aria-hidden />}
                value={submitted}
                label={`${submitted === 1 ? 'entrega' : 'entregas'} na faculdade ${phrase}`}
              />
            )}
          </div>

          <h2 className="tiles-heading">Agora</h2>
          <div className="tiles">
            <Tile
              to="/candidaturas"
              icon={<Briefcase size={16} aria-hidden />}
              value={current.active}
              label="candidaturas em andamento"
            />
            <Tile
              to="/tarefas"
              icon={<ListTodo size={16} aria-hidden />}
              value={tasksLeftToday}
              label={
                day.overdue > 0
                  ? `tarefas para hoje · ${day.overdue} atrasada${day.overdue === 1 ? '' : 's'}`
                  : `tarefas para hoje${day.done > 0 ? ` · ${day.done} já feita${day.done === 1 ? '' : 's'}` : ''}`
              }
              highlight={day.overdue > 0}
            />
            <Tile
              to="/aprendizado/revisao"
              icon={<Repeat size={16} aria-hidden />}
              value={reviews}
              label={reviews === 1 ? 'revisão para hoje' : 'revisões para hoje'}
              highlight={reviews > 0}
            />
            {hasCollege && (
              <Tile
                to={nextCollege ? `/faculdade/${nextCollege.discipline.id}` : '/faculdade'}
                icon={<School size={16} aria-hidden />}
                value={college.pending}
                label={
                  nextCollege
                    ? `${college.pending === 1 ? 'pendência' : 'pendências'} na faculdade · ${nextCollege.assessment.title} ${timeLeftLabel(nextCollege.assessment, now)}`
                    : 'pendências na faculdade'
                }
                highlight={
                  nextCollege !== undefined && deadlineTone(nextCollege.closes, now) === 'critical'
                }
              />
            )}
            {hasCollege && (
              <Tile
                to="/faculdade"
                icon={<Award size={16} aria-hidden />}
                value={
                  college.average === null
                    ? '—'
                    : college.average.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
                }
                label={
                  college.engagement !== null
                    ? `média parcial na faculdade · aulas ${college.engagement}%`
                    : 'média parcial na faculdade'
                }
              />
            )}
            <Tile
              to="/aprendizado"
              icon={<GraduationCap size={16} aria-hidden />}
              value={`${learning.percent}%`}
              label={`do aprendizado dominado · ${learning.mastered} de ${learning.topics} tópicos`}
            />
          </div>

          <div className="dash-grid">
            <div className="dash-main">
              <section className="dash-card">
                <h2 className="dash-card-title">
                  Candidaturas por dia
                  <span className="muted">
                    {totals.sent} {totals.sent === 1 ? 'enviada' : 'enviadas'}
                    {chartDays.length > 1 &&
                      ` · média de ${(totals.sent / chartDays.length).toLocaleString('pt-BR', {
                        maximumFractionDigits: 1,
                      })} por dia`}
                  </span>
                </h2>
                <ApplicationsChart days={chartDays} goal={goal} today={today} />
              </section>

              <div className="dash-pair">
                <section className="dash-card">
                  <h2 className="dash-card-title">
                    Funil
                    <span className="muted">
                      {funnel.toApply} a aplicar · {funnel.closed} encerrada
                      {funnel.closed === 1 ? '' : 's'}
                    </span>
                  </h2>
                  <FunnelChart funnel={funnel} />
                </section>
                <CloseReasonsCard reasons={reasons} />
              </div>

              <TechDemandCard />

              <ResultsCard
                applications={applications}
                inPeriod={inPeriod}
                periodName={periodLabel(period)}
                resumes={resumes}
              />
            </div>

            <div className="dash-side">
              <section className="dash-side-card">
                <h2 className="dash-card-title">
                  Prazos
                  <span className="muted">
                    {deadlines.length > 0
                      ? `${deadlines.length} · atrasados e próximos 7 dias`
                      : ''}
                  </span>
                </h2>
                {deadlines.length === 0 ? (
                  <p className="agenda-empty">Nenhum prazo nos próximos 7 dias.</p>
                ) : (
                  <ul className="agenda dash-side-scroll">
                    {deadlines.map((item) => {
                      const late = item.at.getTime() < now.getTime();
                      return (
                        <li key={`${item.kind}-${item.id}`}>
                          <Link to={deadlineHref(item)}>
                            <span className={`agenda-date${late ? ' is-late' : ''}`}>
                              {late ? 'Atrasado' : formatDeadline(item.date, item.time, today)}
                            </span>
                            <span className={`agenda-kind kind-${item.kind}`}>
                              {DEADLINE_KIND_LABELS[item.kind]}
                            </span>
                            <span className="agenda-title">{item.title}</span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
              <StudyNowCard items={recommendations} tracks={trackById} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
