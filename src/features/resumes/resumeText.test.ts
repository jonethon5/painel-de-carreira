import { describe, expect, it, vi } from 'vitest';
import { docxXmlToText, extractResumeText, odtXmlToText, readZipEntry } from './resumeText';

// O pdf.js roda no navegador; aqui só importa que o resultado dele seja usado.
vi.mock('./pdfText', () => ({
  extractPdfText: vi.fn((data: ArrayBuffer) =>
    data.byteLength === 3
      ? Promise.resolve('Texto do PDF  \n\n\n\nJava')
      : Promise.reject(new Error('PDF inválido')),
  ),
}));

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Response(bytes as BodyInit).body!.pipeThrough(
    new CompressionStream('deflate-raw'),
  );
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Zip mínimo, só com o necessário para o leitor (sem CRC). */
async function makeZip(files: Record<string, string>, compress: boolean): Promise<ArrayBuffer> {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const nameBytes = encoder.encode(name);
    const raw = encoder.encode(content);
    const data = compress ? await deflate(raw) : raw;
    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, compress ? 8 : 0, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, raw.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, compress ? 8 : 0, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const centralSize = centrals.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, centrals.length, true);
  ev.setUint16(10, centrals.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const all = new Uint8Array([...locals, ...centrals, end].reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of [...locals, ...centrals, end]) {
    all.set(part, at);
    at += part.length;
  }
  return all.buffer;
}

const documentXml = `<?xml version="1.0"?><w:document><w:body>
<w:p><w:r><w:t>Jonas</w:t></w:r><w:r><w:t xml:space="preserve"> Silva</w:t></w:r></w:p>
<w:p><w:r><w:t>Node.js &amp; TypeScript</w:t><w:tab/><w:t>Java</w:t></w:r></w:p>
<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Projeto</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
</w:body></w:document>`;

describe('texto do currículo', () => {
  it('junta os trechos do Word por parágrafo', () => {
    expect(docxXmlToText(documentXml).trim().split('\n').filter(Boolean)).toEqual([
      'Jonas Silva',
      'Node.js & TypeScript\tJava',
      'Projeto',
    ]);
  });

  it('lê arquivos de dentro do zip, guardados ou comprimidos', async () => {
    for (const compress of [false, true]) {
      const zip = await makeZip(
        { '[Content_Types].xml': '<Types/>', 'word/document.xml': documentXml },
        compress,
      );
      expect(await readZipEntry(new Uint8Array(zip), 'word/document.xml')).toBe(documentXml);
      expect(await readZipEntry(new Uint8Array(zip), 'nao/existe.xml')).toBeUndefined();
    }
  });

  it('extrai de .docx e .txt e ignora PDF ou arquivo quebrado', async () => {
    const zip = await makeZip({ 'word/document.xml': documentXml }, true);
    const docx = await extractResumeText(zip, DOCX);
    expect(docx).toContain('Jonas Silva');
    expect(docx).toContain('Node.js & TypeScript');

    const txt = new TextEncoder().encode('Currículo\r\n\r\n\r\n\r\nJava').buffer;
    expect(await extractResumeText(txt, 'text/plain')).toBe('Currículo\n\nJava');

    expect(await extractResumeText(new ArrayBuffer(3), 'application/pdf')).toBe(
      'Texto do PDF\n\nJava',
    );
    expect(await extractResumeText(zip, 'application/pdf')).toBeUndefined();
    expect(await extractResumeText(zip, 'application/msword')).toBeUndefined();
    expect(await extractResumeText(new ArrayBuffer(10), DOCX)).toBeUndefined();
  });
});

describe('texto do .odt', () => {
  it('um parágrafo por linha, com tabulação, quebra e espaços', () => {
    const xml = `<office:document-content><office:automatic-styles><style:style/></office:automatic-styles>
<office:body><office:text><text:h>Jonas &amp; Silva</text:h>
<text:p>Java<text:tab/>Spring<text:s/>Boot<text:line-break/>Docker</text:p></office:text></office:body>`;
    expect(
      odtXmlToText(xml)
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    ).toEqual(['Jonas & Silva', 'Java\tSpring Boot', 'Docker']);
  });
});
