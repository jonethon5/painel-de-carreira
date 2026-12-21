import {
  AlertTriangle,
  BookA,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  GraduationCap,
  HelpCircle,
  Plus,
  Repeat,
} from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { EmptyState } from '../../components/EmptyState';
import { Tile } from '../../components/Tile';
import { Topbar } from '../../components/Topbar';
import { formatRelativeDay, formatWeekdayShort } from '../../domain/dates';
import { dailyReview, dailyReviewCount, studyLimitsOf } from '../../domain/dailyReview';
import { nextOrder, reviewForecast, studyAgenda, trackProgress } from '../../domain/learning';
import { REVIEW_STEPS } from '../../domain/schemas';
import { ProgressBar } from './ProgressBar';
import { ReviewForecastChart } from './ReviewForecastChart';
import { StatusDonut } from './StatusDonut';
import { TrackBadge } from './TrackBadge';
import { TrackDialog } from './TrackDialog';
import { trackColor } from './presentation';
import { useLearningActions } from './useLearningActions';

export function LearningPage() {
  const { tracks, topics, terms, tasks, gaps, mistakes, settings, ready } = useData();
  const { today } = useToday();
  const navigate = useNavigate();
  const actions = useLearningActions();
  const [creating, setCreating] = useState(false);

  const sortedTracks = useMemo(() => [...tracks].sort((a, b) => a.order - b.order), [tracks]);
  const trackById = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);
  const agenda = useMemo(() => studyAgenda(topics, tasks, today), [topics, tasks, today]);
  const all = trackProgress(topics, today);
  const forecast = useMemo(() => reviewForecast(topics, today), [topics, today]);
  const due = dailyReviewCount(dailyReview(topics, terms, today, studyLimitsOf(settings)));
  const studyToday = agenda.filter((i) => i.kind === 'study' && i.date <= today).length;
  const openGaps = gaps.filter((g) => !g.resolvedAt).length;

  const newButton = (
    <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
      <Plus size={15} aria-hidden />
      <span className="hide-mobile">Nova trilha</span>
      <span className="hide-desktop">Nova</span>
    </button>
  );

  return (
    <>
      <Topbar
        crumbs={[{ label: 'Aprendizado', icon: <GraduationCap size={14} aria-hidden /> }]}
        actions={newButton}
      />

      {ready && tracks.length === 0 ? (
        <EmptyState
          icon={<GraduationCap size={32} strokeWidth={1.5} aria-hidden />}
          title="Monte a sua primeira trilha"
          action={newButton}
        >
          Uma trilha por linguagem ou tecnologia (Java, SQL, React…). Cada tópico segue o ciclo:
          palpite, exercício sozinho, explicação com as suas palavras e revisões em{' '}
          {REVIEW_STEPS.join(', ').replace(/, (\d+)$/, ' e $1')} dias.
        </EmptyState>
      ) : (
        <div className="content content-wide">
          <div className="tiles">
            <Tile
              to="/aprendizado/revisao"
              icon={<Repeat size={16} aria-hidden />}
              value={due}
              label="para revisar hoje"
              highlight={due > 0}
            />
            <Tile
              icon={<CalendarDays size={16} aria-hidden />}
              value={studyToday}
              label="para estudar hoje"
              highlight={studyToday > 0}
            />
            <Tile
              icon={<BookOpen size={16} aria-hidden />}
              value={all.byStatus.studying + all.byStatus.practicing}
              label={`em andamento · ${all.byStatus.practicing} praticando`}
            />
            <Tile
              icon={<CheckCircle2 size={16} aria-hidden />}
              value={all.byStatus.mastered}
              label={`dominados de ${all.total} tópicos`}
            />
            <Tile
              to="/aprendizado/lacunas"
              icon={<HelpCircle size={16} aria-hidden />}
              value={openGaps}
              label={openGaps === 1 ? 'lacuna aberta' : 'lacunas abertas'}
            />
            <Tile
              to="/aprendizado/erros"
              icon={<AlertTriangle size={16} aria-hidden />}
              value={mistakes.length}
              label={mistakes.length === 1 ? 'erro no diário' : 'erros no diário'}
            />
            <Tile
              to="/aprendizado/termos"
              icon={<BookA size={16} aria-hidden />}
              value={terms.length}
              label={terms.length === 1 ? 'termo no glossário' : 'termos no glossário'}
            />
          </div>

          <div className="learning-grid">
            <section>
              <h2 className="section-title">Trilhas</h2>
              <div className="track-grid">
                {sortedTracks.map((track) => {
                  const own = topics.filter((t) => t.trackId === track.id);
                  const progress = trackProgress(own, today);
                  return (
                    <Link
                      key={track.id}
                      to={`/aprendizado/trilha/${track.id}`}
                      className="track-card"
                      style={{ '--track': trackColor(track.color) } as CSSProperties}
                    >
                      <span className="track-card-head">
                        <TrackBadge track={track} size={36} />
                        <span>
                          <span className="track-name">{track.name}</span>
                          {track.description && (
                            <span className="track-desc">{track.description}</span>
                          )}
                        </span>
                      </span>
                      <ProgressBar progress={progress} />
                      <span className="track-meta">
                        {progress.total === 0
                          ? 'Nenhum tópico ainda'
                          : `${progress.byStatus.mastered} de ${progress.total} dominados · ${progress.percent}%`}
                        {progress.due > 0 && (
                          <span className="chip chip-warning">{progress.due} para revisar</span>
                        )}
                      </span>
                    </Link>
                  );
                })}
                <button
                  type="button"
                  className="track-card track-add"
                  onClick={() => setCreating(true)}
                >
                  <Plus size={16} aria-hidden />
                  Nova trilha
                </button>
              </div>
            </section>

            <section>
              <h2 className="section-title">Próximos 7 dias</h2>
              {agenda.length === 0 ? (
                <p className="agenda-empty">
                  Nada marcado. Na trilha, use <strong>Estudar em</strong> para planejar um tópico.
                </p>
              ) : (
                <ul className="agenda">
                  {agenda.map((item) => {
                    const track = trackById.get(item.topic.trackId);
                    const late = item.date < today;
                    return (
                      <li key={`${item.kind}-${item.taskId ?? item.topic.id}-${item.date}`}>
                        <Link
                          to={
                            item.kind === 'review' && item.date <= today
                              ? `/aprendizado/revisao?topico=${item.topic.id}`
                              : `/aprendizado/topico/${item.topic.id}`
                          }
                        >
                          <span className={`agenda-date${late ? ' is-late' : ''}`}>
                            {late ? 'Atrasado' : agendaDay(item.date, today)}
                          </span>
                          <span className={`agenda-kind kind-${item.kind}`}>
                            {item.kind === 'study' ? 'Estudar' : 'Revisar'}
                          </span>
                          <span className="agenda-title">{item.topic.title}</span>
                          {track && <span className="muted">{track.name}</span>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          <div className="learning-grid learning-charts">
            <ReviewForecastChart forecast={forecast} />
            <StatusDonut progress={all} />
          </div>
        </div>
      )}

      <TrackDialog
        open={creating}
        onClose={() => setCreating(false)}
        onSubmit={async (fields) => {
          const track = await actions.createTrack(fields, nextOrder(tracks));
          setCreating(false);
          navigate(`/aprendizado/trilha/${track.id}`);
        }}
      />
    </>
  );
}

/** "Hoje", "Amanhã" ou "sex. 25/12". */
function agendaDay(date: string, today: string): string {
  const relative = formatRelativeDay(date, today);
  return /\d/.test(relative) ? `${formatWeekdayShort(date)} ${relative}` : relative;
}
