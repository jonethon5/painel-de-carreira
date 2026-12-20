import { describe, expect, it } from 'vitest';
import {
  docxLayout,
  emptyLayout,
  fontStats,
  pdfLayout,
  type AtsLayout,
  type LayoutItem,
  type LayoutPage,
} from './atsLayout';
import {
  atsBandOf,
  atsReportJson,
  atsScan,
  atsSummary,
  robotView,
  type AtsGroupId,
  type AtsReport,
} from './atsScan';
import { atsResultSchema } from './schemas';

const now = new Date('2026-12-20T12:00:00-03:00');

const GOOD = `Maria Fernanda Souza
São Paulo - SP | maria.souza@exemplo.com | (11) 91234-5678
linkedin.com/in/maria-souza-dev | github.com/mariasouza

Resumo
Desenvolvedora back-end com foco em Node.js e TypeScript.

Competências
Node.js, TypeScript, PostgreSQL, Docker, Git, APIs REST

Experiência Profissional
Desenvolvedora Back-end — Empresa Exemplo | Jan/2024 – Atual
- Desenvolvi 12 endpoints de uma API REST em Node.js e TypeScript usados por 3 mil usuários.
- Reduzi em 40% o tempo das consultas no PostgreSQL com índices.
- Configurei o Docker para subir a API e o banco em um comando.
- Versionei o código com Git e revisei pull requests do time.

Estagiária de Desenvolvimento — Outra Empresa | Mar/2023 – Dez/2023
- Criei testes automatizados que cobriram 80% do módulo de pagamentos.

Projetos
- Implementei um gestor de tarefas em Node.js com PostgreSQL e Docker.

Formação
Análise e Desenvolvimento de Sistemas — Faculdade Exemplo | 2023 – 2026 (em andamento)

Idiomas
Inglês: intermediário`;

const pdf = (overrides: Partial<AtsLayout> = {}): AtsLayout => ({
  ...emptyLayout('pdf'),
  pages: 1,
  bodyFontPt: 10.5,
  minFontPt: 10.5,
  ...overrides,
});

const scan = (text: string, layout = pdf(), fileName = 'Maria-Souza-Curriculo.pdf') =>
  atsScan({ fileName, text, layout }, now);

const group = (report: AtsReport, id: AtsGroupId) => report.grupos.find((g) => g.id === id);
const crit = (report: AtsReport, name: string) => {
  const found = report.criterios.find((c) => c.criterio === name);
  if (!found) throw new Error(`sem o critério ${name}`);
  return found;
};

// Página A4 com linhas de texto; cada linha pode ter vários trechos.
function page(rows: { x: number; w: number; str: string }[][], order?: number[][]): LayoutPage {
  const items: LayoutItem[] = [];
  rows.forEach((row, r) => row.forEach((cell) => items.push({ ...cell, y: 800 - r * 14, h: 10 })));
  const sorted = order
    ? order.map(([r = 0, c = 0]) => items[rows.slice(0, r).flat().length + c]!)
    : items;
  return { width: 595, height: 842, items: sorted };
}

const lines = (n: number, make: (i: number) => { x: number; w: number; str: string }[]) =>
  Array.from({ length: n }, (_, i) => make(i));

describe('scanner de ATS: currículo bom (uma coluna, seções padrão)', () => {
  const report = scan(GOOD);

  it('pontua alto e não perde ponto em extração, estrutura, formato e escrita', () => {
    expect(report.pontuacao).toBeGreaterThanOrEqual(90);
    expect(report.faixa).toBe('excelente');
    expect(group(report, 'A')?.nota).toBe(25);
    expect(group(report, 'B')?.nota).toBe(25);
    expect(group(report, 'D')?.nota).toBe(15);
    expect(group(report, 'E')?.nota).toBe(10);
  });

  it('acha as seções e as tecnologias em contexto (o GitHub do topo não conta como uso)', () => {
    expect(report.secoes.map((s) => s.tipo)).toEqual([
      'resumo',
      'competencias',
      'experiencia',
      'projetos',
      'formacao',
      'idiomas',
    ]);
    expect(crit(report, 'Competências mostradas em contexto').nota).toBe(9);
    expect(report.tecnologias.map((t) => t.item)).not.toContain('Inglês');
  });

  it('todo ponto perdido tem motivo; sem perda, sem motivo', () => {
    for (const c of report.criterios) {
      if (c.nota < c.peso) expect(c.problema).toBeTruthy();
      else expect(c.problema).toBeNull();
    }
    expect(report.grupos.reduce((sum, g) => sum + g.peso, 0)).toBe(100);
  });
});

describe('scanner de ATS: duas colunas e tabela', () => {
  const twoColumns = (interleaved: boolean) => {
    const rows = lines(30, (i) => [
      { x: 40, w: 150, str: `Competência ${i}` },
      { x: 320, w: 230, str: `Descrição da experiência número ${i}` },
    ]);
    const order = interleaved
      ? rows.flatMap((_, r) => [
          [r, 0],
          [r, 1],
        ])
      : [...rows.map((_, r) => [r, 0]), ...rows.map((_, r) => [r, 1])];
    return page(rows, order);
  };

  it('detecta as colunas e se a leitura mistura as duas', () => {
    const mixed = pdfLayout([twoColumns(true)], { pageCount: 1, images: 0, links: [] });
    expect(mixed.columns).toBe(2);
    expect(mixed.interleaved).toBe(true);
    const inOrder = pdfLayout([twoColumns(false)], { pageCount: 1, images: 0, links: [] });
    expect(inOrder.columns).toBe(2);
    expect(inOrder.interleaved).toBe(false);
  });

  it('uma coluna com datas à direita não vira duas colunas; tabela é detectada', () => {
    const rows = [
      ...lines(3, () => [
        { x: 40, w: 220, str: 'Desenvolvedor — Empresa' },
        { x: 470, w: 85, str: 'Jan/2024 – Atual' },
      ]),
      ...lines(20, () => [{ x: 40, w: 515, str: 'Desenvolvi uma API em Node.js com testes.' }]),
      ...lines(4, (i) => [
        { x: 40, w: 100, str: `Habilidade ${i}` },
        { x: 220, w: 100, str: 'Nível' },
        { x: 400, w: 100, str: 'Anos' },
      ]),
    ];
    const layout = pdfLayout([page(rows)], { pageCount: 1, images: 0, links: [] });
    expect(layout.columns).toBe(1);
    expect(layout.tables).toBe(1);
  });

  it('perde pontos na ordem de leitura e no layout, com o motivo', () => {
    const report = scan(GOOD, pdf({ columns: 2, interleaved: true, tables: 1 }));
    const order = crit(report, 'Ordem de leitura');
    expect(order.nota).toBe(0);
    expect(order.problema).toMatch(/mistura o texto das colunas/);
    expect(order.problema).toMatch(/tabela/);
    expect(crit(report, 'Layout simples').nota).toBe(1);
    expect(report.pontuacao).toBeLessThan(scan(GOOD).pontuacao - 8);
    expect(report.correcoesRapidas[0]?.texto).toMatch(/uma coluna só/);
  });
});

describe('scanner de ATS: PDF só imagem', () => {
  const report = scan('', pdf({ images: 1, bodyFontPt: null, minFontPt: null }));

  it('zera extração e não tem o que avaliar em estrutura, conteúdo e escrita', () => {
    for (const id of ['A', 'B', 'C', 'E'] as const) expect(group(report, id)?.nota).toBe(0);
    expect(crit(report, 'Texto selecionável').problema).toMatch(/Não há texto selecionável/);
    expect(report.faixa).toBe('precisa de ajuste');
    expect(report.correcoesRapidas[0]).toEqual({
      texto: expect.stringMatching(/Salvar como PDF/),
      ganho: 25,
    });
  });

  it('a visão do robô fica vazia', () => {
    expect(robotView('')).toEqual([]);
  });
});

describe('scanner de ATS: datas', () => {
  const DATES = `Experiência
Desenvolvedor — Empresa A | Jan/2024 – Atual
Suporte técnico — Empresa B | 03/2022 – 01/2021
Estágio — Empresa C | 2020 – 2021
Formação
Análise e Desenvolvimento de Sistemas (em andamento) — 2021 – 2024`;

  it('aponta formatos diferentes e período só com o ano', () => {
    const report = scan(DATES);
    const dates = crit(report, 'Cargo, empresa e período');
    expect(dates.problema).toMatch(/formatos diferentes \(mês\/ano, mm\/aaaa, só ano\)/);
    expect(dates.problema).toMatch(/só com o ano/);
    expect(dates.nota).toBe(5);
  });

  it('aponta fim antes do início e curso em andamento já terminado', () => {
    const contradictions = crit(scan(DATES), 'Datas e cargos sem contradição');
    expect(contradictions.nota).toBe(0);
    expect(contradictions.problema).toMatch(/fim antes do início em “03\/2022 – 01\/2021”/);
    expect(contradictions.problema).toMatch(/em andamento” com fim em 2024/);
  });

  it('números que não são anos não viram período', () => {
    const report = scan(`${GOOD}\nAtendi de 2000 a 3000 usuários por dia no suporte.`);
    expect(crit(report, 'Datas e cargos sem contradição').nota).toBe(3);
  });
});

describe('scanner de ATS: conteúdo e escrita', () => {
  it('pede a grafia oficial das tecnologias e aponta a mistura', () => {
    const report = scan(
      `${GOOD}\nProjetos\n- Criei um bot em nodejs com Postgres e javascript.\n- Usei NodeJS no back-end.`,
    );
    const terms = crit(report, 'Termos técnicos padronizados');
    expect(terms.problema).toMatch(/“nodejs”, “NodeJS”, “javascript”, “Postgres”/);
    expect(terms.correcao).toMatch(/Node\.js, JavaScript, PostgreSQL/);
    expect(crit(report, 'Siglas e tecnologias consistentes').problema).toMatch(
      /Node\.js \(Node\.js \/ nodejs \/ NodeJS\)/,
    );
  });

  it('não conta links e e-mails como grafia errada', () => {
    const report = scan(`${GOOD}\ngithub.com/fulano/node-api | dev.node@exemplo.com`);
    expect(crit(report, 'Termos técnicos padronizados').nota).toBe(8);
  });

  it('aponta acentos esquecidos e palavras repetidas', () => {
    const report = scan(
      GOOD.replace('Competências', 'Competencias').replace('do time', 'do do time'),
    );
    const spelling = crit(report, 'Ortografia básica');
    expect(spelling.nota).toBe(2);
    expect(spelling.problema).toMatch(/“competencias” → “competências”/);
    expect(spelling.problema).toMatch(/“do do” → “do”/);
  });

  it('competências só na lista e descrições sem números perdem pontos, com o motivo', () => {
    const report = scan(`Ana Lima
Competências
Docker, AWS, Kotlin
Experiência Profissional
Desenvolvedora — Empresa | Fev/2025 – Atual
- Trabalhei no time de produto com reuniões semanais e documentação.`);
    const context = crit(report, 'Competências mostradas em contexto');
    expect(context.nota).toBe(4.5);
    expect(context.problema).toMatch(/Kotlin, Docker, AWS/);
    expect(context.correcao).toMatch(/“Usei Kotlin para …”/);
    expect(context.correcao).toMatch(/se for verdade/);
    expect(crit(report, 'Resultados com números').nota).toBe(0);
    expect(crit(report, 'Verbos de ação').nota).toBe(4);
  });

  it('junta as linhas que o PDF quebrou e dá meio ponto para o estilo substantivo', () => {
    const report = scan(`Ana Lima
Experiência Profissional
Desenvolvedora — Loja Exemplo | Fev/2024 – Atual
• Migração da bipagem de pedidos para o novo sistema,
reduzindo erros de separação
• Automação do orçamento de frete com Node.js
• Deploy de ~15–20 min para produção.
• Sincronização automática de vendas de 2 lojas
Projetos
• Desenvolvi uma API em TypeScript com testes automatizados.`);
    const verbs = crit(report, 'Verbos de ação');
    expect(verbs.problema).toBe(
      '1 de 5 descrições dizem com um verbo o que você fez. 4 começam com substantivo (“Migração…”, “Automação…”) em vez de verbo (“Migrei…”, “Automatizei…”).',
    );
    expect(verbs.nota).toBe(3);
    expect(verbs.correcao).toMatch(
      /se for verdade: “Migração da bipagem de pedidos…” → “Migrei a bipagem de pedidos…”; “Automação do orçamento de frete…” → “Automatizei o orçamento de frete…”/,
    );
    expect(crit(report, 'Resultados com números').nota).toBe(3);
  });

  it('não cobra tecnologia que não está no currículo', () => {
    const report = scan(GOOD);
    expect(JSON.stringify(report.criterios)).not.toMatch(/React|Java\b|AWS/);
  });
});

describe('scanner de ATS: contato, links e arquivo', () => {
  it('lista o que falta no contato', () => {
    const report = scan(GOOD.split('\n').slice(3).join('\n'));
    expect(crit(report, 'Contato no corpo do documento').problema).toBe(
      'Não encontrei no texto: nome na primeira linha, e-mail, telefone, cidade/UF, LinkedIn, GitHub.',
    );
  });

  it('contato só no cabeçalho do Word: o ATS pode não ler', () => {
    const body = GOOD.split('\n').slice(3).join('\n');
    const layout: AtsLayout = {
      ...emptyLayout('docx'),
      headerFooterText: 'Maria Souza — maria@exemplo.com — (11) 91234-5678',
    };
    const report = scan(body, layout, 'Maria-Souza-Curriculo.docx');
    expect(crit(report, 'Cabeçalho e rodapé').nota).toBe(0);
    expect(crit(report, 'Contato no corpo do documento').problema).toMatch(/cabeçalho\/rodapé/);
  });

  it('link escondido atrás de uma palavra perde ponto', () => {
    const text = GOOD.replace(
      'linkedin.com/in/maria-souza-dev | github.com/mariasouza',
      'LinkedIn | github.com/mariasouza',
    );
    const report = scan(
      text,
      pdf({ links: ['https://www.linkedin.com/in/maria-souza-dev/?utm=x'] }),
    );
    const links = crit(report, 'Links em texto visível');
    expect(links.nota).toBe(0);
    expect(links.problema).toMatch(/linkedin\.com\/in\/maria-souza-dev/);
    expect(links.problema).toMatch(/LinkedIn citado sem o endereço/);
  });

  it('nome do arquivo', () => {
    expect(crit(scan(GOOD, pdf(), 'Documento1.docx'), 'Nome do arquivo').nota).toBe(0);
    expect(crit(scan(GOOD, pdf(), 'cv final (2).pdf'), 'Nome do arquivo').nota).toBe(1);
    expect(crit(scan(GOOD, pdf(), 'Maria.pdf'), 'Nome do arquivo').nota).toBe(1.5);
    expect(crit(scan(GOOD, pdf(), 'Maria-Souza-Backend-Junior.pdf'), 'Nome do arquivo').nota).toBe(
      2,
    );
  });

  it('fonte pequena e páginas demais', () => {
    expect(crit(scan(GOOD, pdf({ minFontPt: 8 })), 'Fonte de 10 pt ou mais').nota).toBe(0);
    expect(crit(scan(GOOD, pdf({ minFontPt: 9 })), 'Fonte de 10 pt ou mais').nota).toBe(1.5);
    expect(crit(scan(GOOD, pdf({ pages: 3 })), 'Tamanho (1 a 2 páginas)').nota).toBe(1.5);
  });

  it('ícones de fonte e barras de nível', () => {
    const report = scan(`${GOOD}\n\uf0e0 contato\nJava ●●●○○\nD E S E N V O L V E D O R A`);
    const chars = crit(report, 'Caracteres e ícones');
    expect(chars.nota).toBe(1);
    expect(chars.problema).toMatch(/símbolo estranho/);
    expect(chars.problema).toMatch(/Barras ou bolinhas/);
    expect(chars.problema).toMatch(/Letras separadas/);
  });
});

describe('layout do Word', () => {
  it('conta tabelas, caixas (uma vez), colunas, imagens, fonte, links e páginas', () => {
    const run = (sz: number, text: string) =>
      `<w:r><w:rPr><w:sz w:val="${sz}"/></w:rPr><w:t>${text}</w:t></w:r>`;
    const document = `<w:body><w:tbl><w:tr/></w:tbl>
      <mc:AlternateContent><mc:Choice><wps:txbx><w:txbxContent/></wps:txbx></mc:Choice>
      <mc:Fallback><v:textbox><w:txbxContent/></v:textbox></mc:Fallback></mc:AlternateContent>
      <pic:pic/>${run(20, 'Texto do corpo com bastante conteúdo aqui')}${run(16, 'Rodapé pequeno com texto')}
      <w:sectPr><w:cols w:num="2"/></w:sectPr></w:body>`;
    const rels = `<Relationship Id="r1" Type="http://x/hyperlink" Target="https://github.com/fulano?a=1&amp;b=2" TargetMode="External"/>
      <Relationship Id="r2" Type="http://x/image" Target="media/a.png"/>`;
    const layout = docxLayout({ document, rels, app: '<Pages>2</Pages>' });
    expect(layout).toMatchObject({
      tables: 1,
      textBoxes: 1,
      columns: 2,
      images: 1,
      bodyFontPt: 10,
      minFontPt: 8,
      pages: 2,
      links: ['https://github.com/fulano?a=1&b=2'],
    });
  });

  it('tamanho de fonte ignora trechos mínimos', () => {
    expect(
      fontStats([
        { size: 10, chars: 900 },
        { size: 6, chars: 20 },
        { size: 16, chars: 80 },
      ]),
    ).toEqual({ body: 10, min: 10 });
  });
});

describe('saídas do scanner', () => {
  const report = scan(GOOD);

  it('faixas', () => {
    expect([59, 60, 79, 80, 89, 90].map(atsBandOf)).toEqual([
      'precisa de ajuste',
      'bom',
      'bom',
      'muito bom',
      'muito bom',
      'excelente',
    ]);
  });

  it('a visão do robô marca as seções e esconde e-mail e telefone', () => {
    const view = robotView(GOOD);
    expect(view[1]?.texto).toBe('São Paulo - SP | [e-mail] | [telefone]');
    expect(view.find((l) => l.texto === 'Experiência Profissional')?.secao).toBe('experiencia');
  });

  it('o JSON não tem e-mail nem telefone e leva a vaga', () => {
    const json = atsReportJson(report, {
      empresa: 'Acme',
      cargo: 'Back-end',
      percentual: 57,
      faixa: 'média',
      naoEncontradas: ['React'],
    });
    expect(json).not.toMatch(/@|91234/);
    expect(JSON.parse(json)).toMatchObject({
      pontuacao: report.pontuacao,
      grupos: { A: { nome: 'Extração do texto', nota: 25, peso: 25 } },
      vaga: { percentual: 57, naoEncontradas: ['React'] },
    });
  });

  it('o resumo guardado no currículo passa na validação do backup', () => {
    const summary = atsSummary(scan('', pdf({ images: 1 })), now);
    expect(atsResultSchema.parse(summary)).toEqual(summary);
  });
});
