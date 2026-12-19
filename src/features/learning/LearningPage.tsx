import { AlertTriangle, GraduationCap, HelpCircle, Plus, Repeat } from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useData } from '../../app/contexts';
import { useToday } from '../../app/useNow';
import { EmptyState } from '../../components/EmptyState';
import { Topbar } from '../../components/Topbar';
import { dueTopics, nextOrder, trackProgress } from '../../domain/learning';
import { REVIEW_STEPS } from '../../domain/schemas';
import { ProgressBar } from './ProgressBar';
import { TrackDialog } from './TrackDialog';
import { trackColor } from './presentation';
import { useLearningActions } from './useLearningActions';

export function LearningPage() {
  const { tracks, topics, gaps, mistakes, ready } = useData();
  const { today } = useToday();
  const navigate = useNavigate();
  const actions = useLearningActions();
  const [creating, setCreating] = useState(false);

  const sortedTracks = useMemo(() => [...tracks].sort((a, b) => a.order - b.order), [tracks]);
  const due = dueTopics(topics, today).length;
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
          Uma trilha por linguagem (Java, SQL…). Cada tópico segue o ciclo: palpite, exercício
          sozinho, explicação com as suas palavras e revisões em{' '}
          {REVIEW_STEPS.join(', ').replace(/, (\d+)$/, ' e $1')} dias.
        </EmptyState>
      ) : (
        <div className="content content-wide">
          <div className="tiles">
            <Link to="/aprendizado/revisao" className="tile" data-highlight={due > 0 || undefined}>
              <Repeat size={16} aria-hidden />
              <span className="tile-value">{due}</span>
              <span className="tile-label">
                {due === 1 ? 'tópico para revisar hoje' : 'tópicos para revisar hoje'}
              </span>
            </Link>
            <Link to="/aprendizado/lacunas" className="tile">
              <HelpCircle size={16} aria-hidden />
              <span className="tile-value">{openGaps}</span>
              <span className="tile-label">
                {openGaps === 1 ? 'lacuna aberta' : 'lacunas abertas'}
              </span>
            </Link>
            <Link to="/aprendizado/erros" className="tile">
              <AlertTriangle size={16} aria-hidden />
              <span className="tile-value">{mistakes.length}</span>
              <span className="tile-label">
                {mistakes.length === 1 ? 'erro no diário' : 'erros no diário'}
              </span>
            </Link>
          </div>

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
                  <span className="track-name">{track.name}</span>
                  {track.description && <span className="track-desc">{track.description}</span>}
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
