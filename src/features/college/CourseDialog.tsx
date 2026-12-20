import { useState } from 'react';
import { TextField } from '../../components/fields';
import { emptyToUndefined } from '../../components/formUtils';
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
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await onSave({
        institution: emptyToUndefined(institution),
        course: emptyToUndefined(course),
        phase: emptyToUndefined(phase),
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
            disabled={saving}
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
      </div>
    </Modal>
  );
}
