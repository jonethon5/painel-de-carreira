import { useState } from 'react';
import { useData, useToast } from '../../app/contexts';
import { TextAreaField } from '../../components/fields';
import { Modal } from '../../components/Modal';
import type { Resume } from '../../domain/types';

interface ResumeTextDialogProps {
  resume: Resume | null;
  onClose: () => void;
}

/** Texto do currículo, colado do PDF ou do Word, para comparar com as vagas. */
export function ResumeTextDialog({ resume, onClose }: ResumeTextDialogProps) {
  if (!resume) return null;
  // A chave reinicia o rascunho ao trocar de versão.
  return <ResumeTextContent key={resume.id} resume={resume} onClose={onClose} />;
}

function ResumeTextContent({ resume, onClose }: { resume: Resume; onClose: () => void }) {
  const { store } = useData();
  const toast = useToast();
  const [text, setText] = useState(resume.text ?? '');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await store.resumes.update(resume.id, { text: text.trim() || undefined });
      toast('Texto do currículo salvo');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={`Texto de “${resume.name}”`}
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
      <div style={{ marginTop: 12 }}>
        <TextAreaField
          label="Texto do currículo"
          value={text}
          onChange={setText}
          rows={12}
          maxLength={20000}
          hint="Abra o arquivo, selecione tudo (Ctrl+A), copie e cole aqui. Serve só para comparar com as vagas e fica neste aparelho."
        />
      </div>
    </Modal>
  );
}
