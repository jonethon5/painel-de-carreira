import { Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useToast } from '../../app/contexts';

const TOTAL_SECONDS = 15 * 60;

function format(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Cronômetro de 15 minutos para tentar o exercício sozinho antes de pedir ajuda. */
export function StudyTimer() {
  const toast = useToast();
  const [left, setLeft] = useState(TOTAL_SECONDS);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setLeft((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (!running || left > 0) return;
    const done = window.setTimeout(() => {
      setRunning(false);
      toast('15 minutos! Se ainda travou, agora vale pedir uma dica.');
    }, 0);
    return () => window.clearTimeout(done);
  }, [left, running, toast]);

  if (!running && left === TOTAL_SECONDS) {
    return (
      <button type="button" className="btn btn-ghost" onClick={() => setRunning(true)}>
        <Timer size={14} aria-hidden />
        Tentar sozinho por 15 min
      </button>
    );
  }

  return (
    <span className="timer" role="timer" aria-live="off">
      <Timer size={14} aria-hidden />
      <span className="timer-value">{format(left)}</span>
      <button
        type="button"
        className="icon-btn icon-btn-sm"
        aria-label={running ? 'Pausar' : 'Continuar'}
        onClick={() => setRunning((r) => !r)}
        disabled={left === 0}
      >
        {running ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
      </button>
      <button
        type="button"
        className="icon-btn icon-btn-sm"
        aria-label="Zerar"
        onClick={() => {
          setRunning(false);
          setLeft(TOTAL_SECONDS);
        }}
      >
        <RotateCcw size={14} aria-hidden />
      </button>
    </span>
  );
}
