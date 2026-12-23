import { formatShare, type LanguageShare } from '../../domain/projects';
import { languageColor } from './languageColors';

/** Barra com a parte de cada linguagem no código, e a legenda com nome e percentual. */
export function LanguageBar({
  shares,
  size = 'sm',
  legendLimit = shares.length,
}: {
  shares: LanguageShare[];
  size?: 'sm' | 'md';
  /** Quantas linguagens aparecem na legenda (a barra mostra todas). */
  legendLimit?: number;
}) {
  if (shares.length === 0) return null;
  const description = shares.map((s) => `${s.name} ${formatShare(s.share)}`).join(', ');
  return (
    <div className={`lang-bar lang-bar-${size}`}>
      <div className="lang-bar-track" role="img" aria-label={`Linguagens: ${description}`}>
        {shares.map((s) => (
          <span
            key={s.name}
            className="lang-bar-segment"
            style={{ flexGrow: s.share, backgroundColor: languageColor(s.name) }}
            title={`${s.name}: ${formatShare(s.share)}`}
          />
        ))}
      </div>
      <ul className="lang-legend" aria-hidden>
        {shares.slice(0, legendLimit).map((s) => (
          <li key={s.name}>
            <span className="lang-dot" style={{ backgroundColor: languageColor(s.name) }} />
            {s.name}
            <span className="lang-share">{formatShare(s.share)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
