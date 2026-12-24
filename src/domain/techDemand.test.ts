import { describe, expect, it } from 'vitest';
import { makeApplication } from '../test/factories';
import { demandStatus, techDemand } from './techDemand';
import type { Resume } from './types';

const resume = (id: string, text: string): Resume => ({
  id,
  createdAt: '2026-12-01T12:00:00.000Z',
  updatedAt: '2026-12-01T12:00:00.000Z',
  name: id,
  fileName: `${id}.pdf`,
  mimeType: 'application/pdf',
  size: 1000,
  text,
});

const backend = resume(
  'backend',
  `Projetos
API de pedidos: desenvolvi uma API REST com Node.js, TypeScript e PostgreSQL.

Habilidades
Node.js, TypeScript, Git, Docker`,
);

const job = (required: string[], desirable: string[] = []) =>
  [
    'Requisitos:',
    ...required.map((r) => `- ${r}`),
    ...(desirable.length > 0 ? ['', 'Desejável:', ...desirable.map((d) => `- ${d}`)] : []),
  ].join('\n');

describe('o que as vagas pedem e o currículo não mostra', () => {
  const apps = [
    makeApplication({ id: 'a', jobDescription: job(['React', 'Node.js'], ['AWS']) }),
    makeApplication({ id: 'b', jobDescription: job(['React', 'Java'], ['Docker']) }),
    makeApplication({ id: 'c', jobDescription: job(['Node.js', 'React']), status: 'closed' }),
    makeApplication({ id: 'd', jobDescription: undefined }),
  ];

  it('soma as vagas, exigido pesa mais que desejável, e separa os pontos fortes', () => {
    const report = techDemand(apps, [backend]);
    expect(report.jobs).toBe(3);
    expect(report.withoutDescription).toBe(1);
    expect(report.hasResume).toBe(true);

    const [first, second] = report.gaps;
    expect(first).toMatchObject({ name: 'React', jobs: 3, required: 3, missing: 3 });
    expect(second?.name).toBe('Java');
    // Desejável e faltando pesa menos que exigido.
    const aws = report.gaps.find((t) => t.name === 'AWS');
    expect(aws).toMatchObject({ jobs: 1, required: 0, missing: 1, weight: 0.5 });
    expect(report.gaps.map((t) => t.name)).not.toContain('Node.js');
    // Docker está só em Habilidades: parcial.
    const docker = report.gaps.find((t) => t.name === 'Docker');
    expect(docker && demandStatus(docker)).toBe('parcial');

    expect(report.strengths[0]).toMatchObject({ name: 'Node.js', jobs: 2, covered: 2 });
  });

  it('ordena por em quantas vagas aparece, como mostra a tela', () => {
    // AWS só desejável, mas em 3 vagas; Java exigido em 2: AWS vem antes.
    const report = techDemand(
      [
        makeApplication({ jobDescription: job(['Java'], ['AWS']) }),
        makeApplication({ jobDescription: job(['Java'], ['AWS']) }),
        makeApplication({ jobDescription: job(['Node.js'], ['AWS']) }),
        makeApplication({ jobDescription: 'Vaga legal, time bacana, venha com a gente.' }),
      ],
      [backend],
    );
    expect(report.gaps.map((t) => [t.name, t.jobs])).toEqual([
      ['AWS', 3],
      ['Java', 2],
    ]);
    expect(report).toMatchObject({ jobs: 3, withoutDescription: 0, withoutTech: 1 });
  });

  it('"Só abertas" deixa de fora as encerradas', () => {
    const report = techDemand(apps, [backend], 'open');
    expect(report.jobs).toBe(2);
    expect(report.gaps[0]).toMatchObject({ name: 'React', jobs: 2 });
  });

  it('usa o currículo escolhido na candidatura; sem ele, o que mais combina', () => {
    const frontend = resume('frontend', 'Projetos\nSite em React com TypeScript.');
    const chosen = techDemand(
      [makeApplication({ jobDescription: job(['React', 'Node.js']), resumeId: 'backend' })],
      [backend, frontend],
    );
    expect(chosen.gaps.map((t) => t.name)).toEqual(['React']);

    const best = techDemand(
      [makeApplication({ jobDescription: job(['React', 'TypeScript']) })],
      [backend, frontend],
    );
    expect(best.gaps).toEqual([]);
    expect(best.strengths.map((t) => t.name).sort()).toEqual(['React', 'TypeScript']);
  });

  it('sem currículo com texto, ainda conta o que as vagas pedem', () => {
    const report = techDemand(apps, []);
    expect(report.hasResume).toBe(false);
    expect(report.gaps[0]).toMatchObject({ name: 'React', jobs: 3, missing: 3 });
    expect(report.strengths).toEqual([]);
  });

  it('sem vagas com descrição, nada', () => {
    expect(techDemand([makeApplication({ jobDescription: '' })], [backend])).toMatchObject({
      jobs: 0,
      withoutDescription: 1,
      withoutTech: 0,
      gaps: [],
      strengths: [],
    });
  });
});
