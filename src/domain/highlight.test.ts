import { describe, expect, it } from 'vitest';
import { fileNameFor, languageFor, tokenize, tokenizeLines, type Token } from './highlight';

/** Um item por pedaço visível; símbolos vizinhos ficam juntos num token "plain". */
const kinds = (tokens: Token[]) =>
  tokens.flatMap((t) =>
    t.kind === 'plain'
      ? t.text
          .split(/\s+/)
          .filter(Boolean)
          .map((piece) => `plain:${piece}`)
      : [`${t.kind}:${t.text}`],
  );

describe('realce de sintaxe', () => {
  it('separa palavras-chave, tipos, funções, textos, números e comentários (Java)', () => {
    const code = 'public int soma(List<Integer> xs) { // total\n  return xs.size() + 10; }';
    expect(kinds(tokenize(code))).toEqual([
      'keyword:public',
      'keyword:int',
      'function:soma',
      'plain:(',
      'type:List',
      'plain:<',
      'type:Integer',
      'plain:>',
      'variable:xs',
      'plain:)',
      'plain:{',
      'comment:// total',
      'control:return',
      'variable:xs',
      'plain:.',
      'function:size',
      'plain:()',
      'plain:+',
      'number:10',
      'plain:;',
      'plain:}',
    ]);
  });

  it('textos com aspas escapadas e template do JavaScript', () => {
    expect(kinds(tokenize('const s = "a\\"b" + `x${y}`;'))).toEqual([
      'keyword:const',
      'variable:s',
      'plain:=',
      'string:"a\\"b"',
      'plain:+',
      'string:`x${y}`',
      'plain:;',
    ]);
  });

  it('número colado em palavra não vira número', () => {
    expect(kinds(tokenize('x1 = 2'))).toEqual(['variable:x1', 'plain:=', 'number:2']);
  });

  it('anotação e comentário de bloco', () => {
    expect(kinds(tokenize('@Override /* a\nb */ void f()'))).toEqual([
      'decorator:@Override',
      'comment:/* a\nb */',
      'keyword:void',
      'function:f',
      'plain:()',
    ]);
  });

  it('Python: comentário com # e def', () => {
    expect(kinds(tokenize('def f(x):  # dobro\n    return x * 2', 'python'))).toEqual([
      'keyword:def',
      'function:f',
      'plain:(',
      'variable:x',
      'plain:):',
      'comment:# dobro',
      'control:return',
      'variable:x',
      'plain:*',
      'number:2',
    ]);
  });

  it('texto que reconstrói o código e quebra por linha', () => {
    const code = 'a /* um\ndois */ b\n\nc';
    expect(
      tokenize(code)
        .map((t) => t.text)
        .join(''),
    ).toBe(code);
    const lines = tokenizeLines(code);
    expect(lines).toHaveLength(4);
    expect(lines[1]?.[0]).toEqual({ kind: 'comment', text: 'dois */' });
    expect(lines[2]).toEqual([]);
  });

  it('nome do arquivo e linguagem pela trilha', () => {
    expect(fileNameFor('Java')).toBe('Solucao.java');
    expect(fileNameFor('JavaScript')).toBe('solucao.js');
    expect(fileNameFor('Node.js')).toBe('solucao.js');
    expect(fileNameFor('TypeScript')).toBe('solucao.ts');
    expect(fileNameFor('Python')).toBe('solucao.py');
    expect(fileNameFor(undefined)).toBe('solucao.txt');
    expect(languageFor('Python')).toBe('python');
    expect(languageFor('Java')).toBe('c-like');
  });
});

describe('realce de SQL', () => {
  it('palavras-chave em qualquer caixa, tipos, textos e comentários', () => {
    const code =
      "-- trava a linha\nselect id FROM conta WHERE nome = 'O''Brien' FOR UPDATE; /* fim */";
    const tokens = tokenize(code, 'sql').filter((t) => t.kind !== 'plain');
    expect(tokens.map((t) => `${t.kind}:${t.text}`)).toEqual(
      expect.arrayContaining([
        'comment:-- trava a linha',
        'keyword:select',
        'keyword:FROM',
        'keyword:WHERE',
        "string:'O''Brien'",
        'keyword:FOR',
        'keyword:UPDATE',
        'comment:/* fim */',
      ]),
    );
    expect(tokenize('valor NUMERIC(10, 2)', 'sql').find((t) => t.text === 'NUMERIC')?.kind).toBe(
      'type',
    );
  });

  it('reconhece a trilha de banco e dá nome ao arquivo de exemplo', () => {
    expect(languageFor('PostgreSQL')).toBe('sql');
    expect(languageFor('Banco de dados')).toBe('sql');
    expect(fileNameFor('postgresql', 'exemplo')).toBe('exemplo.sql');
    expect(fileNameFor('Java', 'exemplo')).toBe('Exemplo.java');
    expect(fileNameFor('Node', 'exemplo')).toBe('exemplo.js');
  });
});
