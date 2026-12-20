import type { CSSProperties } from 'react';
import type { Track } from '../../domain/types';
import { trackColor } from './presentation';

/** Ícone da trilha: a imagem enviada ou a inicial na cor da trilha. */
export function TrackBadge({ track, size = 32 }: { track: Track; size?: number }) {
  const style = { '--track': trackColor(track.color), width: size, height: size } as CSSProperties;
  return track.icon ? (
    <img className="track-badge" src={track.icon} alt="" style={style} />
  ) : (
    <span className="track-badge track-badge-letter" style={style} aria-hidden>
      {track.name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
