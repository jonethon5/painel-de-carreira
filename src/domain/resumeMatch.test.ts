import { describe, expect, it } from 'vitest';
import {
  bandOf,
  bestResumeFor,
  extractJobItems,
  findSkills,
  normalizeText,
  redactContacts,
  reportJson,
  resumeMatch,
  resumeTailorPrompt,
} from './resumeMatch';

const now = new Date('2026-12-20T12:00:00-03:00');

/** O caso do prompt: vaga full stack júnior e currículo back-end com ADS em andamento. */
const job = `Desenvolvedor(a) Full Stack Júnior

Responsabilidades:
- Construir e evoluir sistemas e aplicações web
- Participar da análise e construção de software

Experiência exigida:
- React
- Node.js
- APIs REST
- Git
- Uso de IA no desenvolvimento

Formação:
- Graduação em Tecnologia ou áreas afins

Desejável:
- TypeScript
- AWS (Lambda, DynamoDB e SQS)
- Scrum/Kanban
- Copilot, Cursor ou Claude`;

const resume = `Jonas Silva
jonas@email.com | (11) 98765-4321

Resumo
Desenvolvedor back-end júnior focado em Node.js e TypeScript.

Projetos
API de pedidos: desenvolvi uma API REST com Node.js, TypeScript e PostgreSQL.
Deploy com Docker e GitHub Actions; versionamento com Git.

Habilidades
Node.js, TypeScript, REST, Git, Docker, GitHub Actions, PostgreSQL

Formação
Análise e Desenvolvimento de Sistemas - UNINTER
2025 - 2027 (em andamento)`;

describe('currículo × vaga: o caso combinado', () => {
  const report = resumeMatch(job, resume, now);

  it('fica perto de 60% e põe React e AWS em "faltando"', () => {
    expect(report.percentual).toBeGreaterThanOrEqual(55);
    expect(report.percentual).toBeLessThanOrEqual(65);
    expect(report.faixa).toBe('média');
    expect(report.faltando).toEqual(expect.arrayContaining(['React', 'AWS']));
    // Exigidos vêm antes dos desejáveis.
    expect(report.faltando.indexOf('React')).toBeLessThan(report.faltando.indexOf('AWS'));
  });

  it('separa exigidos e desejáveis, sem repetir o que já é exigido', () => {
    expect(report.exigidos.map((i) => i.item)).toEqual([
      'React',
      'Node.js',
      'APIs REST',
      'Git',
      'IA no desenvolvimento',
    ]);
    expect(report.desejaveis.map((i) => i.item)).toEqual([
      'TypeScript',
      'Mensageria',
      'AWS',
      'Métodos ágeis',
    ]);
  });

  it('dá 1 para o que aparece em projeto, com o trecho como evidência', () => {
    const node = report.exigidos.find((i) => i.item === 'Node.js');
    expect(node).toMatchObject({ nota: 1 });
    expect(node?.evidencia).toContain('desenvolvi uma API REST');
    expect(report.exigidos.find((i) => i.item === 'React')).toMatchObject({
      nota: 0,
      evidencia: null,
    });
  });

  it('formação em andamento atende quando a vaga não pede curso completo', () => {
    expect(report.formacao).toMatchObject({ nota: 1 });
    expect(report.formacao?.evidencia).toContain('Análise e Desenvolvimento de Sistemas');
    expect(report.formacao?.pedido).toBe('Graduação em Tecnologia ou áreas afins');
  });

  it('pesos 60/25/15', () => {
    expect(report.grupos.exigido).toEqual({ nota: 0.6, peso: 0.6 });
    expect(report.grupos.desejavel).toEqual({ nota: 0.25, peso: 0.25 });
    expect(report.grupos.formacao).toEqual({ nota: 1, peso: 0.15 });
  });

  it('sugestões são perguntas, nunca afirmações', () => {
    expect(report.sugestoes.length).toBeGreaterThan(0);
    for (const s of report.sugestoes) expect(s).toMatch(/\?/);
    expect(report.sugestoes).toContain(
      'Você usa ferramentas de IA para programar (Copilot, Cursor, Claude, ChatGPT)? Se sim, cite quais e para quê.',
    );
  });

  it('o JSON segue o formato combinado', () => {
    const json = JSON.parse(reportJson(report)) as Record<string, unknown>;
    expect(Object.keys(json)).toEqual([
      'percentual',
      'faixa',
      'exigidos',
      'desejaveis',
      'formacao',
      'faltando',
      'parciais',
      'sugestoes',
    ]);
    expect((json.exigidos as unknown[])[1]).toEqual({
      item: 'Node.js',
      nota: 1,
      evidencia: expect.any(String),
    });
  });
});

describe('currículo × vaga: notas por item', () => {
  it('só em Competências vale 0,5 e diz o que falta', () => {
    const report = resumeMatch(
      'Requisitos:\n- Docker\n- Kafka',
      'Projetos\nAPI de pedidos com Node.js\n\nHabilidades\nDocker, Git',
      now,
    );
    const docker = report.exigidos.find((i) => i.item === 'Docker');
    expect(docker).toMatchObject({ nota: 0.5, evidencia: 'Docker, Git' });
    expect(report.parciais[0]).toMatch(/^Docker: aparece só em Competências/);
    expect(report.faltando).toEqual(['Mensageria']);
    // Só exigidos: o peso vai todo para eles.
    expect(report.grupos.exigido?.peso).toBe(1);
    expect(report.percentual).toBe(25);
  });

  it('uso indireto de IA vale 0,5; ferramenta de IA para programar vale 1', () => {
    const job = 'Requisitos:\n- IA no desenvolvimento';
    const indirect = resumeMatch(job, 'Projetos\nChatbot com API de IA (Gemini)', now);
    expect(indirect.exigidos[0]).toMatchObject({ nota: 0.5 });
    expect(indirect.parciais[0]).toContain('indireta');
    const direct = resumeMatch(job, 'Projetos\nDesenvolvi o app usando Cursor e Claude', now);
    expect(direct.exigidos[0]).toMatchObject({ nota: 1 });
  });

  it('PostgreSQL no currículo conta como SQL', () => {
    const report = resumeMatch('Requisitos: SQL', 'Projetos\nAPI com PostgreSQL', now);
    expect(report.exigidos[0]).toMatchObject({ item: 'SQL', nota: 1 });
  });

  it('nunca dá nota sem evidência no texto', () => {
    const report = resumeMatch(job, 'Gosto de programar.', now);
    for (const item of [...report.exigidos, ...report.desejaveis]) {
      expect(item.nota).toBe(0);
      expect(item.evidencia).toBeNull();
    }
  });
});

describe('currículo × vaga: leitura da vaga', () => {
  it('sem títulos, tudo é exigido menos o marcado como diferencial', () => {
    const items = extractJobItems(
      'Buscamos dev com Java e Spring Boot.\nDiferencial: Docker e AWS.',
    );
    expect(items.exigido.map((s) => s.name)).toEqual(['Java', 'Spring']);
    expect(items.desejavel.map((s) => s.name)).toEqual(['Docker', 'AWS']);
  });

  it('"Conhecimentos em ..." é requisito, não título; "- Desejável: X" vale só na linha', () => {
    const items = extractJobItems(
      'Requisitos\n- Conhecimentos em React e Node\n- Desejável: AWS\n- Git',
    );
    expect(items.exigido.map((s) => s.name)).toEqual(['Node.js', 'React', 'Git']);
    expect(items.desejavel.map((s) => s.name)).toEqual(['AWS']);
  });

  it('tecnologias só nas responsabilidades ficam de fora da nota', () => {
    const items = extractJobItems(
      'Atividades\n- Manter pipelines com Docker\n\nRequisitos\n- Java',
    );
    expect(items.exigido.map((s) => s.name)).toEqual(['Java']);
    expect(items.responsabilidades).toEqual(['Docker', 'CI/CD']);
  });

  it('sem requisitos técnicos, as responsabilidades viram exigido', () => {
    const items = extractJobItems('Atividades\n- Criar APIs com Node.js\n\nBenefícios\n- VR');
    expect(items.exigido.map((s) => s.name)).toEqual(['Node.js']);
  });

  it('agrupa AWS e mensageria', () => {
    expect(findSkills('AWS Lambda, DynamoDB e SQS')).toEqual(['Mensageria', 'AWS']);
  });
});

describe('currículo × vaga: formação', () => {
  const req = 'Requisitos:\n- Java\n\nFormação:\n';

  it('graduação completa pedida e curso em andamento: 0,5', () => {
    const report = resumeMatch(
      `${req}- Ensino superior completo em Ciência da Computação`,
      'Formação\nTecnólogo em ADS (cursando)',
      now,
    );
    expect(report.formacao?.nota).toBe(0.5);
  });

  it('área correlata: 0,5; sem formação: 0', () => {
    const correlata = resumeMatch(
      `${req}- Graduação em Sistemas de Informação`,
      'Formação\nBacharelado em Engenharia Civil (2019 - 2023)',
      now,
    );
    expect(correlata.formacao?.nota).toBe(0.5);
    const none = resumeMatch(`${req}- Graduação em Tecnologia`, 'Projetos\nJava', now);
    expect(none.formacao?.nota).toBe(0);
    expect(none.faltando).toContain('Formação pedida pela vaga');
  });

  it('vaga sem formação: o peso vai para os outros grupos', () => {
    const report = resumeMatch('Requisitos:\n- Java\nDesejável:\n- Docker', 'Projetos\nJava', now);
    expect(report.formacao).toBeNull();
    expect(report.grupos.exigido?.peso).toBeCloseTo(0.6 / 0.85);
    expect(report.percentual).toBe(71);
  });

  it('faixas', () => {
    expect([bandOf(49), bandOf(50), bandOf(70), bandOf(85)]).toEqual([
      'baixa',
      'média',
      'alta',
      'muito alta',
    ]);
  });
});

describe('currículo × vaga: outros', () => {
  it('normaliza acentos e caixa', () => {
    expect(normalizeText('Inglês  Intermediário')).toBe('ingles intermediario');
  });

  it('vaga sem nada técnico nem formação não tem nota', () => {
    expect(resumeMatch('Atendimento ao cliente e vendas', resume, now).percentual).toBeNull();
  });

  it('escolhe a versão com mais aderência e ignora as sem texto', () => {
    const resumes = [
      { id: 'back', text: resume },
      { id: 'vazio', text: undefined },
      { id: 'full', text: `${resume}\nProjetos\nLoja com React, AWS e Scrum` },
    ];
    expect(bestResumeFor(job, resumes)?.resume.id).toBe('full');
  });

  it('tira e-mail e telefone antes de copiar', () => {
    expect(redactContacts('a@b.com.br, +55 (11) 98765-4321, 11 3333-4444')).toBe(
      '[e-mail], [telefone], [telefone]',
    );
  });

  it('o pedido manda perguntar antes de incluir e não afirma o que falta', () => {
    const report = resumeMatch(job, resume, now);
    const prompt = resumeTailorPrompt(
      { company: 'Acme', role: 'Full Stack Júnior', jobDescription: job },
      resume,
      report,
    );
    expect(prompt).toContain(
      'Quero ajustar meu currículo para esta vaga: Full Stack Júnior na Acme.',
    );
    expect(prompt).toContain('me PERGUNTE se eu realmente tenho');
    expect(prompt).toContain('Não sugira adicionar tecnologias que eu não declarei');
    expect(prompt).toContain('Não aparecem no currículo: React');
    expect(prompt).not.toContain('jonas@email.com');
    expect(prompt).not.toContain('98765-4321');
  });
});
