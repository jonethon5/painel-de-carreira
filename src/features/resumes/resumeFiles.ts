import { RESUME_MAX_BYTES, RESUME_MIME_TYPES } from '../../domain/schemas';
import type { DataStore } from '../../storage';
import { extractResumeText } from './resumeText';

type ResumeMime = (typeof RESUME_MIME_TYPES)[number];

const BY_EXTENSION: Record<string, ResumeMime> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  odt: 'application/vnd.oasis.opendocument.text',
  txt: 'text/plain',
};

export const RESUME_ACCEPT = '.pdf,.docx,.doc,.odt,.txt';

/** Tipo do arquivo pelo MIME informado ou, se faltar, pela extensão. */
export function resumeMimeType(file: File): ResumeMime | null {
  if ((RESUME_MIME_TYPES as readonly string[]).includes(file.type)) return file.type as ResumeMime;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return BY_EXTENSION[ext] ?? null;
}

/** Nome sugerido para a versão: o nome do arquivo sem extensão. */
export function suggestedResumeName(fileName: string): string {
  return (
    fileName
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .trim()
      .slice(0, 120) || 'Currículo'
  );
}

/** Valida e guarda um arquivo como nova versão do currículo. Lança erro com mensagem amigável. */
export async function uploadResume(store: DataStore, file: File, name?: string) {
  const mimeType = resumeMimeType(file);
  if (!mimeType) throw new Error('Formato não aceito. Use PDF, Word (.docx/.doc), .odt ou .txt.');
  if (file.size === 0) throw new Error('O arquivo está vazio.');
  if (file.size > RESUME_MAX_BYTES) throw new Error('Arquivo muito grande. O limite é 5 MB.');
  const data = await file.arrayBuffer();
  // .txt e .docx: o texto para comparar com as vagas já vem preenchido.
  const text = await extractResumeText(data, mimeType);
  return store.resumes.createWithFile(
    {
      name: name?.trim() || suggestedResumeName(file.name),
      fileName: file.name.slice(0, 255),
      mimeType,
      size: file.size,
      ...(text ? { text } : {}),
    },
    data,
  );
}

/** Abre o currículo numa nova aba (PDF e texto) ou baixa o arquivo (Word). */
export async function openResume(store: DataStore, id: string, fileName: string) {
  const file = await store.resumes.getFile(id);
  if (!file) throw new Error('Arquivo não encontrado neste aparelho.');
  const url = URL.createObjectURL(new Blob([file.data], { type: file.mimeType }));
  const viewable = file.mimeType === 'application/pdf' || file.mimeType === 'text/plain';
  if (viewable) {
    window.open(url, '_blank', 'noopener');
  } else {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
