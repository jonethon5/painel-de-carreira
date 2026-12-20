/**
 * Markdown pequeno para mostrar enunciados colados do Claude: títulos, listas, blocos de
 * código, citações, `código` e **negrito**. Gera uma estrutura, nunca HTML: o texto é
 * mostrado pelo React, sem risco de injetar nada na página.
 */

export type Inline = { kind: 'text' | 'code' | 'bold'; text: string };

export type Block =
  | { kind: 'heading'; level: 1 | 2 | 3; inline: Inline[] }
  | { kind: 'paragraph'; lines: Inline[][] }
  | { kind: 'list'; ordered: boolean; items: Inline[][] }
  | { kind: 'quote'; lines: Inline[][] }
  | { kind: 'code'; language: string; code: string };

export function parseInline(text: string): Inline[] {
  const parts: Inline[] = [];
  const regex = /`([^`]+)`|\*\*([^*]+)\*\*|__([^_]+)__/g;
  let last = 0;
  for (const found of text.matchAll(regex)) {
    const at = found.index;
    if (at > last) parts.push({ kind: 'text', text: text.slice(last, at) });
    if (found[1] !== undefined) parts.push({ kind: 'code', text: found[1] });
    else parts.push({ kind: 'bold', text: found[2] ?? found[3] ?? '' });
    last = at + found[0].length;
  }
  if (last < text.length) parts.push({ kind: 'text', text: text.slice(last) });
  return parts;
}

const LIST_ITEM = /^\s*(?:([-*+•])|(\d+)[.)])\s+(.*)$/;

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const at = (n: number) => lines[n] ?? '';
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = at(i);
    if (!line.trim()) {
      i++;
      continue;
    }

    const fence = /^\s*(```|~~~)\s*([\w+#.-]*)/.exec(line);
    if (fence) {
      const code: string[] = [];
      i++;
      const marker = fence[1] ?? '```';
      while (i < lines.length && !at(i).trim().startsWith(marker)) code.push(at(i++));
      i++;
      blocks.push({
        kind: 'code',
        language: (fence[2] ?? '').toLowerCase(),
        code: code.join('\n'),
      });
      continue;
    }

    const heading = /^\s*(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      const level = Math.min((heading[1] ?? '#').length, 3) as 1 | 2 | 3;
      blocks.push({ kind: 'heading', level, inline: parseInline((heading[2] ?? '').trim()) });
      i++;
      continue;
    }

    const item = LIST_ITEM.exec(line);
    if (item) {
      const ordered = item[2] !== undefined;
      const items: Inline[][] = [];
      while (i < lines.length) {
        const next = LIST_ITEM.exec(at(i));
        if (next && (next[2] !== undefined) === ordered) {
          items.push(parseInline(next[3] ?? ''));
          i++;
        } else if (at(i).trim() && /^\s{2,}/.test(at(i)) && items.length > 0) {
          // Continuação recuada do item anterior.
          items[items.length - 1]?.push({ kind: 'text', text: ` ${at(i).trim()}` });
          i++;
        } else break;
      }
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }

    if (/^\s*>/.test(line)) {
      const quote: Inline[][] = [];
      while (i < lines.length && /^\s*>/.test(at(i))) {
        quote.push(parseInline(at(i).replace(/^\s*>\s?/, '')));
        i++;
      }
      blocks.push({ kind: 'quote', lines: quote });
      continue;
    }

    const paragraph: Inline[][] = [];
    while (
      i < lines.length &&
      at(i).trim() &&
      !LIST_ITEM.exec(at(i)) &&
      !/^\s*(```|~~~|#{1,6}\s|>)/.test(at(i))
    ) {
      paragraph.push(parseInline(at(i).trim()));
      i++;
    }
    blocks.push({ kind: 'paragraph', lines: paragraph });
  }
  return blocks;
}
