/** Tamanho final do ícone da trilha, em pixels. */
const ICON_SIZE = 128;
/** Arquivo de imagem aceito antes de reduzir (o salvo fica bem menor). */
const MAX_INPUT_BYTES = 5 * 1024 * 1024;

export const TRACK_ICON_ACCEPT = 'image/png,image/jpeg,image/webp,image/svg+xml,image/gif';

/**
 * Reduz a imagem enviada para um PNG quadrado pequeno, guardado na própria trilha.
 * Tudo acontece no navegador: a imagem não sai do aparelho.
 */
export async function imageToTrackIcon(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.');
  if (file.size > MAX_INPUT_BYTES) throw new Error('Imagem muito grande (máximo 5 MB).');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = ICON_SIZE;
    canvas.height = ICON_SIZE;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Não foi possível ler a imagem.');
    // Encaixa sem cortar, centralizada, com fundo transparente.
    const width = image.naturalWidth || ICON_SIZE;
    const height = image.naturalHeight || ICON_SIZE;
    const scale = Math.min(ICON_SIZE / width, ICON_SIZE / height);
    const w = width * scale;
    const h = height * scale;
    context.drawImage(image, (ICON_SIZE - w) / 2, (ICON_SIZE - h) / 2, w, h);
    return canvas.toDataURL('image/png');
  } catch (error) {
    throw error instanceof Error && error.message.includes('imagem')
      ? error
      : new Error('Não foi possível ler a imagem.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
