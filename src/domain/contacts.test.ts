import { describe, expect, it } from 'vitest';
import {
  linkedinHref,
  redactPeople,
  reportJsonWithoutPeople,
  tailorPromptWithoutPeople,
  type PeopleToHide,
} from './contacts';
import { resumeMatch } from './resumeMatch';

const people: PeopleToHide = {
  processEmail: 'vagas@acme.example',
  contacts: [
    {
      id: 'c1',
      name: 'Carla Mendes',
      role: 'recruiter',
      email: 'carla@acme.example',
      phone: '(11) 98888-7777',
      linkedin: 'linkedin.com/in/carla-mendes',
    },
  ],
};

const JOB = [
  'Vaga: Dev Back-end Júnior na Acme.',
  'Requisitos: Node.js, TypeScript e SQL.',
  'Dúvidas com Carla Mendes pelo carla@acme.example ou (11) 98888-7777.',
  'Envie para vagas@acme.example. Perfil: linkedin.com/in/carla-mendes',
].join('\n');

const RESUME = [
  'Desenvolvedor Back-end',
  'Competências',
  'Node.js, TypeScript, SQL',
  'Experiência',
  'Criei uma API REST em Node.js e TypeScript com PostgreSQL.',
].join('\n');

const leaks = ['Carla', 'carla@', 'vagas@', '98888', 'linkedin.com/in/carla'];

describe('contatos fora do que é copiado', () => {
  it('tira nome, e-mails, telefone e LinkedIn', () => {
    const out = redactPeople(JOB, people.contacts, people.processEmail);
    for (const leak of leaks) expect(out).not.toContain(leak);
    expect(out).toContain('Node.js, TypeScript e SQL');
  });

  it('o pedido para ajustar o currículo não leva contatos', () => {
    const report = resumeMatch(JOB, RESUME);
    const prompt = tailorPromptWithoutPeople(
      { company: 'Acme', role: 'Dev Back-end Júnior', jobDescription: JOB },
      RESUME,
      report,
      people,
    );
    for (const leak of leaks) expect(prompt).not.toContain(leak);
    expect(prompt).toContain('Dev Back-end Júnior na Acme');
  });

  it('a análise em JSON não leva contatos e continua um JSON válido', () => {
    const report = resumeMatch(JOB, RESUME);
    const json = reportJsonWithoutPeople(report, people);
    for (const leak of leaks) expect(json).not.toContain(leak);
    expect(() => JSON.parse(json) as unknown).not.toThrow();
  });

  it('nome curto ou parte de outra palavra não é trocado', () => {
    expect(redactPeople('Analista Ana', [{ name: 'Ana' }])).toBe('Analista [contato]');
    expect(redactPeople('Jo fala com Jo', [{ name: 'Jo' }])).toBe('Jo fala com Jo');
  });

  it('LinkedIn digitado sem https vira link', () => {
    expect(linkedinHref('linkedin.com/in/carla')).toBe('https://linkedin.com/in/carla');
    expect(linkedinHref('https://www.linkedin.com/in/carla')).toBe(
      'https://www.linkedin.com/in/carla',
    );
    expect(linkedinHref('carla')).toBeUndefined();
  });
});
