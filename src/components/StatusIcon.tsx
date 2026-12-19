export type StatusKind = 'todo' | 'doing' | 'review' | 'done' | 'closed';

const COLORS: Record<StatusKind, string> = {
  todo: 'var(--s-todo)',
  doing: 'var(--s-doing)',
  review: 'var(--s-review)',
  done: 'var(--s-done)',
  closed: 'var(--s-todo)',
};

/** Ícone de status no estilo do SystemApp: círculo vazio, metade, check etc. */
export function StatusIcon({ kind, size = 14 }: { kind: StatusKind; size?: number }) {
  const color = COLORS[kind];
  return (
    <svg
      className="status-icon"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden
    >
      {kind === 'todo' && <circle cx="8" cy="8" r="6.25" stroke={color} strokeWidth="1.5" />}
      {kind === 'doing' && (
        <>
          <circle cx="8" cy="8" r="6.25" stroke={color} strokeWidth="1.5" />
          <path d="M8 4.25a3.75 3.75 0 0 1 0 7.5z" fill={color} />
        </>
      )}
      {kind === 'review' && (
        <>
          <circle cx="8" cy="8" r="6.25" stroke={color} strokeWidth="1.5" />
          <path d="M8 4.25A3.75 3.75 0 1 1 4.25 8H8z" fill={color} />
        </>
      )}
      {kind === 'done' && (
        <>
          <circle cx="8" cy="8" r="7" fill={color} />
          <path
            d="m5.2 8.2 1.9 1.9 3.7-3.9"
            stroke="#fff"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {kind === 'closed' && (
        <>
          <circle cx="8" cy="8" r="7" fill={color} />
          <path
            d="m5.8 5.8 4.4 4.4m0-4.4-4.4 4.4"
            stroke="#fff"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}
