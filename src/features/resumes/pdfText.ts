/**
 * Texto de um PDF com o pdf.js (o leitor de PDF do Firefox), tudo no aparelho.
 * A biblioteca e o worker só carregam quando um PDF precisa ser lido.
 * PDF escaneado (só imagem) não tem texto: volta vazio.
 */
export async function extractPdfText(data: ArrayBuffer): Promise<string> {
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
  const pdf = await task.promise;
  try {
    const pages: string[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, 20); n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      let text = '';
      for (const item of content.items) {
        if (!('str' in item)) continue;
        text += item.str + (item.hasEOL ? '\n' : '');
      }
      pages.push(text);
      page.cleanup();
    }
    return pages.join('\n\n');
  } finally {
    await task.destroy();
  }
}
