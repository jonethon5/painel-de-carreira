import { z } from 'zod';
import {
  APPLICATION_SOURCES,
  APPLICATION_STATUSES,
  APPLICATION_TYPES,
  ASSESSMENT_CALLS,
  ASSESSMENT_KINDS,
  ASSESSMENT_TYPES,
  CLOSE_REASONS,
  CONTACT_ROLES,
  DISCIPLINE_BLOCKS,
  DISCIPLINE_STATUSES,
  EXERCISE_DIFFICULTIES,
  LESSON_ITEM_KINDS,
  LINK_KINDS,
  MODALITIES,
  PHASE_STATUSES,
  PROJECT_STATUSES,
  RECURRENCES,
  REVIEW_GRADES,
  SOLVED_BY,
  TASK_CATEGORIES,
  TASK_STATUSES,
  TOPIC_STATUSES,
  TRACK_COLORS,
  WORK_MODELS,
} from './enums';

/** Dia no calendário local, sem hora: `2026-12-19`. */
export const localDateSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'Data inválida');

/** Hora local: `14:30`. */
export const localTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida');

/** Instante absoluto em ISO 8601 (UTC), usado em createdAt, updatedAt etc. */
export const instantSchema = z.iso.datetime({ offset: true });

const optionalText = (max: number) => z.string().trim().max(max).optional();

/** Campos que todo registro tem. `deletedAt` marca exclusão (lápide) para mesclar e sincronizar. */
export const baseEntitySchema = z.object({
  id: z.string().min(1).max(100),
  createdAt: instantSchema,
  updatedAt: instantSchema,
  deletedAt: instantSchema.optional(),
  /** Registro criado pelo botão de dados de demonstração. */
  isDemo: z.boolean().optional(),
});

export const statusChangeSchema = z.object({
  status: z.enum(APPLICATION_STATUSES),
  at: instantSchema,
});

const optionalEmail = z.email({ message: 'E-mail inválido' }).max(254).optional();
const optionalLink = z
  .url({ protocol: /^https?$/, message: 'Link inválido' })
  .max(2000)
  .optional();

/** Pessoa ligada à vaga (fica só no aparelho e no backup). */
export const contactSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Informe o nome').max(120),
  role: z.enum(CONTACT_ROLES),
  email: optionalEmail,
  phone: optionalText(40),
  linkedin: optionalText(300),
  note: optionalText(500),
});

/** Uma fase do processo seletivo (triagem, teste, entrevista…), na ordem da lista. */
export const phaseSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Dê um nome para a fase').max(80),
  status: z.enum(PHASE_STATUSES),
  /** Data e hora marcadas (entrevista, dinâmica…). */
  date: localDateSchema.optional(),
  time: localTimeSchema.optional(),
  /** Prazo para fazer (teste on-line, redação…). */
  deadlineDate: localDateSchema.optional(),
  deadlineTime: localTimeSchema.optional(),
  /** Link do teste ou da sala de reunião. */
  link: optionalLink,
  /** Quem entrevista: um contato da vaga ou nome e e-mail digitados. */
  contactId: z.string().min(1).optional(),
  interviewerName: optionalText(120),
  interviewerEmail: optionalEmail,
  notes: optionalText(2000),
  feedback: optionalText(2000),
});

export const applicationFieldsSchema = z.object({
  company: z.string().trim().min(1, 'Informe a empresa').max(120),
  role: z.string().trim().min(1, 'Informe a vaga').max(160),
  url: z
    .url({ protocol: /^https?$/, message: 'Link inválido' })
    .max(2000)
    .optional(),
  source: z.enum(APPLICATION_SOURCES),
  type: z.enum(APPLICATION_TYPES),
  workModel: z.enum(WORK_MODELS),
  location: optionalText(120),
  status: z.enum(APPLICATION_STATUSES),
  appliedDate: localDateSchema.optional(),
  deadlineDate: localDateSchema.optional(),
  deadlineTime: localTimeSchema.optional(),
  salaryExpectation: optionalText(120),
  referral: optionalText(120),
  closeReason: z.enum(CLOSE_REASONS).optional(),
  notes: optionalText(5000),
  jobDescription: optionalText(20000),
  /** Versão do currículo usada nesta candidatura. */
  resumeId: z.string().min(1).optional(),
  /** Endereço de onde vêm as mensagens da empresa ou da plataforma. */
  processEmail: optionalEmail,
  contacts: z.array(contactSchema).max(50).default([]),
  phases: z.array(phaseSchema).max(30).default([]),
});

export const applicationSchema = baseEntitySchema.extend({
  ...applicationFieldsSchema.shape,
  /** Última vez que você cobrou retorno; conta como movimento da candidatura. */
  lastFollowUpAt: instantSchema.optional(),
  statusHistory: z.array(statusChangeSchema).max(200),
});

export const taskFieldsSchema = z.object({
  title: z.string().trim().min(1, 'Informe o título').max(200),
  description: optionalText(5000),
  category: z.enum(TASK_CATEGORIES),
  status: z.enum(TASK_STATUSES),
  dueDate: localDateSchema.optional(),
  dueTime: localTimeSchema.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
  completedAt: instantSchema.optional(),
  recurrence: z.enum(RECURRENCES),
  /** Tarefa original quando esta é uma revisão criada por "Revisar depois". */
  reviewOf: z.string().min(1).optional(),
  /** Próxima ocorrência já gerada (evita duplicar ao concluir de novo). */
  nextOccurrenceId: z.string().min(1).optional(),
  /** Tópico de estudo ligado a esta tarefa. */
  topicId: z.string().min(1).optional(),
});

export const taskSchema = baseEntitySchema.extend(taskFieldsSchema.shape);

/** Trilha de estudo: uma linguagem ou tecnologia (Java, SQL, Spring…). */
export const trackFieldsSchema = z.object({
  name: z.string().trim().min(1, 'Dê um nome para a trilha').max(60),
  description: optionalText(500),
  color: z.enum(TRACK_COLORS),
  /** Linguagem que você já sabe, usada nas comparações (ex.: JavaScript / Node). */
  compareWith: optionalText(60),
  /** Ícone da trilha (imagem enviada, reduzida para PNG pequeno). */
  icon: z
    .string()
    .max(200_000)
    .regex(/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/, 'Imagem inválida')
    .optional(),
});

export const trackSchema = baseEntitySchema.extend({
  ...trackFieldsSchema.shape,
  order: z.number().int().min(0),
});

export const studyLinkSchema = z.object({
  id: z.string().min(1).max(100),
  kind: z.enum(LINK_KINDS),
  /** Nome da conversa, do vídeo, do curso… */
  label: z.string().trim().min(1, 'Dê um nome para a fonte').max(200),
  url: z
    .url({ protocol: /^https?$/, message: 'Link inválido' })
    .max(2000)
    .optional(),
  /** Texto colado da fonte (trecho da conversa, resumo do vídeo…). Registros antigos não têm. */
  text: optionalText(50000),
});

/** Quantas fontes um tópico ou termo guarda (sem limite pequeno). */
export const MAX_STUDY_LINKS = 200;

export const reviewQuestionSchema = z.object({
  id: z.string().min(1).max(100),
  question: z.string().trim().min(1, 'Escreva a pergunta').max(500),
  /** Resposta escrita por você, escondida na revisão. */
  answer: optionalText(3000),
});

/** Quantos exercícios um tópico guarda. */
export const MAX_TOPIC_EXERCISES = 100;

/**
 * Exercício do tópico. Registros antigos guardam o primeiro nos campos do próprio tópico
 * (exercise, attempt, solvedAlone); ele passa para a lista na primeira edição.
 */
export const topicExerciseSchema = z.object({
  id: z.string().min(1).max(100),
  title: optionalText(160),
  difficulty: z.enum(EXERCISE_DIFFICULTIES).optional(),
  statement: optionalText(10000),
  attempt: optionalText(20000),
  solvedAlone: z.boolean(),
  /** Resolveu, mas com ajuda (dica, IA, resposta). */
  solvedWithHelp: z.boolean().optional(),
  /** O que aprendeu ou errou neste exercício. */
  notes: optionalText(5000),
  createdAt: instantSchema.optional(),
  updatedAt: instantSchema.optional(),
});

/** Etapas da revisão espaçada: dias até a próxima revisão. */
export const REVIEW_STEPS = [1, 3, 7, 21, 45, 90] as const;

/** Quantas revisões o histórico do tópico guarda (as mais antigas saem). */
export const MAX_REVIEW_LOG = 500;

/** Uma revisão feita: quando, a nota e para quando ficou a próxima. */
export const reviewLogEntrySchema = z.object({
  at: instantSchema,
  grade: z.enum(REVIEW_GRADES),
  /** Dias até a próxima revisão. */
  days: z.number().int().min(1).max(3650),
  due: localDateSchema,
  /** Data em que estava marcada antes desta revisão (para saber o atraso do dia). */
  from: localDateSchema.optional(),
});

/** Um tópico de estudo, preenchido no ciclo: palpite → exercício → explicação → revisões. */
export const topicSchema = baseEntitySchema.extend({
  trackId: z.string().min(1),
  title: z.string().trim().min(1, 'Dê um nome para o tópico').max(160),
  order: z.number().int().min(0),
  status: z.enum(TOPIC_STATUSES),
  /** Antes de estudar: o que você acha que é. */
  guess: optionalText(1000),
  exercise: optionalText(5000),
  attempt: optionalText(20000),
  solvedAlone: z.boolean(),
  /** Mais exercícios, em cenários diferentes. Registros antigos não têm. */
  exercises: z.array(topicExerciseSchema).max(MAX_TOPIC_EXERCISES).optional(),
  /** Com as suas palavras, sem olhar. */
  explanation: optionalText(5000),
  explainedAlone: z.boolean(),
  oneLiner: optionalText(300),
  whenToUse: optionalText(1000),
  example: optionalText(20000),
  compareExample: optionalText(20000),
  usedAt: optionalText(2000),
  notes: optionalText(5000),
  /**
   * Legado: a "Resposta do Claude" antiga. Agora vira uma fonte do tipo Claude em "Onde
   * estudei" (ver topicSources.ts); fica aqui só para ler dados e backups antigos.
   */
  reference: optionalText(30000),
  links: z.array(studyLinkSchema).max(MAX_STUDY_LINKS),
  questions: z.array(reviewQuestionSchema).max(30),
  /** Próxima etapa da revisão espaçada (índice em REVIEW_STEPS; no fim, manutenção). */
  reviewStep: z.number().int().min(0).max(REVIEW_STEPS.length),
  reviewDue: localDateSchema.optional(),
  lastReviewedAt: instantSchema.optional(),
  /** Histórico das revisões (data e nota). Registros antigos não têm. */
  reviewLog: z.array(reviewLogEntrySchema).max(MAX_REVIEW_LOG).optional(),
  masteredAt: instantSchema.optional(),
});

/** Quantos tópicos um exercício pode usar. */
export const MAX_EXERCISE_TOPICS = 30;

/**
 * Exercício da trilha, numerado (d01, d02…) e ligado aos tópicos que usou.
 * Só o título e a dificuldade são pedidos ao criar.
 */
export const exerciseFieldsSchema = z.object({
  title: z.string().trim().min(1, 'Dê um título').max(160),
  difficulty: z.enum(EXERCISE_DIFFICULTIES).optional(),
  statement: optionalText(10000),
  /** Minha solução (código). */
  solution: optionalText(20000),
  solvedBy: z.enum(SOLVED_BY).optional(),
  notes: optionalText(5000),
  /** Tópicos usados; o primeiro é o de origem. */
  topicIds: z.array(z.string().min(1).max(100)).max(MAX_EXERCISE_TOPICS),
});

export const exerciseSchema = baseEntitySchema.extend({
  ...exerciseFieldsSchema.shape,
  trackId: z.string().min(1),
  /** Número na trilha: 1 vira "d01". */
  number: z.number().int().min(1).max(9999),
});

/** Quantos termos, tópicos e exercícios um termo pode ligar. */
export const MAX_TERM_LINKS = 50;

const idListSchema = z.array(z.string().min(1).max(100)).max(MAX_TERM_LINKS);

/**
 * Termo do glossário (trigger, MVC, idempotência…). Só o nome é pedido ao criar.
 * Não tem trilha nem exercício próprio: liga-se a tópicos e exercícios se quiser.
 */
export const termFieldsSchema = z.object({
  name: z.string().trim().min(1, 'Dê um nome para o termo').max(120),
  /** Trilha da linguagem (ex.: "Interface" em Java). Sem trilha: termo geral. */
  trackId: z.string().min(1).optional(),
  acronym: optionalText(40),
  area: optionalText(40),
  /** O que é, com as suas palavras. */
  meaning: optionalText(5000),
  /** Para que serve: o problema que resolve. */
  purpose: optionalText(5000),
  example: optionalText(20000),
  /** Onde usou ou viu (trabalho, vaga, entrevista). */
  seenAt: optionalText(300),
  /** Ligação vale nos dois sentidos: basta estar num dos dois termos. */
  relatedTermIds: idListSchema,
  topicIds: idListSchema,
  exerciseIds: idListSchema,
  links: z.array(studyLinkSchema).max(MAX_STUDY_LINKS),
  /** "Confirmado em": para termos que mudam com a versão da ferramenta. */
  checkedAt: localDateSchema.optional(),
});

export const termSchema = baseEntitySchema.extend({
  ...termFieldsSchema.shape,
  /** "Já sei": fica fora da fila de revisões. */
  knownAt: instantSchema.optional(),
  /** Quando saiu de pendente e entrou na revisão. */
  releasedAt: instantSchema.optional(),
  /** Liberado pelo botão (não conta no limite de novos por dia). */
  releasedManually: z.boolean().optional(),
  reviewStep: z.number().int().min(0).max(REVIEW_STEPS.length),
  /** Sem data: pendente (ainda não liberado) ou pausado. */
  reviewDue: localDateSchema.optional(),
  lastReviewedAt: instantSchema.optional(),
  reviewLog: z.array(reviewLogEntrySchema).max(MAX_REVIEW_LOG).optional(),
});

/** Usuário do GitHub: letras, números e hífens, até 39 caracteres. */
export const githubUserSchema = z
  .string()
  .trim()
  .regex(/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i, 'Usuário do GitHub inválido');

/** Até quantos caracteres do README ficam guardados. */
export const MAX_README_CHARS = 100_000;

/** Quantos commits recentes e quantas linguagens ficam guardados por repositório. */
export const MAX_RECENT_COMMITS = 10;
export const MAX_REPO_LANGUAGES = 12;

/** Um commit recente: só a primeira linha da mensagem. */
export const githubCommitSchema = z.object({
  sha: z.string().regex(/^[0-9a-f]{7,40}$/i),
  message: z.string().trim().min(1).max(200),
  date: instantSchema,
});

/**
 * O que veio do GitHub para um projeto, guardado no aparelho para ler sem internet.
 * Só é atualizado pelo botão "Atualizar do GitHub" (ou ao abrir Projetos, se estiver velho).
 */
export const githubSnapshotSchema = z.object({
  /** Id numérico do repositório: continua o mesmo se ele for renomeado. */
  repoId: z.number().int().positive(),
  fullName: z.string().trim().min(3).max(200),
  url: z.url({ protocol: /^https$/ }).max(2000),
  description: optionalText(1000),
  language: optionalText(60),
  topics: z.array(z.string().trim().min(1).max(60)).max(30),
  stars: z.number().int().min(0),
  homepage: optionalText(2000),
  fork: z.boolean(),
  archived: z.boolean(),
  /** Último push no repositório (qualquer branch). */
  pushedAt: instantSchema.optional(),
  /** Quando o repositório foi criado no GitHub. */
  repoCreatedAt: instantSchema.optional(),
  readme: optionalText(MAX_README_CHARS),
  /** Commits por dia (data local), no último ano. */
  commitDays: z.record(localDateSchema, z.number().int().min(1).max(10_000)),
  /** O push que gerou o README e os commits guardados (para não buscar de novo à toa). */
  detailsFor: instantSchema.optional(),
  /** Versão dos detalhes guardados: sobe quando o painel passa a guardar algo novo. */
  detailsVersion: z.number().int().min(1).optional(),
  forks: z.number().int().min(0).optional(),
  /** Licença (ex.: "MIT"). */
  license: optionalText(60),
  /** Bytes de código por linguagem, como o GitHub conta. */
  languages: z
    .record(z.string().trim().min(1).max(60), z.number().int().min(0))
    .refine((value) => Object.keys(value).length <= MAX_REPO_LANGUAGES, 'Linguagens demais')
    .optional(),
  /** Os commits mais recentes, do mais novo ao mais antigo. */
  recentCommits: z.array(githubCommitSchema).max(MAX_RECENT_COMMITS).optional(),
  syncedAt: instantSchema,
});

/** Projeto pessoal (portfólio). Pode estar ligado a um repositório do GitHub. */
export const projectFieldsSchema = z.object({
  name: z.string().trim().min(1, 'Dê um nome para o projeto').max(120),
  status: z.enum(PROJECT_STATUSES),
  description: optionalText(2000),
  /** Link do repositório (github.com/usuario/repo). */
  repoUrl: optionalLink,
  siteUrl: optionalLink,
  /** Tecnologias usadas (Node.js, PostgreSQL…). */
  stack: z.array(z.string().trim().min(1).max(40)).max(30),
  /** Anotações e próximos passos. */
  notes: optionalText(20000),
  /** "Mexi hoje": conta como atividade, para projetos sem repositório ou sem push. */
  workedOn: localDateSchema.optional(),
});

export const projectSchema = baseEntitySchema.extend({
  ...projectFieldsSchema.shape,
  github: githubSnapshotSchema.optional(),
});

/** Diário de erros: um erro real e a causa. */
export const mistakeFieldsSchema = z.object({
  title: z.string().trim().min(1, 'Descreva o erro').max(200),
  cause: optionalText(2000),
  fix: optionalText(2000),
  code: optionalText(5000),
  date: localDateSchema,
  trackId: z.string().min(1).optional(),
  topicId: z.string().min(1).optional(),
});

export const mistakeSchema = baseEntitySchema.extend(mistakeFieldsSchema.shape);

/** Lacuna: algo que você usa mas não sabe explicar. */
export const gapFieldsSchema = z.object({
  title: z.string().trim().min(1, 'Descreva a lacuna').max(200),
  context: optionalText(1000),
  trackId: z.string().min(1).optional(),
  /** Tópico criado para estudar esta lacuna. */
  topicId: z.string().min(1).optional(),
  resolvedAt: instantSchema.optional(),
});

export const gapSchema = baseEntitySchema.extend(gapFieldsSchema.shape);

/** Nota de 0 a 100. */
const gradeSchema = z
  .number({ error: 'Digite um número' })
  .min(0, 'A nota vai de 0 a 100')
  .max(100, 'A nota vai de 0 a 100');

/** Disciplina do curso. */
export const disciplineFieldsSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome da disciplina').max(160),
  /** Código no AVA (ex.: 953071). */
  code: optionalText(30),
  /** Unidade temática de aprendizagem. */
  uta: optionalText(120),
  block: z.enum(DISCIPLINE_BLOCKS).optional(),
  /** Fase do curso (ex.: Fase II 2026). */
  phase: optionalText(60),
  startDate: localDateSchema.optional(),
  endDate: localDateSchema.optional(),
  status: z.enum(DISCIPLINE_STATUSES),
  /** Nota final, para as concluídas (0 a 100). */
  finalGrade: gradeSchema.optional(),
  /** Link da disciplina no AVA. */
  url: z
    .url({ protocol: /^https?$/, message: 'Link inválido' })
    .max(2000)
    .optional(),
  notes: optionalText(5000),
});

/** Item de uma aula (videoaula, leitura…) e quanto você já fez dele. */
export const lessonItemSchema = z.object({
  id: z.string().min(1).max(100),
  kind: z.enum(LESSON_ITEM_KINDS),
  progress: z.number().int().min(0).max(100),
});

/** Aula da disciplina, na ordem do AVA. */
export const lessonSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().trim().min(1, 'Dê um nome para a aula').max(160),
  items: z.array(lessonItemSchema).max(10),
});

export const disciplineSchema = baseEntitySchema.extend({
  ...disciplineFieldsSchema.shape,
  /** Aulas com o progresso de cada item. Registros antigos não têm. */
  lessons: z.array(lessonSchema).max(40).optional(),
});

/** Avaliação (prova) ou trabalho de uma disciplina. */
export const assessmentFieldsSchema = z.object({
  disciplineId: z.string().min(1),
  kind: z.enum(ASSESSMENT_KINDS),
  type: z.enum(ASSESSMENT_TYPES),
  title: z.string().trim().min(1, 'Informe o título').max(160),
  /** Só para avaliações. */
  call: z.enum(ASSESSMENT_CALLS).optional(),
  /** Peso na nota da disciplina, em %. */
  weight: z
    .number({ error: 'Digite um número' })
    .min(0, 'Mínimo 0%')
    .max(100, 'Máximo 100%')
    .optional(),
  opensDate: localDateSchema.optional(),
  opensTime: localTimeSchema.optional(),
  closesDate: localDateSchema.optional(),
  closesTime: localTimeSchema.optional(),
  attempts: z
    .number({ error: 'Digite um número' })
    .int('Use um número inteiro')
    .min(1, 'Mínimo 1')
    .max(20, 'Máximo 20')
    .optional(),
  /** Dia em que você entregou ou fez. */
  submittedDate: localDateSchema.optional(),
  grade: gradeSchema.optional(),
  /** Exige solicitação e pagamento (2ª chamada, recuperação). */
  hasCost: z.boolean().optional(),
  modality: z.enum(MODALITIES).optional(),
  /** Para chamadas que não são a regular: você decidiu fazer esta. */
  willTake: z.boolean().optional(),
  notes: optionalText(5000),
});

export const assessmentSchema = baseEntitySchema.extend(assessmentFieldsSchema.shape);

/** Dados do curso, mostrados no topo da aba Faculdade. */
export const collegeSchema = z.object({
  institution: optionalText(120),
  course: optionalText(160),
  phase: optionalText(60),
  /** Média mínima para passar direto (padrão 70), usada no simulador. */
  passingGrade: gradeSchema.optional(),
});

/** Tipos de arquivo aceitos para currículo. */
export const RESUME_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'application/vnd.oasis.opendocument.text',
  'text/plain',
] as const;

/** Tamanho máximo de cada arquivo de currículo (5 MB). */
export const RESUME_MAX_BYTES = 5 * 1024 * 1024;

/** Uma versão do currículo (os bytes do arquivo ficam guardados à parte). */
const atsGroupIdSchema = z.enum(['A', 'B', 'C', 'D', 'E']);

/** Último resultado do scanner de ATS de um currículo (sem e-mail nem telefone). */
export const atsResultSchema = z.object({
  scannedAt: instantSchema,
  pontuacao: z.number().int().min(0).max(100),
  grupos: z
    .array(z.object({ id: atsGroupIdSchema, nota: z.number().min(0).max(25), peso: z.number() }))
    .max(5),
  criterios: z
    .array(
      z.object({
        grupo: atsGroupIdSchema,
        criterio: z.string().max(120),
        nota: z.number().min(0).max(25),
        peso: z.number().min(0).max(25),
        problema: z.string().max(1000).nullable(),
        correcao: z.string().max(1000).nullable(),
      }),
    )
    .max(40),
  correcoesRapidas: z
    .array(z.object({ texto: z.string().max(1000), ganho: z.number().min(0).max(25) }))
    .max(5),
});

export const resumeSchema = baseEntitySchema.extend({
  name: z.string().trim().min(1, 'Dê um nome para esta versão').max(120),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(RESUME_MIME_TYPES),
  size: z.number().int().min(1).max(RESUME_MAX_BYTES),
  notes: optionalText(2000),
  /** Texto colado do currículo, para comparar com as vagas. */
  text: optionalText(20000),
  /** Último resultado do scanner de ATS. */
  ats: atsResultSchema.optional(),
});

/** Arquivo de currículo dentro do backup, em base64. */
export const resumeFileBackupSchema = z.object({
  id: z.string().min(1),
  dataBase64: z.string().max(Math.ceil((RESUME_MAX_BYTES * 4) / 3) + 8),
});

/** Tamanho máximo de cada material em PDF (20 MB). */
export const MATERIAL_MAX_BYTES = 20 * 1024 * 1024;

/** Material de estudo em PDF de uma trilha ou de um tópico (os bytes ficam à parte). */
export const materialSchema = baseEntitySchema.extend({
  trackId: z.string().min(1),
  /** Sem tópico: material da trilha toda. */
  topicId: z.string().min(1).optional(),
  name: z.string().trim().min(1, 'Dê um nome para o material').max(160),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.literal('application/pdf'),
  size: z.number().int().min(1).max(MATERIAL_MAX_BYTES),
});

/** Arquivo de material dentro do backup, em base64. */
export const materialFileBackupSchema = z.object({
  id: z.string().min(1),
  dataBase64: z.string().max(Math.ceil((MATERIAL_MAX_BYTES * 4) / 3) + 8),
});

export const pinSchema = z.object({
  hash: z.string().min(1),
  salt: z.string().min(1),
  iterations: z.number().int().min(1),
});

/** Limites diários do estudo, para as revisões não acumularem. */
export const studyLimitsSchema = z.object({
  /** Termos novos liberados por dia (0 = só pelo botão). */
  newTermsPerDay: z.number().int().min(0).max(100),
  termReviewsPerDay: z.number().int().min(1).max(200),
  topicReviewsPerDay: z.number().int().min(1).max(200),
});

export const settingsSchema = z.object({
  dailyGoal: z.number().int().min(1).max(100),
  /** Minutos antes do prazo para os lembretes do .ics. */
  icsReminders: z.array(z.number().int().min(0).max(20160)).max(5),
  updatedAt: instantSchema,
  college: collegeSchema.optional(),
  /** Sem valor: os padrões (5 novos, 5 revisões de termos e 5 de tópicos por dia). */
  studyLimits: studyLimitsSchema.optional(),
  /** Áreas dos termos. Sem valor: a lista inicial. */
  termAreas: z.array(z.string().trim().min(1).max(40)).max(60).optional(),
  /** Usuário do GitHub cujos repositórios públicos viram projetos. */
  githubUser: githubUserSchema.optional(),
  /** Repositórios que você não quer como projeto (nome completo, em minúsculas). */
  githubIgnored: z.array(z.string().trim().min(3).max(200)).max(500).optional(),
  /** Projeto em andamento sem atividade há esses dias: alerta. Sem valor: 10. */
  projectStaleDays: z.number().int().min(1).max(365).optional(),
  /** Específico do aparelho: última busca no GitHub. Não vai no backup. */
  githubSyncedAt: instantSchema.optional(),
  /** Específico do aparelho: não vai no backup. */
  lastBackupAt: instantSchema.optional(),
  /** Específico do aparelho: não vai no backup. */
  pin: pinSchema.optional(),
  /** Específico do aparelho: avisos do navegador ligados. Não vai no backup. */
  notifications: z.boolean().optional(),
});

/** Configurações que viajam no backup (sem PIN e sem data do último backup). */
export const backupSettingsSchema = settingsSchema.pick({
  dailyGoal: true,
  icsReminders: true,
  college: true,
  studyLimits: true,
  termAreas: true,
  githubUser: true,
  githubIgnored: true,
  projectStaleDays: true,
  updatedAt: true,
});

export const BACKUP_SCHEMA_VERSION = 1;

export const backupSchema = z.object({
  schemaVersion: z.literal(BACKUP_SCHEMA_VERSION),
  exportedAt: instantSchema,
  app: z.literal('painel-de-carreira').optional(),
  applications: z.array(applicationSchema),
  tasks: z.array(taskSchema),
  resumes: z.array(resumeSchema).default([]),
  resumeFiles: z.array(resumeFileBackupSchema).default([]),
  tracks: z.array(trackSchema).default([]),
  topics: z.array(topicSchema).default([]),
  /** Backups antigos não têm: os exercícios ficavam dentro dos tópicos. */
  exercises: z.array(exerciseSchema).default([]),
  /** Backups antigos não têm termos. */
  terms: z.array(termSchema).default([]),
  /** Backups antigos não têm projetos. */
  projects: z.array(projectSchema).default([]),
  materials: z.array(materialSchema).default([]),
  materialFiles: z.array(materialFileBackupSchema).default([]),
  mistakes: z.array(mistakeSchema).default([]),
  gaps: z.array(gapSchema).default([]),
  disciplines: z.array(disciplineSchema).default([]),
  assessments: z.array(assessmentSchema).default([]),
  settings: backupSettingsSchema,
});
