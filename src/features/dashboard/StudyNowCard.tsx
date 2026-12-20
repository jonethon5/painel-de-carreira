import { Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { StudyRecommendation } from '../../domain/insights';
import type { Track } from '../../domain/types';

interface StudyNowCardProps {
  items: StudyRecommendation[];
  tracks: Map<string, Track>;
}

/** Sugestões de estudo pelas suas dificuldades (revisões, erros e lacunas). */
export function StudyNowCard({ items, tracks }: StudyNowCardProps) {
  return (
    <section className="dash-side-card">
      <h2 className="dash-card-title">
        O que estudar agora
        {items.length > 0 && <span className="muted">{items.length} sugestões</span>}
      </h2>
      {items.length === 0 ? (
        <p className="agenda-empty">
          <Sparkles size={14} aria-hidden /> Sem pendências: nenhuma revisão atrasada, erro repetido
          ou lacuna aberta.
        </p>
      ) : (
        <ul className="agenda study-now dash-side-scroll">
          {items.map((item) => {
            const track = item.trackId ? tracks.get(item.trackId) : undefined;
            return (
              <li key={`${item.kind}-${item.id}`}>
                <Link
                  to={
                    item.kind === 'topic'
                      ? `/aprendizado/topico/${item.id}`
                      : '/aprendizado/lacunas'
                  }
                >
                  <span className={`agenda-kind kind-${item.kind === 'topic' ? 'review' : 'gap'}`}>
                    {item.kind === 'topic' ? 'Tópico' : 'Lacuna'}
                  </span>
                  <span className="study-now-main">
                    <span className="agenda-title">{item.title}</span>
                    <span className="study-now-reason">{item.reasons.join(' · ')}</span>
                  </span>
                  {track && <span className="muted">{track.name}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
