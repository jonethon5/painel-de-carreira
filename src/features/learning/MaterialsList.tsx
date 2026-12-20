import { Download, FileText, Pencil, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useConfirm, useData, useToast } from '../../app/contexts';
import { Menu } from '../../components/Menu';
import { formatBytes } from '../../domain/base64';
import type { Material } from '../../domain/types';
import { downloadMaterial, MATERIAL_ACCEPT, openMaterial, uploadMaterial } from './materialFiles';

interface MaterialsListProps {
  trackId: string;
  /** Na página do tópico: só os PDFs dele, e os novos entram nele. */
  topicId?: string;
  /** Na página da trilha: todos os PDFs da trilha, com o tópico de cada um. */
  wholeTrack?: boolean;
}

/** PDFs de estudo guardados neste aparelho. */
export function MaterialsList({ trackId, topicId, wholeTrack = false }: MaterialsListProps) {
  const { store, materials, topics } = useData();
  const toast = useToast();
  const confirm = useConfirm();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);

  const topicById = new Map(topics.map((t) => [t.id, t]));
  const own = materials
    .filter((m) => m.trackId === trackId && (wholeTrack || m.topicId === topicId))
    .sort((a, b) => {
      const orderA = a.topicId ? (topicById.get(a.topicId)?.order ?? -1) : -1;
      const orderB = b.topicId ? (topicById.get(b.topicId)?.order ?? -1) : -1;
      return orderA - orderB || a.name.localeCompare(b.name, 'pt-BR');
    });

  const run = (task: Promise<unknown>) =>
    task.catch((e: unknown) => setError(e instanceof Error ? e.message : 'Algo deu errado.'));

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setError('');
    const errors: string[] = [];
    let added = 0;
    for (const file of Array.from(files)) {
      try {
        await uploadMaterial(store, file, { trackId, topicId: wholeTrack ? undefined : topicId });
        added += 1;
      } catch (e) {
        errors.push(e instanceof Error ? e.message : `${file.name}: não foi possível guardar.`);
      }
    }
    setBusy(false);
    if (inputRef.current) inputRef.current.value = '';
    if (errors.length) setError(errors.join(' '));
    if (added) toast(added === 1 ? 'PDF guardado neste aparelho' : `${added} PDFs guardados`);
  };

  const remove = async (material: Material) => {
    const ok = await confirm({
      title: 'Excluir PDF?',
      message: `${material.name}. O arquivo sai deste aparelho e não pode ser recuperado.`,
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    await store.materials.remove(material.id);
    toast('PDF excluído');
  };

  const rename = async (material: Material, value: string) => {
    setRenaming(null);
    const name = value.trim();
    if (name && name !== material.name) await store.materials.update(material.id, { name });
  };

  return (
    <div className="materials">
      {own.length > 0 && (
        <ul className="link-list">
          {own.map((material) => {
            const topic = material.topicId ? topicById.get(material.topicId) : undefined;
            return (
              <li key={material.id}>
                <FileText size={15} aria-hidden />
                {renaming === material.id ? (
                  <input
                    className="input material-rename"
                    aria-label="Nome do material"
                    defaultValue={material.name}
                    maxLength={160}
                    autoFocus
                    onBlur={(e) => void rename(material, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                      if (e.key === 'Escape') setRenaming(null);
                    }}
                  />
                ) : (
                  <span className="link-text">
                    <button
                      type="button"
                      className="material-open"
                      onClick={() => void run(openMaterial(store, material))}
                    >
                      {material.name}
                    </button>
                    <span className="muted">
                      {' '}
                      · {formatBytes(material.size)}
                      {wholeTrack && (
                        <>
                          {' · '}
                          {topic ? (
                            <Link to={`/aprendizado/topico/${topic.id}`}>{topic.title}</Link>
                          ) : (
                            'trilha toda'
                          )}
                        </>
                      )}
                    </span>
                  </span>
                )}
                <Menu
                  label={`Ações de ${material.name}`}
                  items={[
                    {
                      label: 'Renomear',
                      icon: <Pencil size={14} aria-hidden />,
                      onSelect: () => setRenaming(material.id),
                    },
                    {
                      label: 'Baixar',
                      icon: <Download size={14} aria-hidden />,
                      onSelect: () => void run(downloadMaterial(store, material)),
                    },
                    {
                      label: 'Excluir',
                      icon: <Trash2 size={14} aria-hidden />,
                      destructive: true,
                      separatorBefore: true,
                      onSelect: () => void remove(material),
                    },
                  ]}
                />
              </li>
            );
          })}
        </ul>
      )}
      <div className="materials-actions">
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          <Upload size={14} aria-hidden />
          {busy ? 'Guardando…' : 'Adicionar PDF'}
        </button>
        <span className="side-hint">Até 20 MB. Fica só neste aparelho e entra no backup.</span>
        <input
          ref={inputRef}
          type="file"
          accept={MATERIAL_ACCEPT}
          multiple
          hidden
          onChange={(e) => void upload(e.target.files)}
        />
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
