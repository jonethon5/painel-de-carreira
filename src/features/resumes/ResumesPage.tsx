import {
  Briefcase,
  FileText,
  FolderOpen,
  Pencil,
  ScanSearch,
  ScanText,
  Trash2,
  Upload,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useConfirm, useData, useToast } from '../../app/contexts';
import { EmptyState } from '../../components/EmptyState';
import { TextField } from '../../components/fields';
import { Menu } from '../../components/Menu';
import { Modal } from '../../components/Modal';
import { Topbar } from '../../components/Topbar';
import { formatBytes } from '../../domain/base64';
import { atsBandOf } from '../../domain/atsScan';
import { formatFullDate, toLocalDate } from '../../domain/dates';
import type { Resume } from '../../domain/types';
import { openResume, RESUME_ACCEPT, uploadResume } from './resumeFiles';
import { ResumeTextDialog } from './ResumeTextDialog';
import { useResumeTextBackfill } from './useResumeTextBackfill';

const atsPath = (id: string) => `/curriculos/${id}/ats`;

/** Biblioteca de versões do currículo. */
export function ResumesPage() {
  const { store, resumes, applications } = useData();
  const confirm = useConfirm();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [renaming, setRenaming] = useState<Resume | null>(null);
  const [newName, setNewName] = useState('');
  const [editingText, setEditingText] = useState<Resume | null>(null);
  const readingText = useResumeTextBackfill();
  const navigate = useNavigate();

  const usage = useMemo(() => {
    const count = new Map<string, number>();
    for (const app of applications) {
      if (app.resumeId) count.set(app.resumeId, (count.get(app.resumeId) ?? 0) + 1);
    }
    return count;
  }, [applications]);
  const sorted = [...resumes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      await uploadResume(store, file);
      toast('Currículo enviado');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível enviar o arquivo.');
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const remove = async (resume: Resume) => {
    const used = usage.get(resume.id) ?? 0;
    const ok = await confirm({
      title: 'Excluir este currículo?',
      message:
        used > 0
          ? `"${resume.name}" está ligado a ${used} candidatura(s). Elas continuam, só sem o arquivo. Isso não pode ser desfeito.`
          : `"${resume.name}" será apagado deste aparelho. Isso não pode ser desfeito.`,
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    await store.resumes.remove(resume.id);
    toast('Currículo excluído');
  };

  const open = (resume: Resume) =>
    openResume(store, resume.id, resume.fileName).catch((e: Error) => setError(e.message));

  const uploadButton = (
    <button type="button" className="btn btn-primary" onClick={() => inputRef.current?.click()}>
      <Upload size={15} aria-hidden />
      Enviar currículo
    </button>
  );

  return (
    <>
      <Topbar
        crumbs={[
          { label: 'Candidaturas', to: '/candidaturas', icon: <Briefcase size={14} aria-hidden /> },
          { label: 'Currículos' },
        ]}
        actions={uploadButton}
      />
      <input
        ref={inputRef}
        type="file"
        accept={RESUME_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label="Escolher arquivo do currículo"
        onChange={(e) => void upload(e.target.files?.[0])}
      />
      {error && (
        <div className="content" style={{ paddingBottom: 0 }}>
          <p className="notice notice-danger" role="alert">
            {error}
          </p>
        </div>
      )}
      {sorted.length === 0 ? (
        <EmptyState
          icon={<FileText size={32} strokeWidth={1.5} aria-hidden />}
          title="Nenhum currículo salvo"
          action={uploadButton}
        >
          Guarde aqui as versões do seu currículo (ex.: “Back-end Node”, “Estágio Java”) e escolha
          em cada vaga qual você enviou.
        </EmptyState>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Versão</th>
                <th className="col-optional">Arquivo</th>
                <th className="col-optional">Tamanho</th>
                <th className="col-optional">Enviado em</th>
                <th>Usado em</th>
                <th>ATS</th>
                <th className="cell-actions">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((resume) => {
                const used = usage.get(resume.id) ?? 0;
                return (
                  <tr key={resume.id} onClick={() => void open(resume)}>
                    <td className="cell-main">
                      <div className="company">{resume.name}</div>
                      {!resume.text?.trim() && readingText && (
                        <span className="resume-no-text muted">Lendo o texto…</span>
                      )}
                      {!resume.text?.trim() && !readingText && (
                        <button
                          type="button"
                          className="link-btn resume-no-text"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingText(resume);
                          }}
                        >
                          Colar texto para comparar com vagas
                        </button>
                      )}
                    </td>
                    <td className="col-optional muted">{resume.fileName}</td>
                    <td className="col-optional">{formatBytes(resume.size)}</td>
                    <td className="col-optional">
                      {formatFullDate(toLocalDate(new Date(resume.createdAt)))}
                    </td>
                    <td>
                      {used === 0 ? (
                        <span className="muted">Nenhuma vaga</span>
                      ) : used === 1 ? (
                        '1 vaga'
                      ) : (
                        `${used} vagas`
                      )}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <Link
                        to={atsPath(resume.id)}
                        className="ats-chip"
                        data-band={resume.ats ? atsBandOf(resume.ats.pontuacao) : undefined}
                        aria-label={
                          resume.ats
                            ? `ATS ${resume.ats.pontuacao} de 100: ver análise de ${resume.name}`
                            : `Analisar ${resume.name} no scanner de ATS`
                        }
                      >
                        <ScanSearch size={13} aria-hidden />
                        {resume.ats ? resume.ats.pontuacao : 'Analisar'}
                      </Link>
                    </td>
                    <td className="cell-actions" onClick={(e) => e.stopPropagation()}>
                      <Menu
                        label={`Ações de ${resume.name}`}
                        items={[
                          {
                            label: 'Abrir',
                            icon: <FolderOpen size={14} aria-hidden />,
                            onSelect: () => void open(resume),
                          },
                          {
                            label: 'Scanner de ATS',
                            icon: <ScanSearch size={14} aria-hidden />,
                            onSelect: () => void navigate(atsPath(resume.id)),
                          },
                          {
                            label: 'Texto para comparar',
                            icon: <ScanText size={14} aria-hidden />,
                            onSelect: () => setEditingText(resume),
                          },
                          {
                            label: 'Renomear',
                            icon: <Pencil size={14} aria-hidden />,
                            onSelect: () => {
                              setNewName(resume.name);
                              setRenaming(resume);
                            },
                          },
                          {
                            label: 'Excluir',
                            icon: <Trash2 size={14} aria-hidden />,
                            destructive: true,
                            separatorBefore: true,
                            onSelect: () => void remove(resume),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ResumeTextDialog resume={editingText} onClose={() => setEditingText(null)} />

      <Modal
        open={renaming !== null}
        title="Renomear versão"
        onClose={() => setRenaming(null)}
        actions={
          <>
            <button type="button" className="btn" onClick={() => setRenaming(null)}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!newName.trim()}
              onClick={async () => {
                if (!renaming) return;
                await store.resumes.update(renaming.id, { name: newName.trim() });
                setRenaming(null);
                toast('Nome atualizado');
              }}
            >
              Salvar
            </button>
          </>
        }
      >
        <div style={{ marginTop: 12 }}>
          <TextField label="Nome" value={newName} onChange={setNewName} maxLength={120} autoFocus />
        </div>
      </Modal>
    </>
  );
}
