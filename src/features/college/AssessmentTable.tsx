import { Check, Coins, MapPin, Undo2 } from 'lucide-react';
import { Menu } from '../../components/Menu';
import { assessmentState, isRequired } from '../../domain/college';
import type { Assessment } from '../../domain/types';
import { AssessmentStateChip } from './CollegeChips';
import { assessmentKindLabel, formatGrade, windowLabel } from './presentation';

interface AssessmentTableProps {
  items: Assessment[];
  now: Date;
  onOpen: (item: Assessment) => void;
  onSubmit: (item: Assessment) => void;
  onUndo: (item: Assessment) => void;
  onDelete: (item: Assessment) => void;
}

/** Avaliações ou trabalhos de uma disciplina, com situação, peso e nota. */
export function AssessmentTable({
  items,
  now,
  onOpen,
  onSubmit,
  onUndo,
  onDelete,
}: AssessmentTableProps) {
  return (
    <div className="table-wrap college-table">
      <table className="table">
        <colgroup>
          <col />
          <col className="col-state" />
          <col className="col-optional col-window" />
          <col className="col-num" />
          <col className="col-num" />
          <col className="col-act" />
        </colgroup>
        <thead>
          <tr>
            <th>Nome</th>
            <th>Situação</th>
            <th className="col-optional">Janela</th>
            <th className="cell-num">Peso</th>
            <th className="cell-num">Nota</th>
            <th className="cell-actions">
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const state = assessmentState(item, now);
            const optional = !isRequired(item);
            return (
              <tr key={item.id} onClick={() => onOpen(item)} data-optional={optional || undefined}>
                <td className="cell-main">
                  <button
                    type="button"
                    className="sr-only"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(item);
                    }}
                  >
                    Abrir {item.title}
                  </button>
                  <div className="company">{item.title}</div>
                  <div className="role">
                    {assessmentKindLabel(item)}
                    {item.attempts ? ` · ${item.attempts} tentativas` : ''}
                    {optional && ' · só se precisar'}
                    {item.hasCost && (
                      <span className="college-flag" title="Precisa solicitar e pagar">
                        <Coins size={11} aria-hidden /> pago
                      </span>
                    )}
                    {item.modality === 'onsite' && (
                      <span className="college-flag" title="Presencial no polo">
                        <MapPin size={11} aria-hidden /> polo
                      </span>
                    )}
                  </div>
                </td>
                <td>
                  <AssessmentStateChip item={item} now={now} />
                </td>
                <td className="col-optional">{windowLabel(item)}</td>
                <td className="cell-num" data-label="Peso">
                  {item.weight !== undefined ? `${formatGrade(item.weight)}%` : '—'}
                </td>
                <td className="cell-num" data-label="Nota">
                  {item.grade !== undefined ? <strong>{formatGrade(item.grade)}</strong> : '—'}
                </td>
                <td className="cell-actions" onClick={(e) => e.stopPropagation()}>
                  <div className="college-actions">
                    {state !== 'submitted' && !optional && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onSubmit(item)}
                        title={item.kind === 'exam' ? 'Marcar como feita' : 'Marcar como entregue'}
                      >
                        <Check size={13} aria-hidden />
                        <span className="hide-mobile">
                          {item.kind === 'exam' ? 'Fiz' : 'Entreguei'}
                        </span>
                      </button>
                    )}
                    <Menu
                      label={`Ações de ${item.title}`}
                      items={[
                        { label: 'Editar', onSelect: () => onOpen(item) },
                        ...(state === 'submitted'
                          ? [
                              {
                                label: 'Desfazer entrega',
                                icon: <Undo2 size={14} />,
                                onSelect: () => onUndo(item),
                              },
                            ]
                          : optional
                            ? [
                                {
                                  label: item.kind === 'exam' ? 'Marcar como feita' : 'Entreguei',
                                  icon: <Check size={14} />,
                                  onSelect: () => onSubmit(item),
                                },
                              ]
                            : []),
                        {
                          label: 'Excluir',
                          destructive: true,
                          separatorBefore: true,
                          onSelect: () => onDelete(item),
                        },
                      ]}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
