/**
 * Como o arquivo do currículo está montado, do ponto de vista de um ATS:
 * colunas, tabelas, caixas de texto, imagens, tamanho de fonte, links e cabeçalho/rodapé.
 * Tudo puro: o PDF chega como posições de texto (lidas pelo pdf.js) e o Word/.odt como XML.
 */

export type AtsFormat = 'pdf' | 'docx' | 'odt' | 'txt' | 'doc';

export interface AtsLayout {
  format: AtsFormat;
  /** Páginas do arquivo; null quando o formato não diz (texto puro). */
  pages: number | null;
  /** 1 = uma coluna; 2 ou mais = texto lado a lado. */
  columns: number;
  /** As colunas saem misturadas linha a linha na leitura. */
  interleaved: boolean;
  /** Tabelas (ou blocos com cara de tabela, no PDF). */
  tables: number;
  textBoxes: number;
  images: number;
  /** Tamanho mais usado no texto, em pt. */
  bodyFontPt: number | null;
  /** Menor tamanho usado em uma parte relevante do texto (≥ 8%), em pt. */
  minFontPt: number | null;
  /** Endereços dos links clicáveis. */
  links: string[];
  /** Texto que só existe no cabeçalho ou rodapé (Word) ou que se repete em toda página (PDF). */
  headerFooterText: string;
}

export function emptyLayout(format: AtsFormat): AtsLayout {
  return {
    format,
    pages: null,
    columns: 1,
    interleaved: false,
    tables: 0,
    textBoxes: 0,
    images: 0,
    bodyFontPt: null,
    minFontPt: null,
    links: [],
    headerFooterText: '',
  };
}

// ---------------------------------------------------------------------------
// Tamanho de fonte
// ---------------------------------------------------------------------------

/** Tamanho mais usado e menor tamanho com pelo menos 8% dos caracteres. */
export function fontStats(sizes: { size: number; chars: number }[]): {
  body: number | null;
  min: number | null;
} {
  const bySize = new Map<number, number>();
  let total = 0;
  for (const { size, chars } of sizes) {
    if (!(size >= 4) || chars <= 0) continue;
    const key = Math.round(size * 2) / 2;
    bySize.set(key, (bySize.get(key) ?? 0) + chars);
    total += chars;
  }
  if (total === 0) return { body: null, min: null };
  const entries = [...bySize.entries()];
  const body = entries.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  const relevant = entries.filter(([, chars]) => chars / total >= 0.08).map(([size]) => size);
  return { body, min: Math.min(...relevant) };
}

// ---------------------------------------------------------------------------
// PDF: posições do texto
// ---------------------------------------------------------------------------

export interface LayoutItem {
  str: string;
  /** Canto esquerdo e linha de base, em pontos, com y crescendo para cima (como no PDF). */
  x: number;
  y: number;
  w: number;
  /** Altura da letra (≈ tamanho da fonte), em pontos. */
  h: number;
}

export interface LayoutPage {
  width: number;
  height: number;
  /** Na ordem em que o PDF entrega (é a ordem em que um ATS lê). */
  items: LayoutItem[];
}

interface Segment {
  x0: number;
  x1: number;
  chars: number;
}

/** Linhas da página: itens com a mesma linha de base, juntados em trechos contínuos. */
function pageRows(items: LayoutItem[]): Segment[][] {
  const visible = items.filter((i) => i.str.trim() && i.w > 0);
  const sorted = [...visible].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: LayoutItem[][] = [];
  for (const item of sorted) {
    const row = rows.at(-1);
    const first = row?.[0];
    if (row && first && Math.abs(first.y - item.y) <= Math.max(2, first.h * 0.4)) row.push(item);
    else rows.push([item]);
  }
  return rows.map((row) => {
    const byX = [...row].sort((a, b) => a.x - b.x);
    const segments: Segment[] = [];
    for (const item of byX) {
      const last = segments.at(-1);
      const gap = Math.max(item.h, 6) * 1.2;
      if (last && item.x - last.x1 <= gap) {
        last.x1 = Math.max(last.x1, item.x + item.w);
        last.chars += item.str.length;
      } else {
        segments.push({ x0: item.x, x1: item.x + item.w, chars: item.str.length });
      }
    }
    return segments;
  });
}

/** Procura uma "calha" vertical que nenhum trecho atravessa, com texto dos dois lados. */
function findGutter(page: LayoutPage, rows: Segment[][]): number | null {
  if (rows.length < 8) return null;
  const totalChars = rows.flat().reduce((sum, s) => sum + s.chars, 0);
  let best: { x: number; crossing: number } | null = null;
  for (let x = page.width * 0.22; x <= page.width * 0.78; x += 3) {
    let crossing = 0;
    let both = 0;
    let left = 0;
    let right = 0;
    for (const row of rows) {
      if (row.some((s) => s.x0 < x - 1 && s.x1 > x + 1)) crossing++;
      const hasLeft = row.some((s) => s.x1 <= x);
      const hasRight = row.some((s) => s.x0 >= x);
      if (hasLeft && hasRight) both++;
      for (const s of row) {
        if (s.x1 <= x) left += s.chars;
        else if (s.x0 >= x) right += s.chars;
      }
    }
    const ok =
      crossing / rows.length <= 0.08 &&
      both / rows.length >= 0.3 &&
      left / totalChars >= 0.15 &&
      right / totalChars >= 0.15;
    if (ok && (!best || crossing < best.crossing)) best = { x, crossing };
  }
  return best?.x ?? null;
}

/** Na ordem do arquivo, quantas vezes a leitura pula de uma coluna para a outra. */
function sideSwitches(items: LayoutItem[], gutter: number): number {
  let switches = 0;
  let side: 'l' | 'r' | null = null;
  for (const item of items) {
    if (!item.str.trim()) continue;
    const next = item.x + item.w <= gutter + 1 ? 'l' : item.x >= gutter - 1 ? 'r' : null;
    if (!next) continue;
    if (side && next !== side) switches++;
    side = next;
  }
  return switches;
}

/** Linhas com 3 ou mais trechos alinhados com outras linhas: cara de tabela. */
function tableRows(rows: Segment[][]): number {
  const grid = rows.filter((row) => row.length >= 3).map((row) => row.map((s) => s.x0));
  const aligned = (a: number[], b: number[]) =>
    a.filter((x) => b.some((y) => Math.abs(x - y) <= 3)).length >= 3;
  return grid.filter((row, i) => grid.some((other, j) => j !== i && aligned(row, other))).length;
}

const pageKey = (text: string) =>
  text.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();

/** Texto que se repete no topo ou no pé de todas as páginas. */
function repeatedMargins(pages: LayoutPage[]): string {
  if (pages.length < 2) return '';
  const seen = new Map<string, { text: string; pages: Set<number> }>();
  pages.forEach((page, index) => {
    for (const item of page.items) {
      const inMargin = item.y > page.height * 0.93 || item.y < page.height * 0.07;
      const key = pageKey(item.str);
      if (!inMargin || key.length < 3) continue;
      const entry = seen.get(key) ?? { text: item.str.trim(), pages: new Set<number>() };
      entry.pages.add(index);
      seen.set(key, entry);
    }
  });
  return [...seen.values()]
    .filter((e) => e.pages.size === pages.length)
    .map((e) => e.text)
    .join(' · ');
}

export function pdfLayout(
  pages: LayoutPage[],
  extras: { pageCount: number; images: number; links: string[] },
): AtsLayout {
  let columns = 1;
  let interleaved = false;
  let tables = 0;
  for (const page of pages) {
    const rows = pageRows(page.items);
    const gutter = findGutter(page, rows);
    if (gutter !== null) {
      columns = Math.max(columns, 2);
      if (sideSwitches(page.items, gutter) > Math.max(6, rows.length * 0.25)) interleaved = true;
    }
    if (tableRows(rows) >= 3) tables++;
  }
  const fonts = fontStats(
    pages.flatMap((p) => p.items.map((i) => ({ size: i.h, chars: i.str.trim().length }))),
  );
  return {
    format: 'pdf',
    pages: extras.pageCount,
    columns,
    interleaved,
    tables,
    textBoxes: 0,
    images: extras.images,
    bodyFontPt: fonts.body,
    minFontPt: fonts.min,
    links: unique(extras.links),
    headerFooterText: repeatedMargins(pages),
  };
}

// ---------------------------------------------------------------------------
// Word (.docx) e OpenDocument (.odt)
// ---------------------------------------------------------------------------

const count = (xml: string, regex: RegExp) => (xml.match(regex) ?? []).length;
const unique = (list: string[]) => [...new Set(list.filter(Boolean))];

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (text: string) => text.replace(/&(\w+);/g, (w, e: string) => ENTITIES[e] ?? w);

export interface DocxParts {
  document: string;
  /** word/_rels/document.xml.rels */
  rels?: string;
  /** docProps/app.xml */
  app?: string;
  /** Texto dos cabeçalhos e rodapés. */
  headerFooterText?: string;
}

export function docxLayout(parts: DocxParts): AtsLayout {
  const { document: xml } = parts;
  // Caixas e imagens aparecem duas vezes (versão nova e versão de compatibilidade): conta uma.
  const textBoxes = Math.max(count(xml, /<wps:txbx\b/g), count(xml, /<v:textbox\b/g));
  const images = count(xml, /<pic:pic\b/g) || count(xml, /<v:imagedata\b/g);
  const columns = Math.max(
    1,
    ...[...xml.matchAll(/<w:cols\b[^>]*w:num="(\d+)"/g)].map((m) => Number(m[1])),
  );

  const sizes: { size: number; chars: number }[] = [];
  for (const run of xml.split(/<\/w:r>/)) {
    const text = [...run.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('');
    const sz = /<w:sz w:val="(\d+)"/.exec(run)?.[1];
    if (text.trim() && sz) sizes.push({ size: Number(sz) / 2, chars: text.trim().length });
  }
  const fonts = fontStats(sizes);

  const links = [...(parts.rels ?? '').matchAll(/<Relationship\b[^>]*>/g)]
    .map((m) => m[0])
    .filter((tag) => /TargetMode="External"/.test(tag) && /hyperlink"/.test(tag))
    .map((tag) => decode(/Target="([^"]+)"/.exec(tag)?.[1] ?? ''));
  const pages = /<Pages>(\d+)<\/Pages>/.exec(parts.app ?? '')?.[1];

  return {
    format: 'docx',
    pages: pages ? Number(pages) : null,
    columns,
    interleaved: false,
    tables: count(xml, /<w:tbl>/g),
    textBoxes,
    images,
    bodyFontPt: fonts.body,
    minFontPt: fonts.min,
    links: unique(links),
    headerFooterText: (parts.headerFooterText ?? '').trim(),
  };
}

export interface OdtParts {
  content: string;
  /** meta.xml */
  meta?: string;
}

export function odtLayout(parts: OdtParts): AtsLayout {
  const { content } = parts;
  const columns = Math.max(
    1,
    ...[...content.matchAll(/fo:column-count="(\d+)"/g)].map((m) => Number(m[1])),
  );
  const pages = /meta:page-count="(\d+)"/.exec(parts.meta ?? '')?.[1];
  const links = [...content.matchAll(/xlink:href="(https?:[^"]+)"/g)].map((m) =>
    decode(m[1] ?? ''),
  );
  return {
    ...emptyLayout('odt'),
    pages: pages ? Number(pages) : null,
    columns,
    tables: count(content, /<table:table\b/g),
    textBoxes: count(content, /<draw:text-box\b/g),
    images: count(content, /<draw:image\b/g),
    links: unique(links),
  };
}
