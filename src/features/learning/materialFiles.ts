import { downloadFile } from '../../components/download';
import { MATERIAL_MAX_BYTES } from '../../domain/schemas';
import type { Material } from '../../domain/types';
import type { DataStore } from '../../storage';

export const MATERIAL_ACCEPT = '.pdf,application/pdf';

export function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

/** Nome sugerido: o nome do arquivo sem extensão e sem _ ou -. */
export function suggestedMaterialName(fileName: string): string {
  return (
    fileName
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160) || 'Material'
  );
}

/** Valida e guarda o PDF no aparelho. Lança erro com mensagem amigável. */
export async function uploadMaterial(
  store: DataStore,
  file: File,
  place: { trackId: string; topicId?: string },
): Promise<Material> {
  if (!isPdf(file)) throw new Error(`${file.name}: só PDF.`);
  if (file.size === 0) throw new Error(`${file.name}: o arquivo está vazio.`);
  if (file.size > MATERIAL_MAX_BYTES) throw new Error(`${file.name}: maior que 20 MB.`);
  try {
    return await store.materials.createWithFile(
      {
        ...place,
        name: suggestedMaterialName(file.name),
        fileName: file.name.slice(0, 255),
        mimeType: 'application/pdf',
        size: file.size,
      },
      await file.arrayBuffer(),
    );
  } catch (error) {
    if (error instanceof Error && /quota/i.test(`${error.name} ${error.message}`)) {
      throw new Error('Sem espaço no navegador para guardar este PDF.', { cause: error });
    }
    throw error;
  }
}

async function readFile(store: DataStore, material: Material) {
  const file = await store.materials.getFile(material.id);
  if (!file) throw new Error('Arquivo não encontrado neste aparelho.');
  return file;
}

/** Abre o PDF numa nova aba, direto do aparelho. */
export async function openMaterial(store: DataStore, material: Material) {
  const file = await readFile(store, material);
  const url = URL.createObjectURL(new Blob([file.data], { type: file.mimeType }));
  window.open(url, '_blank', 'noopener');
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function downloadMaterial(store: DataStore, material: Material) {
  const file = await readFile(store, material);
  downloadFile(material.fileName, file.data, file.mimeType);
}
