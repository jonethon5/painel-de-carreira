import { describe, expect, it } from 'vitest';
import { makeApplication, makeTask } from '../test/factories';
import {
  buildBackup,
  hasUserData,
  parseBackup,
  planImport,
  resumeFilesToImport,
  shouldWarnBackup,
  summarizeBackup,
  type DataSnapshot,
} from './backup';
import { base64ToBytes, bytesToBase64 } from './base64';
import type { Resume, Settings } from './types';

const NOW = new Date('2026-12-19T15:00:00.000Z');

const settings: Settings = {
  dailyGoal: 10,
  icsReminders: [60],
  updatedAt: '2026-12-01T00:00:00.000Z',
  lastBackupAt: '2026-12-10T00:00:00.000Z',
  pin: { hash: 'h', salt: 's', iterations: 1 },
};

function makeResume(overrides: Partial<Resume> = {}): Resume {
  return {
    id: 'cv-1',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    name: 'CV Back-end',
    fileName: 'cv.pdf',
    mimeType: 'application/pdf',
    size: 3,
    ...overrides,
  };
}

function snapshot(overrides: Partial<DataSnapshot> = {}): DataSnapshot {
  return {
    applications: [],
    tasks: [],
    resumes: [],
    tracks: [],
    topics: [],
    exercises: [],
    terms: [],
    projects: [],
    mistakes: [],
    gaps: [],
    disciplines: [],
    assessments: [],
    materials: [],
    settings,
    ...overrides,
  };
}

describe('backup: exportar e validar', () => {
  it('gera um arquivo que o próprio app lê de volta', () => {
    const data = buildBackup(
      snapshot({ applications: [makeApplication()], tasks: [makeTask()], resumes: [makeResume()] }),
      [{ id: 'cv-1', dataBase64: bytesToBase64(new Uint8Array([1, 2, 3])) }],
      NOW,
    );
    expect(data.schemaVersion).toBe(1);
    expect(data.exportedAt).toBe(NOW.toISOString());
    // PIN e data do último backup são do aparelho e não vão no arquivo.
    expect(data.settings).toEqual({
      dailyGoal: 10,
      icsReminders: [60],
      updatedAt: settings.updatedAt,
    });

    const parsed = parseBackup(JSON.stringify(data));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(summarizeBackup(parsed.data)).toEqual({
        exportedAt: NOW.toISOString(),
        applications: 1,
        tasks: 1,
        resumes: 1,
        tracks: 0,
        topics: 0,
        exercises: 0,
        terms: 0,
        projects: 0,
        mistakes: 0,
        gaps: 0,
        disciplines: 0,
        assessments: 0,
        materials: 0,
      });
    }
  });

  it('não conta registros excluídos no resumo', () => {
    const data = buildBackup(
      snapshot({ tasks: [makeTask(), makeTask({ deletedAt: NOW.toISOString() })] }),
      [],
      NOW,
    );
    expect(summarizeBackup(data).tasks).toBe(1);
  });

  it.each([
    ['texto que não é JSON', '{nada', 'não é um JSON válido'],
    ['uma lista', '[]', 'não é um backup'],
    ['sem versão', '{"tasks":[]}', 'sem schemaVersion'],
    ['versão futura', '{"schemaVersion":99}', 'não suportada'],
  ])('recusa %s com mensagem clara', (_case, text, message) => {
    const result = parseBackup(text);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain(message);
  });

  it('aponta o campo inválido', () => {
    const data = buildBackup(snapshot({ tasks: [makeTask()] }), [], NOW);
    const broken = { ...data, tasks: [{ ...data.tasks[0], title: '' }] };
    const result = parseBackup(JSON.stringify(broken));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/tarefas › #1 › title/);
  });

  it('recusa ids repetidos e arquivo sem cadastro', () => {
    const task = makeTask();
    const dup = buildBackup(snapshot({ tasks: [task, task] }), [], NOW);
    expect(parseBackup(JSON.stringify(dup)).ok).toBe(false);
    const orphan = buildBackup(snapshot(), [{ id: 'x', dataBase64: 'AQID' }], NOW);
    expect(parseBackup(JSON.stringify(orphan)).ok).toBe(false);
  });

  it('aceita backup antigo sem currículos', () => {
    const data = buildBackup(snapshot(), [], NOW) as Partial<ReturnType<typeof buildBackup>>;
    delete data.resumes;
    delete data.resumeFiles;
    const result = parseBackup(JSON.stringify(data));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.resumes).toEqual([]);
  });
});

describe('backup: importar', () => {
  const local = snapshot({
    tasks: [
      makeTask({ id: 'a', title: 'local novo', updatedAt: '2026-12-10T00:00:00.000Z' }),
      makeTask({ id: 'b', title: 'só local' }),
    ],
    resumes: [makeResume({ id: 'cv-1', name: 'local', updatedAt: '2026-12-10T00:00:00.000Z' })],
  });
  const incoming = buildBackup(
    snapshot({
      tasks: [
        makeTask({ id: 'a', title: 'backup velho', updatedAt: '2026-12-05T00:00:00.000Z' }),
        makeTask({ id: 'c', title: 'só backup' }),
      ],
      resumes: [
        makeResume({ id: 'cv-1', name: 'backup velho', updatedAt: '2026-12-05T00:00:00.000Z' }),
        makeResume({ id: 'cv-2', name: 'backup novo' }),
      ],
      settings: { ...settings, dailyGoal: 5, updatedAt: '2026-12-15T00:00:00.000Z' },
    }),
    [],
    NOW,
  );

  it('substituir deixa só o que está no backup, mas mantém PIN e último backup', () => {
    const result = planImport(local, incoming, 'replace');
    expect(result.tasks.map((t) => t.title)).toEqual(['backup velho', 'só backup']);
    expect(result.settings.dailyGoal).toBe(5);
    expect(result.settings.pin).toEqual(settings.pin);
    expect(result.settings.lastBackupAt).toBe(settings.lastBackupAt);
    expect([...resumeFilesToImport(result, incoming)].sort()).toEqual(['cv-1', 'cv-2']);
  });

  it('mesclar junta por id e mantém o mais recente', () => {
    const result = planImport(local, incoming, 'merge');
    expect(result.tasks.map((t) => t.title).sort()).toEqual([
      'local novo',
      'só backup',
      'só local',
    ]);
    expect(result.settings.dailyGoal).toBe(5);
    // O currículo local é mais novo: o arquivo local é mantido; só cv-2 vem do backup.
    expect([...resumeFilesToImport(result, incoming)]).toEqual(['cv-2']);
  });

  it('mesclar não troca configurações por outras mais antigas', () => {
    const newer = snapshot({
      settings: { ...settings, dailyGoal: 8, updatedAt: '2026-12-31T00:00:00.000Z' },
    });
    expect(planImport(newer, incoming, 'merge').settings.dailyGoal).toBe(8);
  });
});

describe('aviso de backup', () => {
  it('avisa sem backup ou com mais de 7 dias, só se houver dados', () => {
    expect(shouldWarnBackup(undefined, false, NOW)).toBe(false);
    expect(shouldWarnBackup(undefined, true, NOW)).toBe(true);
    expect(shouldWarnBackup('2026-12-15T00:00:00.000Z', true, NOW)).toBe(false);
    expect(shouldWarnBackup('2026-12-01T00:00:00.000Z', true, NOW)).toBe(true);
  });
});

describe('base64', () => {
  it('ida e volta preserva os bytes', () => {
    const bytes = new Uint8Array(100_000).map((_, i) => i % 256);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });
});

describe('hasUserData', () => {
  it('ignora os dados de exemplo', () => {
    expect(hasUserData([[], []])).toBe(false);
    expect(hasUserData([[makeApplication({ isDemo: true })], [makeTask({ isDemo: true })]])).toBe(
      false,
    );
    expect(hasUserData([[makeApplication({ isDemo: true })], [makeTask()]])).toBe(true);
  });
});

describe('backup: contatos e fases da candidatura', () => {
  const app = makeApplication({
    id: 'app-1',
    processEmail: 'vagas@acme.example',
    contacts: [{ id: 'c1', name: 'Carla Mendes', role: 'recruiter', email: 'carla@acme.example' }],
    phases: [
      { id: 'f1', name: 'Triagem do RH', status: 'done' },
      {
        id: 'f2',
        name: 'Entrevista técnica',
        status: 'scheduled',
        date: '2026-12-23',
        time: '15:00',
        contactId: 'c1',
      },
    ],
  });

  it('leva contatos, e-mail do processo e fases, e lê de volta igual', () => {
    const data = buildBackup(snapshot({ applications: [app] }), [], NOW);
    const parsed = parseBackup(JSON.stringify(data));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      const [restored] = parsed.data.applications;
      expect(restored?.processEmail).toBe('vagas@acme.example');
      expect(restored?.contacts).toEqual(app.contacts);
      expect(restored?.phases).toEqual(app.phases);
    }
  });

  it('backup antigo, sem os campos novos, ainda é lido com listas vazias', () => {
    const data = buildBackup(snapshot({ applications: [app] }), [], NOW);
    const json = JSON.parse(JSON.stringify(data)) as {
      applications: Record<string, unknown>[];
    };
    for (const item of json.applications) {
      delete item.contacts;
      delete item.phases;
      delete item.processEmail;
    }
    const parsed = parseBackup(JSON.stringify(json));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.applications[0]).toMatchObject({ contacts: [], phases: [] });
      expect(parsed.data.applications[0]?.processEmail).toBeUndefined();
    }
  });
});
