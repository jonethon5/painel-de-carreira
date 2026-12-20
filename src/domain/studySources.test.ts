import { describe, expect, it } from 'vitest';
import { officialDocs, studySources, type StudySource } from './studySources';

/** As buscas na ordem: vídeos, Google, documentação, documentários. */
function sources(...args: Parameters<typeof studySources>): StudySource[] {
  const list = studySources(...args);
  expect(list).toHaveLength(4);
  return list;
}

describe('officialDocs', () => {
  it('reconhece a tecnologia pelo nome da trilha, na ordem certa', () => {
    expect(officialDocs('Java')?.name).toBe('Java');
    expect(officialDocs('JavaScript')?.name).toBe('MDN');
    expect(officialDocs('Spring Boot')?.name).toBe('Spring');
    expect(officialDocs('Node.js')?.name).toBe('Node.js');
    expect(officialDocs('SQL')?.name).toBe('PostgreSQL');
    expect(officialDocs('Culinária')).toBeUndefined();
  });
});

describe('studySources', () => {
  it('monta as buscas do tópico com a trilha junto', () => {
    const [video, google, docs, documentary] = sources({ name: 'Java' }, 'for-each') as [
      StudySource,
      StudySource,
      StudySource,
      StudySource,
    ];
    expect(video.url).toBe('https://www.youtube.com/results?search_query=Java%20for-each');
    expect(google.query).toBe('Java for-each');
    expect(docs.label).toBe('Documentação oficial (Java)');
    expect(docs.query).toBe('Java for-each site:dev.java OR site:docs.oracle.com');
    expect(docs.url.startsWith('https://www.google.com/search?q=')).toBe(true);
    expect(documentary.query).toBe('Java documentário');
  });

  it('sem tópico, busca curso da trilha toda', () => {
    const video = sources({ name: 'SQL' })[0]!;
    expect(video.query).toBe('SQL curso completo');
  });

  it('tecnologia desconhecida cai na busca genérica pela documentação', () => {
    const docs = sources({ name: 'Elixir' }, 'GenServer')[2]!;
    expect(docs.label).toBe('Documentação oficial');
    expect(docs.query).toBe('Elixir GenServer documentação oficial');
  });

  it('sem nada para buscar, não mostra links', () => {
    expect(studySources(undefined)).toEqual([]);
  });
});
