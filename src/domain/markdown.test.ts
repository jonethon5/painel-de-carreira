import { describe, expect, it } from 'vitest';
import { parseInline, parseMarkdown } from './markdown';

describe('markdown do enunciado', () => {
  it('trechos de código e negrito', () => {
    expect(parseInline('Use `boba_drunk` e **pare** no __fim__.')).toEqual([
      { kind: 'text', text: 'Use ' },
      { kind: 'code', text: 'boba_drunk' },
      { kind: 'text', text: ' e ' },
      { kind: 'bold', text: 'pare' },
      { kind: 'text', text: ' no ' },
      { kind: 'bold', text: 'fim' },
      { kind: 'text', text: '.' },
    ]);
  });

  it('blocos: título, parágrafo, listas, código e citação', () => {
    const blocks = parseMarkdown(
      [
        '## Exemplos',
        'Primeira linha',
        'segunda linha',
        '',
        '- item um',
        '  continua',
        '* item dois',
        '1. passo',
        '2) outro',
        '```java',
        'int x = 1;',
        '',
        'x++;',
        '```',
        '> nota',
      ].join('\n'),
    );
    expect(blocks.map((b) => b.kind)).toEqual([
      'heading',
      'paragraph',
      'list',
      'list',
      'code',
      'quote',
    ]);
    expect(blocks[1]).toMatchObject({
      lines: [[{ text: 'Primeira linha' }], [{ text: 'segunda linha' }]],
    });
    expect(blocks[2]).toMatchObject({ ordered: false });
    const list = blocks[2];
    expect(list?.kind === 'list' && list.items[0]).toEqual([
      { kind: 'text', text: 'item um' },
      { kind: 'text', text: ' continua' },
    ]);
    expect(blocks[3]).toMatchObject({ ordered: true });
    expect(blocks[4]).toEqual({ kind: 'code', language: 'java', code: 'int x = 1;\n\nx++;' });
  });

  it('bloco de código sem fechamento vai até o fim', () => {
    expect(parseMarkdown('```\na\nb')).toEqual([{ kind: 'code', language: '', code: 'a\nb' }]);
  });

  it('título fundo vira nível 3 e texto vazio não gera blocos', () => {
    expect(parseMarkdown('#### Notas')[0]).toMatchObject({ kind: 'heading', level: 3 });
    expect(parseMarkdown('  \n\n')).toEqual([]);
  });
});
