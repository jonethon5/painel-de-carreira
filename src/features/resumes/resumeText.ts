import { extractPdfText } from './pdfText';

/**
 * Tira o texto de um currículo, no aparelho.
 * - PDF: pdf.js, carregado só quando precisa.
 * - .docx e .odt: são zips; lê o índice, descompacta o XML do documento com a
 *   DecompressionStream do navegador e junta o texto por parágrafo.
 * - .txt: o próprio texto.
 * O .doc antigo não é lido: o texto é colado à mão.
 */

export const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const ODT = 'application/vnd.oasis.opendocument.text';

/** Tipos de arquivo dos quais o texto sai sozinho. */
export function canExtractText(mimeType: string): boolean {
  return [DOCX, ODT, 'application/pdf', 'text/plain'].includes(mimeType);
}
const MAX_TEXT = 20000;

/** Quebras de linha uniformes, sem espaços sobrando, no máximo uma linha em branco. */
export function cleanText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_TEXT);
}

export async function extractResumeText(
  data: ArrayBuffer,
  mimeType: string,
): Promise<string | undefined> {
  try {
    let text: string | undefined;
    if (mimeType === 'text/plain') text = new TextDecoder().decode(data);
    if (mimeType === DOCX) {
      const xml = await readZipEntry(new Uint8Array(data), 'word/document.xml');
      text = xml === undefined ? undefined : docxXmlToText(xml);
    }
    if (mimeType === ODT) {
      const xml = await readZipEntry(new Uint8Array(data), 'content.xml');
      text = xml === undefined ? undefined : odtXmlToText(xml);
    }
    if (mimeType === 'application/pdf') text = await extractPdfText(data);
    const clean = text === undefined ? '' : cleanText(text);
    return clean || undefined;
  } catch {
    return undefined;
  }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, code: string) => {
    if (code.startsWith('#x') || code.startsWith('#X'))
      return String.fromCodePoint(parseInt(code.slice(2), 16));
    if (code.startsWith('#')) return String.fromCodePoint(parseInt(code.slice(1), 10));
    return ENTITIES[code] ?? whole;
  });
}

/** Um parágrafo por linha; tabulações e quebras viram espaço e nova linha. */
export function docxXmlToText(xml: string): string {
  return xml
    .split(/<\/w:p>/)
    .map((paragraph) =>
      [...paragraph.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/>/g)]
        .map((m) => (m[2] === 'tab' ? '\t' : m[2] ? '\n' : decodeEntities(m[1] ?? '')))
        .join(''),
    )
    .join('\n');
}

/** Texto do OpenDocument (.odt): um parágrafo ou título por linha. */
export function odtXmlToText(xml: string): string {
  const body = xml.includes('<office:body') ? xml.slice(xml.indexOf('<office:body')) : xml;
  return decodeEntities(
    body
      .replace(/<\/text:(?:p|h)>/g, '\n')
      .replace(/<text:tab\s*\/>/g, '\t')
      .replace(/<text:line-break\s*\/>/g, '\n')
      .replace(/<text:s(?:\s[^>]*)?\/>/g, ' ')
      .replace(/<[^>]+>/g, ''),
  );
}

/** Lê um arquivo de dentro de um zip (sem compressão ou deflate). */
export async function readZipEntry(zip: Uint8Array, name: string): Promise<string | undefined> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  // Fim do diretório central: assinatura 0x06054b50, nos últimos 64 KB.
  let end = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) return undefined;
  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();

  for (let i = 0; i < count; i++) {
    if (view.getUint32(offset, true) !== 0x02014b50) return undefined;
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const entryName = decoder.decode(zip.subarray(offset + 46, offset + 46 + nameLength));
    offset += 46 + nameLength + extraLength + commentLength;
    if (entryName !== name) continue;

    if (view.getUint32(localOffset, true) !== 0x04034b50) return undefined;
    const start =
      localOffset +
      30 +
      view.getUint16(localOffset + 26, true) +
      view.getUint16(localOffset + 28, true);
    const bytes = zip.slice(start, start + compressedSize);
    if (method === 0) return decoder.decode(bytes);
    if (method !== 8) return undefined;
    const body = new Response(bytes).body;
    if (!body) return undefined;
    return new Response(body.pipeThrough(new DecompressionStream('deflate-raw'))).text();
  }
  return undefined;
}
