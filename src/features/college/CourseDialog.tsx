import { useState } from 'react';
import { TextField } from '../../components/fields';
import { emptyToUndefined, parseNumber } from '../../components/formUtils';
import { DEFAULT_PASSING_GRADE } from '../../domain/gradeSimulation';
import { Modal } from '../../components/Modal';
import type { College } from '../../domain/types';

interface CourseDialogProps {
  open: boolean;
  college?: College;
  onClose: () => void;
  onSave: (college: College) => Promise<void>;
}

/** Instituição, curso e fase atual, mostrados no topo da aba. */
export function CourseDialog(props: CourseDialogProps) {
  if (!props.open) return null;
  return <CourseDialogContent {...props} />;
}

function CourseDialogContent({ college, onClose, onSave }: CourseDialogProps) {
  const [institution, setInstitution] = useState(college?.institution ?? '');
  const [course, setCourse] = useState(college?.course ?? '');
  const [phase, setPhase] = useState(college?.phase ?? '');
  const [passing, setPassing] = useState(
    college?.passingGrade !== undefined ? String(college.passingGrade) : '',
  );
  const [saving, setSaving] = useState(false);
  const passingValue = parseNumber(passing);
  const passingError =
    passingValue !== undefined &&
    (Number.isNaN(passingValue) || passingValue < 0 || passingValue > 100)
      ? 'Use um número de 0 a 100'
      : undefined;

  const save = async () => {
    if (passingError) return;
    setSaving(true);
    try {
      await onSave({
        institution: emptyToUndefined(institution),
        course: emptyToUndefined(course),
        phase: emptyToUndefined(phase),
        passingGrade: passingValue,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title="Seu curso"
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving || passingError !== undefined}
            onClick={() => void save()}
          >
            Salvar
          </button>
        </>
      }
    >
      <div className="form-grid">
        <TextField
          label="Curso"
          value={course}
          onChange={setCourse}
          placeholder="Ex.: Análise e Desenvolvimento de Sistemas"
          autoComplete="off"
          maxLength={160}
          autoFocus
        />
        <div className="form-row">
          <TextField
            label="Instituição"
            value={institution}
            onChange={setInstitution}
            placeholder="Ex.: nome da faculdade"
            autoComplete="off"
            maxLength={120}
          />
          <TextField
            label="Fase atual"
            value={phase}
            onChange={setPhase}
            placeholder="Ex.: Fase II 2026"
            autoComplete="off"
            maxLength={60}
          />
        </div>
        <TextField
          label="Média para passar direto"
          value={passing}
          onChange={setPassing}
          inputMode="decimal"
          placeholder={`Padrão: ${DEFAULT_PASSING_GRADE}`}
          autoComplete="off"
          maxLength={5}
          error={passingError}
          hint="Usada no simulador de notas. Confira em Simular Notas, no AVA."
        />
      </div>
    </Modal>
  );
}
