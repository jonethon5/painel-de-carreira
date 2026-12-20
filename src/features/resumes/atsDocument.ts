import {
  docxLayout,
  emptyLayout,
  odtLayout,
  pdfLayout,
  type AtsFormat,
} from '../../domain/atsLayout';
import type { AtsInput } from '../../domain/atsScan';
import { readPdf } from './pdfText';
import { cleanText, docxXmlToText, DOCX, ODT, odtXmlToText, readZipEntry } from './resumeText';

const FORMATS: Record<string, AtsFormat> = {
  'application/pdf': 'pdf',
  [DOCX]: 'docx',
  [ODT]: 'odt',
  'text/plain': 'txt',
  'application/msword': 'doc',
};

/**
 * Lê o arquivo do currículo como um ATS: o texto, na ordem em que sai do arquivo, e como ele
 * está montado (colunas, tabelas, fonte, links). Tudo no aparelho.
 */
export async function readAtsDocument(
  data: ArrayBuffer,
  mimeType: string,
  fileName: string,
): Promise<AtsInput> {
  try {
    if (mimeType === 'application/pdf') {
      const pdf = await readPdf(data);
      return {
        fileName,
        text: cleanText(pdf.text),
        layout: pdfLayout(pdf.pages, pdf),
      };
    }
    if (mimeType === DOCX) {
      const zip = new Uint8Array(data);
      const document = (await readZipEntry(zip, 'word/document.xml')) ?? '';
      const parts = await Promise.all(
        ['header1', 'header2', 'header3', 'footer1', 'footer2', 'footer3'].map((name) =>
          readZipEntry(zip, `word/${name}.xml`),
        ),
      );
      return {
        fileName,
        text: cleanText(docxXmlToText(document)),
        layout: docxLayout({
          document,
          rels: await readZipEntry(zip, 'word/_rels/document.xml.rels'),
          app: await readZipEntry(zip, 'docProps/app.xml'),
          headerFooterText: parts
            .filter((xml): xml is string => xml !== undefined)
            .map(docxXmlToText)
            .join('\n'),
        }),
      };
    }
    if (mimeType === ODT) {
      const zip = new Uint8Array(data);
      const content = (await readZipEntry(zip, 'content.xml')) ?? '';
      return {
        fileName,
        text: cleanText(odtXmlToText(content)),
        layout: odtLayout({ content, meta: await readZipEntry(zip, 'meta.xml') }),
      };
    }
    if (mimeType === 'text/plain') {
      return {
        fileName,
        text: cleanText(new TextDecoder().decode(data)),
        layout: emptyLayout('txt'),
      };
    }
  } catch {
    // Arquivo corrompido ou em formato inesperado: conta como sem texto.
  }
  return { fileName, text: '', layout: emptyLayout(FORMATS[mimeType] ?? 'doc') };
}
