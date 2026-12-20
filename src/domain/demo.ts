import { newApplication } from './applications';
import { addDaysToLocalDate } from './dates';
import { newTopic } from './learning';
import type {
  Application,
  ApplicationFields,
  Gap,
  Mistake,
  NewEntity,
  Task,
  Topic,
  Track,
} from './types';

/**
 * Dados de demonstração, todos marcados com `isDemo` para poderem ser removidos.
 * São fictícios: empresas e textos inventados, sem nada pessoal.
 * As datas são relativas a hoje, para o exemplo sempre parecer atual.
 */
export interface DemoPlan {
  applications: NewEntity<Application>[];
  tracks: { key: string; data: NewEntity<Track> }[];
  topics: { key: string; trackKey: string; data: Omit<NewEntity<Topic>, 'trackId'> }[];
  /** Tarefas; `topicKey` liga a tarefa a um tópico do exemplo. */
  tasks: { topicKey?: string; data: Omit<NewEntity<Task>, 'topicId'> }[];
  mistakes: {
    trackKey?: string;
    topicKey?: string;
    data: Omit<NewEntity<Mistake>, 'trackId' | 'topicId'>;
  }[];
  gaps: { trackKey?: string; data: Omit<NewEntity<Gap>, 'trackId' | 'topicId'> }[];
}

const demo = { isDemo: true } as const;

export function buildDemoPlan(today: string, now: Date): DemoPlan {
  const day = (offset: number) => addDaysToLocalDate(today, offset);
  const app = (fields: Omit<ApplicationFields, 'workModel'> & Partial<ApplicationFields>) => ({
    ...newApplication({ workModel: 'remote', ...fields }, now),
    ...demo,
  });

  const topic = (
    key: string,
    trackKey: string,
    order: number,
    title: string,
    fields: Partial<Omit<NewEntity<Topic>, 'trackId'>> = {},
  ) => {
    const { trackId: _trackId, ...base } = newTopic('demo', title, order);
    return { key, trackKey, data: { ...base, ...fields, ...demo } };
  };

  return {
    applications: [
      app({
        company: 'Nimbus Tecnologia',
        role: 'Estágio em Desenvolvimento Back-end',
        source: 'linkedin',
        type: 'internship',
        status: 'to_apply',
        deadlineDate: day(1),
        deadlineTime: '18:00',
        notes: 'Pede Java ou Node e noções de SQL.',
      }),
      app({
        company: 'Atlas Sistemas',
        role: 'Desenvolvedor Java Júnior',
        source: 'gupy',
        type: 'junior',
        workModel: 'hybrid',
        location: 'São Paulo, SP',
        status: 'applied',
        appliedDate: day(-3),
      }),
      app({
        company: 'Vértice Software',
        role: 'Dev Node.js Júnior',
        source: 'programathor',
        type: 'junior',
        status: 'interview',
        appliedDate: day(-8),
        deadlineDate: day(2),
        deadlineTime: '10:00',
        notes: 'Teste técnico: API REST com testes. Entregar até a data do prazo.',
      }),
      app({
        company: 'Orbe Pagamentos',
        role: 'Estágio em Back-end',
        source: 'nube',
        type: 'internship',
        status: 'applied',
        appliedDate: today,
      }),
      app({
        company: 'Lumen Saúde Digital',
        role: 'Desenvolvedor Full Stack Júnior',
        source: 'indeed',
        type: 'junior',
        workModel: 'onsite',
        location: 'Campinas, SP',
        status: 'closed',
        appliedDate: day(-20),
        closeReason: 'more_experience',
      }),
      app({
        company: 'Prisma Logística',
        role: 'Estágio em QA',
        source: 'referral',
        type: 'internship',
        status: 'to_apply',
        referral: 'Colega da faculdade',
      }),
    ],

    tracks: [
      {
        key: 'java',
        data: {
          name: 'Java',
          color: 'orange',
          compareWith: 'JavaScript / Node',
          description: 'Chegar ao nível de vaga júnior back-end',
          order: 0,
          ...demo,
        },
      },
      {
        key: 'sql',
        data: {
          name: 'SQL',
          color: 'blue',
          description: 'Consultas do dia a dia',
          order: 1,
          ...demo,
        },
      },
      {
        key: 'react',
        data: {
          name: 'React',
          color: 'purple',
          description: 'Tecnologia nova: sem comparação',
          order: 2,
          ...demo,
        },
      },
    ],

    topics: [
      topic('types', 'java', 0, 'Variáveis e tipos primitivos', {
        status: 'mastered',
        masteredAt: now.toISOString(),
        guess: 'Cada variável tem um tipo fixo, diferente do JS.',
        exercise: 'Declare um int, um double, um char e um boolean e imprima a soma de dois chars.',
        attempt: "char a = 'A';\nchar b = 'B';\nSystem.out.println(a + b); // 131, não \"AB\"",
        solvedAlone: true,
        explanation:
          'Em Java toda variável tem um tipo definido na declaração e ele não muda. Os primitivos (int, double, char, boolean…) guardam o valor direto. char é numérico, por isso char + char vira um número.',
        explainedAlone: true,
        oneLiner: 'Tipos fixos declarados; primitivos guardam o valor direto.',
        whenToUse: 'Sempre: em Java não existe variável sem tipo.',
        example: "int idade = 25;\ndouble preco = 9.90;\nchar letra = 'J';\nboolean ativo = true;",
        compareExample: 'let idade = 25;\nlet preco = 9.9;\nlet letra = "J";\nlet ativo = true;',
        questions: [
          {
            id: 'q-types-1',
            question: 'Por que char + char dá um número?',
            answer: 'Porque char é um tipo numérico (código do caractere); a soma é aritmética.',
          },
        ],
        reviewStep: 3,
        reviewDue: day(15),
      }),
      topic('ifelse', 'java', 1, 'if / else e operadores', {
        status: 'practicing',
        guess: 'Igual ao JS, mas a condição tem que ser boolean.',
        exercise: 'Leia uma nota e mostre "aprovado", "recuperação" ou "reprovado".',
        attempt:
          'if (nota >= 7) {\n    System.out.println("aprovado");\n} else if (nota >= 5) {\n    System.out.println("recuperação");\n} else {\n    System.out.println("reprovado");\n}',
        solvedAlone: false,
        explanation:
          'O if avalia uma expressão boolean e executa o bloco se for true. Diferente do JS, não existe truthy/falsy: if (1) nem compila.',
        explainedAlone: true,
        oneLiner: 'Desvia o fluxo conforme uma condição boolean.',
        example: 'if (idade >= 18) {\n    acesso = true;\n} else {\n    acesso = false;\n}',
        compareExample: 'if (idade >= 18) {\n  acesso = true;\n} else {\n  acesso = false;\n}',
        questions: [
          {
            id: 'q-if-1',
            question: 'if (1) compila em Java? Por quê?',
            answer: 'Não. A condição precisa ser boolean; Java não converte número em boolean.',
          },
        ],
        reviewStep: 1,
        reviewDue: today,
      }),
      topic('loops', 'java', 2, 'for e for-each', {
        status: 'studying',
        guess: 'O for-each é um for mais curto, sem índice.',
        exercise: 'Some todos os números de um array de inteiros usando for-each.',
        attempt: 'int soma = 0;\nfor (int n : numeros) {\n    soma += n;\n}',
        solvedAlone: true,
        links: [
          { id: 'l-loops-1', kind: 'ai', label: 'Conversa: for-each vs for com índice' },
          {
            id: 'l-loops-2',
            kind: 'docs',
            label: 'Documentação oficial: The for Statement',
            url: 'https://docs.oracle.com/javase/tutorial/java/nutsandbolts/for.html',
          },
        ],
      }),
      topic('strings', 'java', 3, 'String: split e charAt', {
        status: 'studying',
        guess: 'Parecido com o JS: split divide e charAt pega uma letra.',
        explanation:
          'split recebe uma expressão regular e devolve um array de String. charAt devolve um char, não uma String: para comparar uso aspas simples.',
        explainedAlone: false,
        oneLiner: 'Ferramentas básicas para quebrar e ler texto.',
        reviewStep: 0,
        reviewDue: day(-1),
      }),
      topic('collections', 'java', 4, 'Coleções: ArrayList e HashMap'),
      topic('streams', 'java', 5, 'Streams'),
      topic('select', 'sql', 0, 'SELECT e WHERE', {
        status: 'mastered',
        masteredAt: now.toISOString(),
        guess: 'Busca colunas de uma tabela com filtro.',
        attempt: "SELECT nome, email FROM clientes WHERE cidade = 'Recife';",
        solvedAlone: true,
        explanation:
          'SELECT escolhe as colunas, FROM diz a tabela e WHERE filtra as linhas antes de devolver.',
        explainedAlone: true,
        oneLiner: 'Ler dados escolhendo colunas e filtrando linhas.',
        reviewStep: 4,
        reviewDue: day(40),
      }),
      topic('join', 'sql', 1, 'JOIN', {
        status: 'practicing',
        guess: 'Junta duas tabelas pela chave.',
        explanation:
          'INNER JOIN traz só as linhas que têm par nas duas tabelas; LEFT JOIN traz todas da esquerda, com nulo quando não há par.',
        explainedAlone: true,
        oneLiner: 'Combinar linhas de tabelas relacionadas.',
        reviewStep: 1,
        reviewDue: day(2),
      }),
      topic('groupby', 'sql', 2, 'GROUP BY e agregações'),
      topic('props', 'react', 0, 'Componentes e props', {
        status: 'studying',
        guess: 'Funções que devolvem HTML e recebem parâmetros.',
      }),
      topic('state', 'react', 1, 'useState'),
    ],

    tasks: [
      {
        data: {
          title: 'Atualizar o LinkedIn com o projeto novo',
          category: 'project',
          status: 'todo',
          dueDate: today,
          tags: ['perfil'],
          recurrence: 'none',
          ...demo,
        },
      },
      {
        data: {
          title: 'Enviar 3 candidaturas',
          category: 'application',
          status: 'doing',
          dueDate: today,
          dueTime: '20:00',
          tags: [],
          recurrence: 'daily',
          ...demo,
        },
      },
      {
        data: {
          title: 'Entregar o teste técnico da Vértice',
          category: 'project',
          status: 'doing',
          dueDate: day(2),
          dueTime: '10:00',
          tags: ['node', 'api'],
          recurrence: 'none',
          ...demo,
        },
      },
      {
        data: {
          title: 'Ajustar o currículo para vagas Java',
          category: 'application',
          status: 'done',
          dueDate: day(-1),
          completedAt: new Date(now.getTime() - 86_400_000).toISOString(),
          tags: ['currículo'],
          recurrence: 'none',
          ...demo,
        },
      },
      {
        topicKey: 'loops',
        data: {
          title: 'Estudar: for e for-each',
          category: 'study',
          status: 'todo',
          dueDate: today,
          tags: ['Java'],
          recurrence: 'none',
          ...demo,
        },
      },
      {
        topicKey: 'collections',
        data: {
          title: 'Estudar: Coleções: ArrayList e HashMap',
          category: 'study',
          status: 'todo',
          dueDate: day(1),
          tags: ['Java'],
          recurrence: 'none',
          ...demo,
        },
      },
      {
        topicKey: 'groupby',
        data: {
          title: 'Estudar: GROUP BY e agregações',
          category: 'study',
          status: 'todo',
          dueDate: day(3),
          tags: ['SQL'],
          recurrence: 'none',
          ...demo,
        },
      },
    ],

    mistakes: [
      {
        trackKey: 'java',
        topicKey: 'types',
        data: {
          title: 'char + char deu um número em vez de juntar as letras',
          cause: 'char é um tipo numérico; o + soma os códigos dos caracteres.',
          fix: 'Converter para String antes: "" + a + b ou String.valueOf(a) + b.',
          code: "char a = 'A', b = 'B';\nSystem.out.println(a + b); // 131",
          date: day(-6),
          ...demo,
        },
      },
      {
        trackKey: 'java',
        data: {
          title: 'int estourou no cálculo do fatorial',
          cause: 'int vai até cerca de 2,1 bilhões; 13! já passa disso e o valor dá a volta.',
          fix: 'Usar long (ou BigInteger para valores bem grandes).',
          date: day(-4),
          ...demo,
        },
      },
      {
        trackKey: 'java',
        topicKey: 'ifelse',
        data: {
          title: 'Condição do if com número não compila',
          cause: 'Em Java a condição precisa ser boolean; não existe truthy/falsy.',
          fix: 'Comparar explicitamente: if (total > 0).',
          date: day(-2),
          ...demo,
        },
      },
      {
        trackKey: 'sql',
        data: {
          title: 'Coluna fora do GROUP BY deu erro',
          cause: 'Toda coluna no SELECT que não é agregada precisa estar no GROUP BY.',
          date: day(-1),
          ...demo,
        },
      },
    ],

    gaps: [
      {
        data: {
          title: 'Event loop do Node',
          context: 'Uso no trabalho, mas não sei explicar como funciona.',
          ...demo,
        },
      },
      {
        data: {
          title: 'Transações e níveis de isolamento',
          context: 'Apareceu numa entrevista.',
          ...demo,
        },
      },
      { data: { title: 'Idempotência em APIs', ...demo } },
      {
        data: {
          title: 'Diferença entre == e equals em Java',
          resolvedAt: now.toISOString(),
          ...demo,
        },
      },
    ],
  };
}
