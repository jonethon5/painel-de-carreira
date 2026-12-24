import { newApplication, type NewApplicationFields } from './applications';
import { addDaysToLocalDate } from './dates';
import { DETAILS_VERSION } from './github';
import type { ApplicationStatus } from './enums';
import { newTopic } from './learning';
import { newTerm } from './terms';
import type {
  Application,
  Assessment,
  Discipline,
  Exercise,
  Gap,
  Lesson,
  Mistake,
  NewEntity,
  Project,
  Task,
  Term,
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
  /** Exercícios da trilha; `topicKeys` são os tópicos usados. */
  exercises: {
    trackKey: string;
    topicKeys: string[];
    data: Omit<NewEntity<Exercise>, 'trackId' | 'topicIds'>;
  }[];
  /** Tarefas; `topicKey` liga a tarefa a um tópico do exemplo. */
  tasks: { topicKey?: string; data: Omit<NewEntity<Task>, 'topicId'> }[];
  mistakes: {
    trackKey?: string;
    topicKey?: string;
    data: Omit<NewEntity<Mistake>, 'trackId' | 'topicId'>;
  }[];
  gaps: { trackKey?: string; data: Omit<NewEntity<Gap>, 'trackId' | 'topicId'> }[];
  /**
   * Termos do glossário; `trackKey` põe o termo numa trilha (sem ela, geral), `topicKeys` e
   * `relatedKeys` ligam a tópicos e a outros termos.
   */
  terms: {
    key: string;
    trackKey?: string;
    topicKeys?: string[];
    relatedKeys?: string[];
    data: NewEntity<Term>;
  }[];
  disciplines: { key: string; data: NewEntity<Discipline> }[];
  /** Avaliações e trabalhos; `disciplineKey` liga à disciplina do exemplo. */
  assessments: { disciplineKey: string; data: Omit<NewEntity<Assessment>, 'disciplineId'> }[];
  /** Projetos; os do GitHub são de mentira (nada é buscado na internet). */
  projects: NewEntity<Project>[];
}

const demo = { isDemo: true } as const;

export function buildDemoPlan(today: string, now: Date): DemoPlan {
  const day = (offset: number) => addDaysToLocalDate(today, offset);
  /** Instante ao meio-dia de um dia relativo a hoje. */
  const noon = (offset: number) => new Date(`${day(offset)}T12:00:00`).toISOString();
  /**
   * Candidatura com histórico de status em dias reais:
   * `history` são pares [status, dias em relação a hoje].
   */
  const app = (
    fields: Omit<NewApplicationFields, 'workModel'> & Partial<NewApplicationFields>,
    history?: [ApplicationStatus, number][],
  ) => {
    const base = newApplication({ workModel: 'remote', ...fields }, now);
    return {
      ...base,
      ...(history
        ? { statusHistory: history.map(([status, at]) => ({ status, at: noon(at) })) }
        : {}),
      ...demo,
    };
  };
  const doneTask = (title: string, offset: number, category: Task['category'] = 'study') => ({
    data: {
      title,
      category,
      status: 'done' as const,
      dueDate: day(offset),
      completedAt: noon(offset),
      tags: [],
      recurrence: 'none' as const,
      ...demo,
    },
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
        jobDescription: demoJob(['Java ou Node.js', 'SQL', 'Git'], ['Docker', 'Testes com JUnit']),
      }),
      app(
        {
          company: 'Atlas Sistemas',
          role: 'Desenvolvedor Java Júnior',
          source: 'gupy',
          type: 'junior',
          workModel: 'hybrid',
          location: 'São Paulo, SP',
          status: 'applied',
          appliedDate: day(-3),
          jobDescription: demoJob(
            ['Java', 'Spring Boot', 'SQL', 'APIs REST', 'Git'],
            ['Docker', 'AWS', 'Scrum'],
          ),
        },
        [['applied', -3]],
      ),
      app(
        {
          company: 'Vértice Software',
          role: 'Dev Node.js Júnior',
          source: 'programathor',
          type: 'junior',
          status: 'interview',
          appliedDate: day(-8),
          deadlineDate: day(2),
          deadlineTime: '10:00',
          notes: 'Teste técnico: API REST com testes. Entregar até a data do prazo.',
          jobDescription: demoJob(
            ['Node.js', 'TypeScript', 'APIs REST', 'PostgreSQL', 'Git'],
            ['Docker', 'AWS', 'Jest'],
          ),
        },
        [
          ['applied', -8],
          ['interview', -4],
        ],
      ),
      app(
        {
          company: 'Orbe Pagamentos',
          role: 'Estágio em Back-end',
          source: 'nube',
          type: 'internship',
          status: 'applied',
          appliedDate: today,
        },
        [['applied', 0]],
      ),
      app(
        {
          company: 'Lumen Saúde Digital',
          role: 'Desenvolvedor Full Stack Júnior',
          source: 'indeed',
          type: 'junior',
          workModel: 'onsite',
          location: 'Campinas, SP',
          status: 'closed',
          appliedDate: day(-20),
          closeReason: 'more_experience',
        },
        [
          ['applied', -20],
          ['closed', -10],
        ],
      ),
      app(
        {
          company: 'Cobalto Tech',
          role: 'Desenvolvedor Back-end Júnior',
          source: 'linkedin',
          type: 'junior',
          status: 'applied',
          appliedDate: day(-16),
        },
        [['applied', -16]],
      ),
      app(
        {
          company: 'Ponte Digital',
          role: 'Estágio em Desenvolvimento',
          source: 'gupy',
          type: 'internship',
          status: 'interview',
          appliedDate: day(-25),
          notes: 'Fiz a entrevista com o RH; falta a técnica.',
          processEmail: 'vagas@pontedigital.example',
          contacts: [
            {
              id: 'contato-1',
              name: 'Carla Mendes',
              role: 'hr',
              email: 'carla.mendes@pontedigital.example',
              note: 'Responde rápido pelo e-mail.',
            },
          ],
          phases: [
            { id: 'fase-1', name: 'Candidatura enviada', status: 'done', date: day(-25) },
            {
              id: 'fase-2',
              name: 'Entrevista com RH',
              status: 'approved',
              date: day(-14),
              time: '14:00',
              contactId: 'contato-1',
              feedback: 'Gostaram do projeto de API; seguir para a técnica.',
            },
            {
              id: 'fase-3',
              name: 'Entrevista técnica',
              status: 'scheduled',
              date: day(3),
              time: '15:00',
              interviewerName: 'Rafael Lima',
              notes: 'Revisar SQL (JOIN e GROUP BY) e testes com Jest.',
            },
            { id: 'fase-4', name: 'Proposta', status: 'pending' },
          ],
        },
        [
          ['applied', -25],
          ['interview', -14],
        ],
      ),
      app(
        {
          company: 'Rede Sul Varejo',
          role: 'Programador Java Júnior',
          source: 'linkedin',
          type: 'junior',
          status: 'closed',
          appliedDate: day(-30),
          closeReason: 'no_response',
        },
        [
          ['applied', -30],
          ['closed', -5],
        ],
      ),
      app(
        {
          company: 'Faro Analytics',
          role: 'Dev Júnior (Node.js)',
          source: 'gupy',
          type: 'junior',
          status: 'closed',
          appliedDate: day(-22),
          closeReason: 'rejected',
        },
        [
          ['applied', -22],
          ['interview', -15],
          ['closed', -9],
        ],
      ),
      app(
        {
          company: 'Kora Bank',
          role: 'Estágio em Engenharia de Software',
          source: 'linkedin',
          type: 'internship',
          status: 'closed',
          appliedDate: day(-12),
          closeReason: 'more_experience',
        },
        [
          ['applied', -12],
          ['closed', -6],
        ],
      ),
      app(
        {
          company: 'Trilho Mobilidade',
          role: 'Desenvolvedor Java Júnior',
          source: 'indeed',
          type: 'junior',
          status: 'applied',
          appliedDate: day(-2),
        },
        [['applied', -2]],
      ),
      app(
        {
          company: 'Nexo Educação',
          role: 'Estágio Back-end',
          source: 'linkedin',
          type: 'internship',
          status: 'applied',
          appliedDate: day(-1),
        },
        [['applied', -1]],
      ),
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
        lastReviewedAt: noon(-6),
      }),
      topic('ifelse', 'java', 1, 'if / else e operadores', {
        status: 'practicing',
        guess: 'Igual ao JS, mas a condição tem que ser boolean.',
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
        lastReviewedAt: noon(-2),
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
        lastReviewedAt: noon(-1),
      }),
      topic('groupby', 'sql', 2, 'GROUP BY e agregações'),
      topic('props', 'react', 0, 'Componentes e props', {
        status: 'studying',
        guess: 'Funções que devolvem HTML e recebem parâmetros.',
      }),
      topic('state', 'react', 1, 'useState'),
    ],

    exercises: [
      {
        trackKey: 'java',
        topicKeys: ['types'],
        data: {
          number: 1,
          title: 'Soma de dois chars',
          difficulty: 'easy',
          statement:
            'Declare um int, um double, um char e um boolean e imprima a soma de dois chars.',
          solution: "char a = 'A';\nchar b = 'B';\nSystem.out.println(a + b); // 131, não \"AB\"",
          solvedBy: 'alone',
          ...demo,
        },
      },
      {
        trackKey: 'java',
        topicKeys: ['ifelse'],
        data: {
          number: 2,
          title: 'Aprovado, recuperação ou reprovado',
          difficulty: 'easy',
          statement: 'Leia uma nota e mostre "aprovado", "recuperação" ou "reprovado".',
          solution:
            'if (nota >= 7) {\n    System.out.println("aprovado");\n} else if (nota >= 5) {\n    System.out.println("recuperação");\n} else {\n    System.out.println("reprovado");\n}',
          ...demo,
        },
      },
      {
        trackKey: 'java',
        topicKeys: ['loops', 'types'],
        data: {
          number: 3,
          title: 'Somar um array com for-each',
          difficulty: 'medium',
          statement: 'Some todos os números de um array de inteiros usando for-each.',
          solution: 'int soma = 0;\nfor (int n : numeros) {\n    soma += n;\n}',
          solvedBy: 'alone',
          ...demo,
        },
      },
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
      doneTask('Estudar: variáveis e tipos', -24),
      doneTask('Exercícios de if / else', -19, 'exercise'),
      doneTask('Montar o currículo para vagas Java', -17, 'application'),
      doneTask('Estudar: SELECT e WHERE', -13),
      doneTask('Exercícios de SELECT', -11, 'exercise'),
      doneTask('Criar repositório do projeto de API', -8, 'project'),
      doneTask('Estudar: JOIN', -5),
      doneTask('Exercícios de JOIN', -4, 'exercise'),
      doneTask('Revisar anotações de String', -2, 'review'),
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
        trackKey: 'java',
        topicKey: 'strings',
        data: {
          title: 'Comparei charAt com aspas duplas',
          cause: 'charAt devolve char; "a" é String, então a comparação nem compila.',
          fix: "Usar aspas simples: texto.charAt(0) == 'a'.",
          date: day(-2),
          ...demo,
        },
      },
      {
        trackKey: 'java',
        topicKey: 'strings',
        data: {
          title: 'split(".") devolveu array vazio',
          cause: 'split recebe expressão regular; o ponto casa com qualquer caractere.',
          fix: 'Escapar o ponto: split("\\\\.").',
          date: day(-3),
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

    terms: [
      {
        key: 'idempotency',
        data: {
          ...newTerm('Idempotência', {
            area: 'Backend',
            meaning:
              'Repetir a mesma operação várias vezes dá o mesmo resultado que fazer uma vez só.',
            purpose:
              'Deixa seguro tentar de novo quando a rede falha: o pedido repetido não cria nada em dobro.',
            example:
              'PUT /pedidos/42 { "status": "pago" }\n// mandar duas vezes deixa o pedido igual',
            seenAt: 'Pergunta de entrevista sobre APIs REST',
          }),
          reviewDue: day(0),
          releasedAt: noon(-1),
          ...demo,
        },
      },
      {
        key: 'race',
        relatedKeys: ['forupdate'],
        data: {
          ...newTerm('Race condition', {
            area: 'Backend',
            meaning:
              'Duas execuções ao mesmo tempo mexem no mesmo dado e o resultado depende de quem chega primeiro.',
            purpose: 'Entender o problema ajuda a escolher trava, transação ou fila para evitar.',
            seenAt: 'Baixa de estoque duplicada num sistema de exemplo',
          }),
          reviewStep: 1,
          reviewDue: day(-1),
          releasedAt: noon(-5),
          ...demo,
        },
      },
      {
        key: 'forupdate',
        trackKey: 'sql',
        topicKeys: ['select'],
        data: {
          ...newTerm('SELECT FOR UPDATE', {
            area: 'Banco de dados',
            meaning: 'SELECT que trava as linhas lidas até o fim da transação.',
            example: 'BEGIN;\nSELECT saldo FROM contas WHERE id = 1 FOR UPDATE;\nCOMMIT;',
          }),
          ...demo,
        },
      },
      {
        key: 'mvc',
        data: {
          ...newTerm('Model-View-Controller', {
            acronym: 'MVC',
            area: 'Arquitetura',
            meaning: 'Separa o código em Model (dados), View (tela) e Controller (entrada).',
            purpose: 'Cada parte muda sem quebrar as outras.',
          }),
          knownAt: noon(-3),
          ...demo,
        },
      },
      { key: 'kanban', data: { ...newTerm('Kanban', { area: 'Metodologia' }), ...demo } },
    ],

    disciplines: [
      {
        key: 'ed',
        data: {
          name: 'Estrutura de Dados',
          code: '100200',
          block: 'A',
          phase: 'Fase de exemplo',
          startDate: day(-60),
          endDate: day(-14),
          status: 'extended',
          ...demo,
        },
      },
      {
        key: 'es',
        data: {
          name: 'Engenharia de Software',
          code: '100300',
          block: 'B',
          phase: 'Fase de exemplo',
          startDate: day(-30),
          endDate: day(30),
          status: 'in_progress',
          lessons: [
            demoLesson('Processos de software', [100, 100, 100, 100]),
            demoLesson('Requisitos', [100, 100, 60, 0]),
            demoLesson('Modelagem com UML', [0, 0, 0, 0]),
            demoLesson('Testes e qualidade', [0, 0, 0, 0]),
          ],
          ...demo,
        },
      },
      {
        key: 'bd',
        data: {
          name: 'Banco de Dados',
          code: '100100',
          phase: 'Fase anterior',
          status: 'done',
          finalGrade: 92,
          ...demo,
        },
      },
      {
        key: 'redes',
        data: { name: 'Redes de Computadores', code: '100400', status: 'upcoming', ...demo },
      },
    ],

    assessments: [
      {
        disciplineKey: 'ed',
        data: {
          kind: 'exam',
          type: 'apol',
          title: 'APOL 1',
          call: 'regular',
          weight: 15,
          opensDate: day(-60),
          closesDate: day(-20),
          submittedDate: day(-25),
          grade: 90,
          ...demo,
        },
      },
      {
        disciplineKey: 'ed',
        data: {
          kind: 'exam',
          type: 'apol',
          title: 'APOL 2',
          call: 'regular',
          weight: 15,
          opensDate: day(-40),
          closesDate: day(-20),
          submittedDate: day(-21),
          grade: 80,
          ...demo,
        },
      },
      {
        disciplineKey: 'ed',
        data: {
          kind: 'exam',
          type: 'objective',
          title: 'Prova Objetiva',
          call: 'regular',
          weight: 30,
          attempts: 3,
          opensDate: day(-19),
          closesDate: day(2),
          closesTime: '22:00',
          modality: 'online',
          ...demo,
        },
      },
      {
        disciplineKey: 'ed',
        data: {
          kind: 'exam',
          type: 'objective',
          title: 'Prova Objetiva (2ª chamada)',
          call: 'second_call',
          weight: 30,
          opensDate: day(5),
          closesDate: day(19),
          hasCost: true,
          ...demo,
        },
      },
      {
        disciplineKey: 'ed',
        data: {
          kind: 'exam',
          type: 'final_exam',
          title: 'Exame',
          call: 'final_exam',
          weight: 100,
          opensDate: day(26),
          closesDate: day(38),
          ...demo,
        },
      },
      {
        disciplineKey: 'ed',
        data: {
          kind: 'assignment',
          type: 'practical',
          title: 'Trabalho Prático 1',
          opensDate: day(-50),
          closesDate: day(-18),
          submittedDate: day(-19),
          grade: 100,
          ...demo,
        },
      },
      {
        disciplineKey: 'es',
        data: {
          kind: 'exam',
          type: 'apol',
          title: 'APOL 1',
          call: 'regular',
          weight: 15,
          opensDate: day(-10),
          closesDate: day(6),
          ...demo,
        },
      },
      {
        disciplineKey: 'es',
        data: {
          kind: 'assignment',
          type: 'project',
          title: 'Trabalho em grupo: documento de requisitos',
          opensDate: day(-5),
          closesDate: day(25),
          ...demo,
        },
      },
    ],

    projects: [
      demoRepoProject(today, now, {
        repoId: 9_000_001,
        name: 'api-de-tarefas',
        status: 'active',
        description: 'API REST de tarefas com autenticação JWT e PostgreSQL.',
        language: 'TypeScript',
        topics: ['nodejs', 'express', 'postgresql'],
        stars: 3,
        forks: 1,
        license: 'MIT',
        languages: { TypeScript: 48_200, JavaScript: 3_100, PLpgSQL: 2_400, Dockerfile: 600 },
        messages: [
          'feat: paginação na listagem de tarefas',
          'test: casos de erro do login',
          'fix: token expirado devolvia 500',
          'refactor: separa o repositório de tarefas',
          'chore: atualiza dependências',
        ],
        lastPush: -1,
        activeDays: 120,
        notes: 'Próximo passo: paginação na listagem e testes de integração.',
      }),
      demoRepoProject(today, now, {
        repoId: 9_000_002,
        name: 'calculadora-java',
        status: 'active',
        description: 'Calculadora de linha de comando para praticar Java.',
        language: 'Java',
        topics: ['java'],
        stars: 0,
        languages: { Java: 12_800 },
        messages: [
          'feat: operação de potência',
          'fix: divisão por zero',
          'docs: como compilar e rodar',
        ],
        lastPush: -15,
        activeDays: 45,
      }),
      demoRepoProject(today, now, {
        repoId: 9_000_003,
        name: 'portfolio',
        status: 'paused',
        description: 'Site pessoal com os projetos e o currículo.',
        language: 'HTML',
        topics: [],
        stars: 1,
        license: 'MIT',
        languages: { HTML: 9_400, CSS: 6_100, JavaScript: 1_900 },
        messages: ['style: modo escuro', 'feat: seção de projetos'],
        lastPush: -60,
        activeDays: 30,
      }),
      {
        name: 'App de controle de estudos',
        status: 'idea',
        description: 'Ideia: app para o celular com cronômetro de estudo por trilha.',
        stack: ['React Native'],
        ...demo,
      },
    ],
  };
}

/** Descrição de vaga de exemplo, com Requisitos e Desejável (para o ranking do Início). */
function demoJob(required: string[], desirable: string[]): string {
  return [
    'Vaga de exemplo do Painel de Carreira.',
    '',
    'Requisitos:',
    ...required.map((item) => `- ${item}`),
    '',
    'Desejável:',
    ...desirable.map((item) => `- ${item}`),
  ].join('\n');
}

/** Projeto de exemplo ligado a um repositório de mentira, com commits espalhados. */
function demoRepoProject(
  today: string,
  now: Date,
  fields: {
    repoId: number;
    name: string;
    status: Project['status'];
    description: string;
    language: string;
    topics: string[];
    stars: number;
    forks?: number;
    license?: string;
    languages: Record<string, number>;
    /** Mensagens dos últimos commits, do mais novo ao mais antigo. */
    messages: string[];
    /** Dias em relação a hoje do último push. */
    lastPush: number;
    /** Por quantos dias antes do último push houve commits. */
    activeDays: number;
    notes?: string;
  },
): NewEntity<Project> {
  const pushedDay = addDaysToLocalDate(today, fields.lastPush);
  const pushedAt = new Date(`${pushedDay}T18:00:00`).toISOString();
  const commitDays: Record<string, number> = {};
  for (let i = 0; i < fields.activeDays; i++) {
    // Padrão fixo, sem sorteio: alguns dias com mais commits, outros sem nenhum.
    const count = [2, 0, 1, 4, 0, 0, 3, 1, 0, 6, 0, 2][(i + fields.repoId) % 12] ?? 0;
    if (count > 0 || i === 0) commitDays[addDaysToLocalDate(pushedDay, -i)] = Math.max(count, 1);
  }
  const fullName = `exemplo-painel/${fields.name}`;
  // Um commit por dia com commit, do mais novo ao mais antigo; sha de mentira e fixo.
  const recentCommits = Object.keys(commitDays)
    .sort()
    .reverse()
    .slice(0, fields.messages.length)
    .map((day, i) => ({
      sha: ((fields.repoId * 2_654_435_761 + i * 2_246_822_519) >>> 0)
        .toString(16)
        .padStart(8, '0'),
      message: fields.messages[i] ?? 'commit',
      date: new Date(`${day}T${String(17 - i).padStart(2, '0')}:30:00`).toISOString(),
    }));
  return {
    name: fields.name,
    status: fields.status,
    description: fields.description,
    repoUrl: `https://github.com/${fullName}`,
    stack: [fields.language, ...fields.topics],
    notes: fields.notes,
    github: {
      repoId: fields.repoId,
      fullName,
      url: `https://github.com/${fullName}`,
      description: fields.description,
      language: fields.language,
      topics: fields.topics,
      stars: fields.stars,
      forks: fields.forks ?? 0,
      license: fields.license,
      languages: fields.languages,
      recentCommits,
      detailsVersion: DETAILS_VERSION,
      fork: false,
      archived: false,
      pushedAt,
      readme: `# ${fields.name}\n\n${fields.description}\n\n## Como rodar\n\n\`\`\`bash\nnpm install\nnpm run dev\n\`\`\`\n\nProjeto de exemplo do Painel de Carreira.`,
      commitDays,
      detailsFor: pushedAt,
      syncedAt: now.toISOString(),
    },
    ...demo,
  };
}

/** Aula de exemplo com o progresso de rota, videoaula, leitura e aula prática. */
function demoLesson(title: string, progress: [number, number, number, number]): Lesson {
  const kinds = ['route', 'video', 'reading', 'practice'] as const;
  return {
    id: crypto.randomUUID(),
    title,
    items: kinds.map((kind, i) => ({ id: crypto.randomUUID(), kind, progress: progress[i] ?? 0 })),
  };
}
