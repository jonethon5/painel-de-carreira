import {
  BookOpen,
  Clapperboard,
  ExternalLink,
  PlayCircle,
  Search,
  type LucideIcon,
} from 'lucide-react';
import { studySources, type StudySourceKind } from '../../domain/studySources';
import type { Track } from '../../domain/types';

const SOURCE_ICON: Record<StudySourceKind, LucideIcon> = {
  youtube: PlayCircle,
  google: Search,
  docs: BookOpen,
  documentary: Clapperboard,
};

/** Buscas prontas que abrem em outra aba. Nada é consultado até você clicar. */
export function StudySources({
  track,
  topicTitle,
}: {
  track: Track | undefined;
  topicTitle?: string;
}) {
  const sources = studySources(track, topicTitle);
  if (sources.length === 0) return null;
  return (
    <div className="study-sources">
      {sources.map((source) => {
        const Icon = SOURCE_ICON[source.kind];
        return (
          <a
            key={source.kind}
            className="btn"
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            title={`Buscar: ${source.query}`}
          >
            <Icon size={14} aria-hidden />
            {source.label}
            <ExternalLink size={12} aria-hidden className="study-sources-ext" />
          </a>
        );
      })}
    </div>
  );
}
