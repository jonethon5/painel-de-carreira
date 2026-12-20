import type { LayoutPage } from '../../domain/atsLayout';

/**
 * Texto de um PDF com o pdf.js (o leitor de PDF do Firefox), tudo no aparelho.
 * A biblioteca e o worker só carregam quando um PDF precisa ser lido.
 * PDF escaneado (só imagem) não tem texto: volta vazio.
 */

const MAX_PAGES = 20;

async function openPdf(data: ArrayBuffer) {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  // Cópia: o pdf.js transfere o buffer para o worker.
  const task = pdfjs.getDocument({
    data: new Uint8Array(data.slice(0)),
    useSystemFonts: false,
    disableFontFace: true,
    useWorkerFetch: false,
    enableXfa: false,
    verbosity: 0,
  });
  return { pdfjs, task, pdf: await task.promise };
}

export async function extractPdfText(data: ArrayBuffer): Promise<string> {
  return (await readPdf(data, false)).text;
}

export interface PdfReading {
  text: string;
  pageCount: number;
  pages: LayoutPage[];
  images: number;
  links: string[];
}

/** Texto e, para o scanner de ATS, a posição de cada trecho, as imagens e os links. */
export async function readPdf(data: ArrayBuffer, withLayout = true): Promise<PdfReading> {
  const { pdfjs, task, pdf } = await openPdf(data);
  try {
    const texts: string[] = [];
    const pages: LayoutPage[] = [];
    const links: string[] = [];
    let images = 0;
    const imageOps = new Set<number>([
      pdfjs.OPS.paintImageXObject,
      pdfjs.OPS.paintInlineImageXObject,
    ]);
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      let text = '';
      const items: LayoutPage['items'] = [];
      for (const item of content.items) {
        if (!('str' in item)) continue;
        text += item.str + (item.hasEOL ? '\n' : '');
        const [, , c = 0, d = 0, x = 0, y = 0] = item.transform as number[];
        items.push({ str: item.str, x, y, w: item.width, h: item.height || Math.hypot(c, d) });
      }
      texts.push(text);
      if (withLayout) {
        const { width, height } = page.getViewport({ scale: 1 });
        pages.push({ width, height, items });
        // Imagens e links são extras: se falharem, o texto continua valendo.
        try {
          const ops = await page.getOperatorList();
          images += ops.fnArray.filter((fn) => imageOps.has(fn)).length;
        } catch {
          // Sem contagem de imagens nesta página.
        }
        try {
          const annotations = (await page.getAnnotations()) as { subtype?: string; url?: string }[];
          for (const a of annotations) if (a.subtype === 'Link' && a.url) links.push(a.url);
        } catch {
          // Sem links nesta página.
        }
      }
      page.cleanup();
    }
    return { text: texts.join('\n\n'), pageCount: pdf.numPages, pages, images, links };
  } finally {
    await task.destroy();
  }
}
