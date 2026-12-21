import { describe, expect, it } from 'vitest';
import { makeTerm } from '../test/factories';
import {
  areaOptions,
  DEFAULT_TERM_AREAS,
  detachTrackTerms,
  dueTerms,
  filterTerms,
  findTermByName,
  inTermReview,
  matchArea,
  NO_TRACK,
  parseTermList,
  relatedTerms,
  releasePatch,
  termAreaList,
  termState,
  termsForTrack,
  termsToRelease,
} from './terms';

const TODAY = '2026-12-21';
const yesterday = (h: number) => `2026-12-20T${String(h).padStart(2, '0')}:00:00.000Z`;

describe('estado do termo', () => {
  it('novo é pendente; com data está na revisão; "Já sei" fica fora da fila', () => {
    expect(termState(makeTerm())).toBe('pending');
    const scheduled = makeTerm({ reviewDue: TODAY });
    expect(termState(scheduled)).toBe('review');
    expect(inTermReview(scheduled)).toBe(true);
    const known = makeTerm({ reviewDue: TODAY, knownAt: yesterday(12) });
    expect(termState(known)).toBe('known');
    expect(inTermReview(known)).toBe(false);
    expect(dueTerms([scheduled, known], TODAY)).toEqual([scheduled]);
  });

  it('liberar põe na revisão de hoje, na primeira etapa', () => {
    const now = new Date('2026-12-21T15:00:00.000Z');
    expect(releasePatch(now, true)).toMatchObject({
      reviewDue: TODAY,
      reviewStep: 0,
      releasedAt: now.toISOString(),
      releasedManually: true,
    });
    expect(releasePatch(now, false).releasedManually).toBeUndefined();
  });
});

describe('liberação automática de termos novos', () => {
  const pending = (h: number, fields = {}) =>
    makeTerm({ name: `T${h}`, createdAt: yesterday(h), meaning: 'x', ...fields });

  it('solta até o limite, na ordem de cadastro', () => {
    const terms = [pending(9), pending(3), pending(5), pending(7)];
    expect(termsToRelease(terms, TODAY, 2).map((t) => t.name)).toEqual(['T3', 'T5']);
  });

  it('o que já saiu hoje conta no limite; o liberado pelo botão não conta', () => {
    const autoToday = pending(1, { reviewDue: TODAY, releasedAt: '2026-12-21T12:00:00.000Z' });
    const manualToday = pending(2, {
      reviewDue: TODAY,
      releasedAt: '2026-12-21T12:00:00.000Z',
      releasedManually: true,
    });
    const terms = [autoToday, manualToday, pending(3), pending(4), pending(5)];
    expect(termsToRelease(terms, TODAY, 2).map((t) => t.name)).toEqual(['T3']);
    expect(termsToRelease(terms, TODAY, 1)).toEqual([]);
  });

  it('pula quem não tem "O que é", foi cadastrado hoje, já foi liberado ou é "Já sei"', () => {
    const terms = [
      pending(1, { meaning: undefined }),
      pending(2, { createdAt: '2026-12-21T12:00:00.000Z' }),
      pending(3, { releasedAt: yesterday(20) }),
      pending(4, { knownAt: yesterday(20) }),
      pending(5, { deletedAt: yesterday(20) }),
      pending(6),
    ];
    expect(termsToRelease(terms, TODAY, 5).map((t) => t.name)).toEqual(['T6']);
  });

  it('limite 0 desliga a liberação automática', () => {
    expect(termsToRelease([pending(1)], TODAY, 0)).toEqual([]);
  });
});

describe('termos relacionados', () => {
  it('a ligação vale nos dois sentidos', () => {
    const a = makeTerm({ name: 'Transação' });
    const b = makeTerm({ name: 'Race condition', relatedTermIds: [a.id] });
    const c = makeTerm({ name: 'Lock', deletedAt: yesterday(1), relatedTermIds: [a.id] });
    expect(relatedTerms(a, [a, b, c]).map((t) => t.name)).toEqual(['Race condition']);
    expect(relatedTerms(b, [a, b, c]).map((t) => t.name)).toEqual(['Transação']);
  });
});

describe('lista de termos', () => {
  const terms = [
    makeTerm({ name: 'trigger', area: 'Banco de dados', createdAt: yesterday(1) }),
    makeTerm({
      name: 'Model View Controller',
      acronym: 'MVC',
      area: 'Arquitetura',
      createdAt: yesterday(3),
    }),
    makeTerm({
      name: 'Idempotência',
      meaning: 'Repetir dá o mesmo resultado',
      createdAt: yesterday(2),
    }),
  ];

  it('busca por nome, sigla e texto, sem acento', () => {
    expect(filterTerms(terms, { query: 'mvc' }).map((t) => t.name)).toEqual([
      'Model View Controller',
    ]);
    expect(filterTerms(terms, { query: 'idempotencia' })).toHaveLength(1);
    expect(filterTerms(terms, { query: 'mesmo resultado' })).toHaveLength(1);
  });

  it('filtra por área e ordena por nome ou pelos mais recentes', () => {
    expect(filterTerms(terms, { areas: ['banco de dados'] }).map((t) => t.name)).toEqual([
      'trigger',
    ]);
    expect(filterTerms(terms, {}).map((t) => t.name)).toEqual([
      'Idempotência',
      'Model View Controller',
      'trigger',
    ]);
    expect(filterTerms(terms, { sort: 'recent' }).map((t) => t.name)).toEqual([
      'Model View Controller',
      'Idempotência',
      'trigger',
    ]);
  });
});

describe('áreas', () => {
  it('começa com a lista inicial e mantém as áreas usadas que saíram da lista', () => {
    expect(termAreaList({})).toEqual([...DEFAULT_TERM_AREAS]);
    const list = ['Backend', 'Geral'];
    expect(
      areaOptions(list, [{ area: 'backend' }, { area: 'Mensageria' }, { area: undefined }]),
    ).toEqual(['Backend', 'Geral', 'Mensageria']);
    expect(matchArea(list, ' geral ')).toBe('Geral');
    expect(matchArea(list, 'Cloud')).toBe('Cloud');
  });
});

describe('importar lista de termos', () => {
  const existing = [makeTerm({ name: 'Kanban' })];
  const areas = [...DEFAULT_TERM_AREAS];

  it('lê uma linha por termo, com cabeçalho, comentário, \\n e | no exemplo', () => {
    const text = [
      'Termo | Área | O que é | Para que serve | Exemplo',
      '# comentário',
      'Race condition | backend | Duas execuções disputam o dado\\nao mesmo tempo | Saber evitar | if (a || b) { x++; }',
      '',
      'MVC',
    ].join('\n');
    const result = parseTermList(text, existing, areas);
    if (!result.ok) throw new Error(result.error);
    expect(result.rows).toEqual([
      {
        line: 3,
        status: 'new',
        draft: {
          name: 'Race condition',
          area: 'Backend',
          meaning: 'Duas execuções disputam o dado\nao mesmo tempo',
          purpose: 'Saber evitar',
          example: 'if (a || b) { x++; }',
        },
      },
      { line: 5, status: 'new', draft: { name: 'MVC' } },
    ]);
  });

  it('a 6ª coluna é "Onde usei ou vi"; o exemplo do meio pode ter | e ||', () => {
    const text = [
      'Termo | Área | O que é | Para que serve | Exemplo | Onde usei ou vi',
      'Pipe | DevOps | Liga a saída de um comando na entrada de outro | Filtrar logs | cat app.log | grep erro | projeto-exemplo: scripts/logs.sh',
      'Ou lógico | Linguagem | Verdadeiro se um dos lados for | Condições | a || b | api-exemplo: src/regras.ts',
    ].join('\n');
    const result = parseTermList(text, [], areas);
    if (!result.ok) throw new Error(result.error);
    expect(result.rows.map((row) => row.draft)).toEqual([
      {
        name: 'Pipe',
        area: 'DevOps',
        meaning: 'Liga a saída de um comando na entrada de outro',
        purpose: 'Filtrar logs',
        example: 'cat app.log | grep erro',
        seenAt: 'projeto-exemplo: scripts/logs.sh',
      },
      {
        name: 'Ou lógico',
        area: 'Linguagem',
        meaning: 'Verdadeiro se um dos lados for',
        purpose: 'Condições',
        example: 'a || b',
        seenAt: 'api-exemplo: src/regras.ts',
      },
    ]);
  });

  it('marca o que já existe, o que se repete na lista e o que é inválido', () => {
    const result = parseTermList(
      ['kanban | Metodologia', 'Trigger', 'TRIGGER', ` | Geral`, `${'x'.repeat(121)}`].join('\n'),
      existing,
      areas,
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.rows.map((r) => [r.line, r.status])).toEqual([
      [1, 'exists'],
      [2, 'new'],
      [3, 'repeated'],
      [4, 'invalid'],
      [5, 'invalid'],
    ]);
    expect(result.rows[4]?.reason).toBe('Termo: texto longo demais');
  });

  it('aceita JSON com nomes de campo em português ou inglês, ou só nomes', () => {
    const json = JSON.stringify([
      {
        termo: 'Trigger',
        área: 'banco de dados',
        'O que é': 'Rotina disparada',
        'Para que serve': 'Auditar',
      },
      { name: 'Deadlock', acronym: 'DL', example: 'BEGIN;' },
      'Kanban',
    ]);
    const result = parseTermList(json, existing, areas);
    if (!result.ok) throw new Error(result.error);
    expect(result.rows.map((r) => [r.status, r.draft])).toEqual([
      [
        'new',
        {
          name: 'Trigger',
          area: 'Banco de dados',
          meaning: 'Rotina disparada',
          purpose: 'Auditar',
        },
      ],
      ['new', { name: 'Deadlock', acronym: 'DL', example: 'BEGIN;' }],
      ['exists', { name: 'Kanban' }],
    ]);
    const wrapped = parseTermList(JSON.stringify({ termos: [{ nome: 'MVC' }] }), [], areas);
    expect(wrapped.ok && wrapped.rows[0]?.draft.name).toBe('MVC');
  });

  it('explica quando o texto não serve', () => {
    expect(parseTermList('  ', [], areas)).toEqual({ ok: false, error: 'Cole a lista de termos.' });
    expect(parseTermList('[{', [], areas).ok).toBe(false);
    expect(parseTermList('{"a": 1}', [], areas).ok).toBe(false);
  });
});

describe('termos por trilha', () => {
  const javaInterface = makeTerm({ name: 'Interface', trackId: 'java' });
  const tsInterface = makeTerm({ name: 'Interface', trackId: 'ts' });
  const idempotence = makeTerm({ name: 'Idempotência' });

  it('o mesmo nome pode existir em trilhas diferentes; repetido só dentro da mesma', () => {
    const terms = [javaInterface, tsInterface, idempotence];
    expect(findTermByName(terms, 'interface', 'java')).toBe(javaInterface);
    expect(findTermByName(terms, 'INTERFACE', 'ts')).toBe(tsInterface);
    expect(findTermByName(terms, 'Interface')).toBeUndefined();
    expect(findTermByName(terms, 'idempotencia')).toBe(idempotence);
    expect(findTermByName(terms, 'Idempotência', 'java')).toBeUndefined();
  });

  it('na trilha aparecem os termos dela e os gerais', () => {
    expect(termsForTrack([javaInterface, tsInterface, idempotence], 'java')).toEqual([
      javaInterface,
      idempotence,
    ]);
  });

  it('filtra por trilha, com "sem trilha" para os gerais', () => {
    const terms = [javaInterface, tsInterface, idempotence];
    expect(filterTerms(terms, { tracks: ['java'] })).toEqual([javaInterface]);
    expect(filterTerms(terms, { tracks: [NO_TRACK] })).toEqual([idempotence]);
    expect(filterTerms(terms, { tracks: ['ts', NO_TRACK] })).toHaveLength(2);
  });

  it('na importação, "já existe" vale dentro da trilha escolhida', () => {
    const existing = [javaInterface];
    const inJava = parseTermList('Interface', existing, [], 'java');
    const inTs = parseTermList('Interface', existing, [], 'ts');
    const general = parseTermList('Interface', existing);
    if (!inJava.ok || !inTs.ok || !general.ok) throw new Error('lista inválida');
    expect(inJava.rows[0]?.status).toBe('exists');
    expect(inTs.rows[0]?.status).toBe('new');
    expect(general.rows[0]?.status).toBe('new');
  });

  it('ao excluir a trilha, os termos dela viram gerais e perdem as ligações que somem', () => {
    const stream = makeTerm({ name: 'Stream', trackId: 'java', topicIds: ['t1', 'outro'] });
    const clash = makeTerm({ name: 'Interface', trackId: 'java' });
    const general = makeTerm({ name: 'interface' });
    const linked = makeTerm({ name: 'Lambda', exerciseIds: ['e1'] });
    const other = makeTerm({ name: 'Record', trackId: 'ts' });
    const changes = detachTrackTerms(
      [stream, clash, general, linked, other],
      { id: 'java', name: 'Java' },
      { topicIds: ['t1'], exerciseIds: ['e1'] },
    );
    expect(changes).toEqual([
      {
        id: stream.id,
        patch: { trackId: undefined, name: 'Stream', topicIds: ['outro'], exerciseIds: [] },
      },
      {
        id: clash.id,
        patch: { trackId: undefined, name: 'Interface (Java)', topicIds: [], exerciseIds: [] },
      },
      {
        id: linked.id,
        patch: { trackId: undefined, name: 'Lambda', topicIds: [], exerciseIds: [] },
      },
    ]);
  });
});
