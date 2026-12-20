import { describe, expect, it } from 'vitest';
import {
  bestResumeFor,
  findSkills,
  frequentTerms,
  normalizeText,
  redactContacts,
  resumeMatch,
  resumeTailorPrompt,
} from './resumeMatch';

const job = `Vaga: Desenvolvedor(a) Back-end Júnior
Requisitos: Java 17, Spring Boot, APIs REST, PostgreSQL, Git e testes unitários com JUnit.
Diferenciais: Docker, AWS, mensageria com Kafka e inglês intermediário.
Você vai atuar em integrações de pagamentos. Integrações com parceiros e pagamentos recorrentes.`;

const resume = `Jonas Silva · jonas@email.com · (11) 98765-4321
Desenvolvedor back-end. Node.js, TypeScript, Express, MySQL, Docker e Git/GitHub.
Projeto: API REST de pagamentos com testes automatizados em Jest.
Estudando Java e Spring Boot.`;

describe('currículo × vaga: tecnologias', () => {
  it('normaliza acentos e caixa', () => {
    expect(normalizeText('Inglês  Intermediário\nÇÃO')).toBe('ingles intermediario cao');
  });

  it('reconhece apelidos e não confunde Java com JavaScript', () => {
    expect(findSkills('Experiência com JavaScript e NodeJS')).toEqual(['JavaScript', 'Node.js']);
    expect(findSkills('Java, C# e ASP.NET')).toEqual(['Java', 'C#', '.NET']);
    expect(findSkills('k8s, CI/CD com GitHub Actions')).toEqual(['Kubernetes', 'CI/CD', 'Git']);
  });

  it('calcula o quanto da vaga o currículo cobre', () => {
    const match = resumeMatch(job, resume);
    expect(match.matched).toEqual(
      expect.arrayContaining(['Java', 'Spring', 'APIs REST', 'SQL', 'Git', 'Docker']),
    );
    expect(match.missing).toEqual(
      expect.arrayContaining(['PostgreSQL', 'JUnit', 'AWS', 'Kafka', 'Inglês']),
    );
    expect(match.matched).toContain('Testes automatizados');
    expect(match.score).toBe(
      Math.round((match.matched.length / (match.matched.length + match.missing.length)) * 100),
    );
  });

  it('vaga sem tecnologias conhecidas não tem nota', () => {
    expect(resumeMatch('Atendimento ao cliente e vendas', resume).score).toBeNull();
  });
});

describe('currículo × vaga: termos que se repetem', () => {
  it('lista termos repetidos, ignorando palavras comuns e tecnologias', () => {
    const terms = frequentTerms(job).map((t) => t.term);
    expect(terms).toContain('integracoes');
    expect(terms).toContain('pagamentos');
    expect(terms).not.toContain('vaga');
    expect(terms).not.toContain('java');
  });

  it('marca se o termo aparece no currículo, aceitando singular e plural', () => {
    const terms = resumeMatch(job, resume).terms;
    expect(terms.find((t) => t.term === 'pagamentos')?.inResume).toBe(true);
    expect(terms.find((t) => t.term === 'integracoes')?.inResume).toBe(false);
  });
});

describe('currículo × vaga: melhor versão e pedido', () => {
  it('escolhe a versão com mais aderência e ignora as sem texto', () => {
    const resumes = [
      { id: 'node', text: resume },
      { id: 'vazio', text: undefined },
      { id: 'java', text: 'Java, Spring Boot, PostgreSQL, JUnit, Docker, AWS, Kafka, inglês.' },
    ];
    expect(bestResumeFor(job, resumes)?.resume.id).toBe('java');
    expect(bestResumeFor(job, [{ id: 'vazio' }])).toBeUndefined();
  });

  it('tira e-mail e telefone antes de copiar', () => {
    const text = redactContacts('a@b.com.br, +55 (11) 98765-4321, 11 3333-4444');
    expect(text).toBe('[e-mail], [telefone], [telefone]');
  });

  it('pedido não inventa nada, lista o que falta e leva vaga e currículo sem contatos', () => {
    const match = resumeMatch(job, resume);
    const prompt = resumeTailorPrompt(
      { company: 'Acme', role: 'Back-end Júnior', jobDescription: job },
      resume,
      match,
    );
    expect(prompt).toContain(
      'Quero ajustar meu currículo para esta vaga: Back-end Júnior na Acme.',
    );
    expect(prompt).toContain('Não invente');
    expect(prompt).toContain('PostgreSQL');
    expect(prompt).toContain('Requisitos: Java 17');
    expect(prompt).toContain('Estudando Java e Spring Boot.');
    expect(prompt).not.toContain('jonas@email.com');
    expect(prompt).not.toContain('98765-4321');
  });
});
