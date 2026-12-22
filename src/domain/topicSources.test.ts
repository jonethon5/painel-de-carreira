import { describe, expect, it } from 'vitest';
import { makeTopic } from '../test/factories';
import {
  migrateBackupTopicSources,
  migrateTopicReference,
  moveSource,
  sourceKindFromUrl,
} from './topicSources';
import type { BackupData, StudyLink } from './types';

const video: StudyLink = { id: 'l1', kind: 'video', label: 'Aula', url: 'https://example.com' };

describe('migrateTopicReference', () => {
  it('o texto colado vira a primeira fonte, do tipo Claude', () => {
    const topic = { id: 't1', reference: '  Resposta do chat  ', links: [video] };
    expect(migrateTopicReference(topic)).toEqual({
      id: 't1',
      links: [
        { id: 'claude-t1', kind: 'claude', label: 'Resposta do Claude', text: 'Resposta do chat' },
        video,
      ],
    });
  });

  it('rodar de novo não duplica a fonte', () => {
    const once = migrateTopicReference({ id: 't1', reference: 'Texto', links: [] });
    const twice = migrateTopicReference({ ...once, reference: 'Texto' });
    expect(twice.links).toHaveLength(1);
  });

  it('campo vazio só some, sem criar fonte', () => {
    expect(migrateTopicReference({ id: 't1', reference: '  ', links: [video] })).toEqual({
      id: 't1',
      links: [video],
    });
  });

  it('sem nada para migrar, devolve o mesmo objeto', () => {
    const topic = { id: 't1', links: [video] };
    expect(migrateTopicReference(topic)).toBe(topic);
  });

  it('no backup, migra os tópicos antigos e deixa igual quando não há o que migrar', () => {
    const backup = (topics: unknown[]) => ({ topics }) as unknown as BackupData;
    const current = backup([makeTopic({ id: 't1' })]);
    expect(migrateBackupTopicSources(current)).toBe(current);
    const old = backup([{ ...makeTopic({ id: 't1' }), reference: 'Texto' }]);
    const [topic] = migrateBackupTopicSources(old).topics;
    expect(topic?.links.map((l) => l.id)).toEqual(['claude-t1']);
  });
});

describe('sourceKindFromUrl', () => {
  it.each([
    ['https://www.youtube.com/watch?v=abc', 'youtube'],
    ['https://youtu.be/abc', 'youtube'],
    ['https://chatgpt.com/c/123', 'chatgpt'],
    ['https://chat.openai.com/c/123', 'chatgpt'],
    ['https://gemini.google.com/app/1', 'gemini'],
    ['https://claude.ai/chat/1', 'claude'],
    ['https://docs.oracle.com/javase', undefined],
    ['não é endereço', undefined],
    ['https://notyoutube.com/x', undefined],
  ])('%s → %s', (url, kind) => {
    expect(sourceKindFromUrl(url)).toBe(kind);
  });
});

describe('moveSource', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const ids = (items: { id: string }[]) => items.map((i) => i.id).join('');

  it('sobe e desce uma posição', () => {
    expect(ids(moveSource(list, 'b', -1))).toBe('bac');
    expect(ids(moveSource(list, 'b', 1))).toBe('acb');
  });

  it('nas pontas e com id desconhecido, não muda nada', () => {
    expect(ids(moveSource(list, 'a', -1))).toBe('abc');
    expect(ids(moveSource(list, 'c', 1))).toBe('abc');
    expect(ids(moveSource(list, 'x', 1))).toBe('abc');
  });
});
