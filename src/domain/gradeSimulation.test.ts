import { describe, expect, it } from 'vitest';
import { makeAssessment } from '../test/factories';
import { countsForAverage, gradeSimulation } from './gradeSimulation';

const apol1 = makeAssessment({ id: 'a1', title: 'APOL 1', type: 'apol', weight: 15, grade: 100 });
const apol2 = makeAssessment({ id: 'a2', title: 'APOL 2', type: 'apol', weight: 15, grade: 80 });
const prova = makeAssessment({ id: 'p', title: 'Prova', weight: 30 });
const trabalho = makeAssessment({
  id: 't',
  kind: 'assignment',
  type: 'practical',
  call: undefined,
  title: 'Trabalho',
  weight: 40,
});

describe('gradeSimulation', () => {
  it('só a chamada regular e os trabalhos com peso entram na média', () => {
    expect(countsForAverage(prova)).toBe(true);
    expect(countsForAverage(trabalho)).toBe(true);
    expect(countsForAverage(makeAssessment({ call: 'second_call', weight: 30 }))).toBe(false);
    expect(countsForAverage(makeAssessment({ call: 'final_exam', weight: 100 }))).toBe(false);
    expect(countsForAverage(makeAssessment({ weight: undefined }))).toBe(false);
  });

  it('diz a média que falta no restante', () => {
    const sim = gradeSimulation([apol1, apol2, prova, trabalho], 70);
    // Já tem 1500 + 1200 = 2700 pontos de 7000; faltam 4300 em 70% de peso.
    expect(sim.status).toBe('reachable');
    expect(sim.needed).toBe(61.5);
    expect(sim.current).toBe(90);
    expect(sim.best).toBe(97);
  });

  it('com nota simulada, recalcula o que falta', () => {
    const sim = gradeSimulation([apol1, apol2, prova, trabalho], 70, { t: 50 });
    expect(sim.remainingWeight).toBe(30);
    expect(sim.needed).toBe(76.7);
  });

  it('já garantido quando nem zerando o resto cai abaixo da média', () => {
    const sim = gradeSimulation([apol1, apol2, prova], 30);
    expect(sim.status).toBe('secured');
    expect(sim.needed).toBe(0);
  });

  it('impossível quando nem 100 no resto chega', () => {
    const low = { ...apol1, grade: 0 };
    const sim = gradeSimulation([low, { ...apol2, grade: 0 }, prova], 70);
    expect(sim.status).toBe('impossible');
    expect(sim.best).toBe(50);
  });

  it('tudo com nota: passou ou não', () => {
    expect(gradeSimulation([apol1, apol2], 70).status).toBe('passed');
    expect(gradeSimulation([apol1, apol2], 95).status).toBe('failed');
  });

  it('sem pesos não dá para simular', () => {
    expect(gradeSimulation([makeAssessment()], 70).status).toBe('no_weights');
  });
});
