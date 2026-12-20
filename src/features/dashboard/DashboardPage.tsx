import {
  Briefcase,
  ClipboardCopy,
  Flame,
  Home,
  ListChecks,
  Repeat,
  Send,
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
  dailyApplications,
  dailyDetails,
  dashboardDeadlines,
  type PeriodPreset,
  resolvePeriod,
  todayTasks,
} from '../../domain/dashboard';
import { formatDeadline } from '../../domain/dates';
import { closeReasonBreakdown, studyRecommendations } from '../../domain/insights';
import { dueTopics } from '../../domain/learning';
import { ApplicationsChart } from './ApplicationsChart';
import { CloseReasonsCard } from './CloseReasonsCard';
import { FunnelChart } from './FunnelChart';
import { PeriodPicker } from './PeriodPicker';
import { ResultsCard } from './ResultsCard';
import { StudyNowCard } from './StudyNowCard';

export function DashboardPage() {
  const { applications, tasks, topics, tracks, mistakes, gaps, resumes, settings, ready } =
    useData();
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
  const sentInPeriod = chartDays.reduce((sum, d) => sum + d.sent.length, 0);

  const week = useMemo(() => dailyApplications(applications, today), [applications, today]);
  const streak = useMemo(() => applicationStreak(applications, today), [applications, today]);
  const funnel = useMemo(() => applicationFunnel(inPeriod), [inPeriod]);
  /** Situação atual, sem o filtro de período (para os indicadores do topo). */
  const current = useMemo(() => applicationFunnel(applications), [applications]);
  const deadlines = useMemo(
    () => dashboardDeadlines(applications, tasks, now),
    [applications, tasks, now],
  );
  const reasons = useMemo(() => closeReasonBreakdown(inPeriod), [inPeriod]);
  const recommendations = useMemo(
    () => studyRecommendations({ topics, mistakes, gaps, today }),
    [topics, mistakes, gaps, today],
  );
  const trackById = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);
  const day = todayTasks(tasks, today);
  const reviews = dueTopics(topics, today).length;
  const sentToday = week.at(-1)?.count ?? 0;
  const sentWeek = week.reduce((sum, d) => sum + d.count, 0);
  const goal = settings.dailyGoal;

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
          <div className="tiles">
            <Tile
              to="/candidaturas"
              icon={<Target size={16} aria-hidden />}
              value={`${sentToday}/${goal}`}
              label={sentToday >= goal ? 'meta do dia batida' : 'candidaturas hoje'}
              highlight={sentToday >= goal}
            >
              <span
                className="goal-bar"
                role="progressbar"
                aria-label="Meta do dia"
                aria-valuemin={0}
                aria-valuemax={goal}
                aria-valuenow={Math.min(sentToday, goal)}
              >
                <span style={{ width: `${Math.min(100, (sentToday / goal) * 100)}%` }} />
              </span>
            </Tile>
            <Tile
              icon={<Flame size={16} aria-hidden />}
              value={streak.days}
              label={
                streak.days > 0 && !streak.includesToday
                  ? 'dias seguidos · envie uma hoje'
                  : streak.days === 1
                    ? 'dia seguido'
                    : 'dias seguidos'
              }
            />
            <Tile
              icon={<Send size={16} aria-hidden />}
              value={sentWeek}
              label="enviadas em 7 dias"
            />
            <Tile
              to="/candidaturas"
              icon={<Briefcase size={16} aria-hidden />}
              value={current.active}
              label={`em andamento · ${current.interviewRate}% chegam a entrevista`}
            />
            <Tile
              to="/tarefas"
              icon={<ListChecks size={16} aria-hidden />}
              value={`${day.done}/${day.total}`}
              label={
                day.overdue > 0
                  ? `tarefas de hoje · ${day.overdue} atrasada${day.overdue === 1 ? '' : 's'}`
                  : 'tarefas de hoje feitas'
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
          </div>

          <div className="dash-grid">
            <div className="dash-main">
              <div className="dash-toolbar">
                <PeriodPicker period={period} today={today} onChange={setPeriod} />
                <span className="muted">
                  Vale para o gráfico, o funil, Por que encerram e O que dá resultado.
                </span>
              </div>

              <section className="dash-card">
                <h2 className="dash-card-title">
                  Candidaturas por dia
                  <span className="muted">
                    {sentInPeriod} {sentInPeriod === 1 ? 'enviada' : 'enviadas'}
                    {chartDays.length > 1 &&
                      ` · média de ${(sentInPeriod / chartDays.length).toLocaleString('pt-BR', {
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

              <ResultsCard applications={inPeriod} resumes={resumes} />
            </div>

            <div className="dash-side">
              <section>
                <h2 className="section-title">Prazos</h2>
                {deadlines.length === 0 ? (
                  <p className="agenda-empty">Nenhum prazo nos próximos 7 dias.</p>
                ) : (
                  <ul className="agenda">
                    {deadlines.map((item) => {
                      const late = item.at.getTime() < now.getTime();
                      return (
                        <li key={`${item.kind}-${item.id}`}>
                          <Link
                            to={
                              item.kind === 'application'
                                ? `/candidaturas?abrir=${item.id}`
                                : `/tarefas?abrir=${item.id}`
                            }
                          >
                            <span className={`agenda-date${late ? ' is-late' : ''}`}>
                              {late ? 'Atrasado' : formatDeadline(item.date, item.time, today)}
                            </span>
                            <span className={`agenda-kind kind-${item.kind}`}>
                              {item.kind === 'application' ? 'Vaga' : 'Tarefa'}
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
