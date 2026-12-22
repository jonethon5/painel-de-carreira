/**
 * Valores fixos do domínio. Os valores salvos são identificadores estáveis
 * (em inglês); os rótulos em pt-BR ficam só na interface.
 */

export const APPLICATION_SOURCES = [
  'linkedin',
  'indeed',
  'nube',
  'programathor',
  'gupy',
  'referral',
  'other',
] as const;
export type ApplicationSource = (typeof APPLICATION_SOURCES)[number];
export const APPLICATION_SOURCE_LABELS: Record<ApplicationSource, string> = {
  linkedin: 'LinkedIn',
  indeed: 'Indeed',
  nube: 'Nube',
  programathor: 'ProgramaThor',
  gupy: 'Gupy',
  referral: 'Indicação',
  other: 'Outra',
};

export const APPLICATION_TYPES = ['internship', 'junior', 'other'] as const;
export type ApplicationType = (typeof APPLICATION_TYPES)[number];
export const APPLICATION_TYPE_LABELS: Record<ApplicationType, string> = {
  internship: 'Estágio',
  junior: 'Júnior',
  other: 'Outro',
};

export const WORK_MODELS = ['onsite', 'hybrid', 'remote'] as const;
export type WorkModel = (typeof WORK_MODELS)[number];
export const WORK_MODEL_LABELS: Record<WorkModel, string> = {
  onsite: 'Presencial',
  hybrid: 'Híbrido',
  remote: 'Remoto',
};

export const APPLICATION_STATUSES = ['to_apply', 'applied', 'interview', 'closed'] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  to_apply: 'A aplicar',
  applied: 'Aplicada',
  interview: 'Teste/Entrevista',
  closed: 'Encerrada',
};

export const CLOSE_REASONS = [
  'graduation_required',
  'bachelor_required',
  'more_experience',
  'position_closed',
  'no_response',
  'rejected',
  'gave_up',
  'other',
] as const;
export type CloseReason = (typeof CLOSE_REASONS)[number];
export const CLOSE_REASON_LABELS: Record<CloseReason, string> = {
  graduation_required: 'Formatura exigida',
  bachelor_required: 'Exige bacharelado',
  more_experience: 'Exige experiência maior',
  position_closed: 'Vaga encerrada',
  no_response: 'Sem resposta',
  rejected: 'Recusado',
  gave_up: 'Desisti',
  other: 'Outro',
};

export const TASK_CATEGORIES = [
  'study',
  'exercise',
  'review',
  'project',
  'application',
  'other',
] as const;
export type TaskCategory = (typeof TASK_CATEGORIES)[number];
export const TASK_CATEGORY_LABELS: Record<TaskCategory, string> = {
  study: 'Estudo',
  exercise: 'Exercício',
  review: 'Revisão',
  project: 'Projeto',
  application: 'Candidatura',
  other: 'Outro',
};

export const TASK_STATUSES = ['todo', 'doing', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'A fazer',
  doing: 'Fazendo',
  done: 'Feito',
};

export const RECURRENCES = ['none', 'daily', 'weekly'] as const;
export type Recurrence = (typeof RECURRENCES)[number];
export const RECURRENCE_LABELS: Record<Recurrence, string> = {
  none: 'Não repete',
  daily: 'Todo dia',
  weekly: 'Toda semana',
};

export const TOPIC_STATUSES = ['not_started', 'studying', 'practicing', 'mastered'] as const;
export type TopicStatus = (typeof TOPIC_STATUSES)[number];
export const TOPIC_STATUS_LABELS: Record<TopicStatus, string> = {
  not_started: 'Não iniciado',
  studying: 'Estudando',
  practicing: 'Praticando',
  mastered: 'Dominado',
};

/** Tipos de fonte, na ordem da lista. "ai" e "video" vêm de registros antigos. */
export const LINK_KINDS = [
  'youtube',
  'chatgpt',
  'gemini',
  'claude',
  'docs',
  'article',
  'course',
  'ai',
  'video',
  'other',
] as const;
export type LinkKind = (typeof LINK_KINDS)[number];
export const LINK_KIND_LABELS: Record<LinkKind, string> = {
  youtube: 'YouTube',
  chatgpt: 'ChatGPT',
  gemini: 'Gemini',
  claude: 'Claude',
  docs: 'Documentação',
  article: 'Artigo',
  course: 'Curso',
  ai: 'Outra IA',
  video: 'Outro vídeo',
  other: 'Outro',
};

export const TRACK_COLORS = [
  'blue',
  'purple',
  'green',
  'yellow',
  'orange',
  'pink',
  'red',
  'gray',
] as const;
export type TrackColor = (typeof TRACK_COLORS)[number];
export const TRACK_COLOR_LABELS: Record<TrackColor, string> = {
  blue: 'Azul',
  purple: 'Roxo',
  green: 'Verde',
  yellow: 'Amarelo',
  orange: 'Laranja',
  pink: 'Rosa',
  red: 'Vermelho',
  gray: 'Cinza',
};

// ---------- Faculdade ----------

/** Situação da disciplina, nos mesmos termos do AVA. */
export const DISCIPLINE_STATUSES = ['in_progress', 'extended', 'upcoming', 'done'] as const;
export type DisciplineStatus = (typeof DISCIPLINE_STATUSES)[number];
export const DISCIPLINE_STATUS_LABELS: Record<DisciplineStatus, string> = {
  in_progress: 'Em andamento',
  extended: 'Prazo estendido',
  upcoming: 'Pendente ou futura',
  done: 'Concluída',
};

export const DISCIPLINE_BLOCKS = ['A', 'B', 'C'] as const;
export type DisciplineBlock = (typeof DISCIPLINE_BLOCKS)[number];

/** Avaliação (prova) ou trabalho. */
export const ASSESSMENT_KINDS = ['exam', 'assignment'] as const;
export type AssessmentKind = (typeof ASSESSMENT_KINDS)[number];

export const EXAM_TYPES = [
  'apol',
  'objective',
  'discursive',
  'final_exam',
  'recovery',
  'other_exam',
] as const;
export const ASSIGNMENT_TYPES = ['practical', 'project', 'other_assignment'] as const;
export const ASSESSMENT_TYPES = [...EXAM_TYPES, ...ASSIGNMENT_TYPES] as const;
export type AssessmentType = (typeof ASSESSMENT_TYPES)[number];
export const ASSESSMENT_TYPE_LABELS: Record<AssessmentType, string> = {
  apol: 'APOL Objetiva',
  objective: 'Prova Objetiva',
  discursive: 'Prova Discursiva',
  final_exam: 'Exame',
  recovery: 'Recuperação',
  other_exam: 'Outra avaliação',
  practical: 'Atividade prática',
  project: 'Trabalho',
  other_assignment: 'Outro trabalho',
};

/** Chamada da avaliação. Fora a regular, as outras só valem se você precisar ou pedir. */
export const ASSESSMENT_CALLS = ['regular', 'second_call', 'final_exam', 'recovery'] as const;
export type AssessmentCall = (typeof ASSESSMENT_CALLS)[number];
export const ASSESSMENT_CALL_LABELS: Record<AssessmentCall, string> = {
  regular: 'Regular',
  second_call: '2ª chamada / Substitutiva',
  final_exam: 'Exame',
  recovery: 'Recuperação',
};

/** Itens de uma aula no AVA. */
export const LESSON_ITEM_KINDS = ['route', 'video', 'reading', 'practice', 'other'] as const;
export type LessonItemKind = (typeof LESSON_ITEM_KINDS)[number];
export const LESSON_ITEM_LABELS: Record<LessonItemKind, string> = {
  route: 'Rota de aprendizagem',
  video: 'Videoaula',
  reading: 'Leitura',
  practice: 'Aula prática',
  other: 'Outro material',
};

export const MODALITIES = ['online', 'onsite'] as const;
export type Modality = (typeof MODALITIES)[number];
export const MODALITY_LABELS: Record<Modality, string> = {
  online: 'Online (AVA)',
  onsite: 'Presencial (polo)',
};

/** Dificuldade de um exercício. */
export const EXERCISE_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type ExerciseDifficulty = (typeof EXERCISE_DIFFICULTIES)[number];

export const EXERCISE_DIFFICULTY_LABELS: Record<ExerciseDifficulty, string> = {
  easy: 'Fácil',
  medium: 'Média',
  hard: 'Difícil',
};

/** Nota de uma revisão, como no Anki. */
export const REVIEW_GRADES = ['again', 'hard', 'good', 'easy'] as const;
export type ReviewGrade = (typeof REVIEW_GRADES)[number];

export const REVIEW_GRADE_LABELS: Record<ReviewGrade, string> = {
  again: 'Errei',
  hard: 'Difícil',
  good: 'Bom',
  easy: 'Fácil',
};

/** Como o exercício foi resolvido. */
export const SOLVED_BY = ['alone', 'help'] as const;
export type SolvedBy = (typeof SOLVED_BY)[number];

export const SOLVED_BY_LABELS: Record<SolvedBy, string> = {
  alone: 'Resolvi sozinho',
  help: 'Resolvi com ajuda',
};

/** Papel de um contato da vaga. */
export const CONTACT_ROLES = ['recruiter', 'interviewer', 'manager', 'hr', 'other'] as const;
export type ContactRole = (typeof CONTACT_ROLES)[number];
export const CONTACT_ROLE_LABELS: Record<ContactRole, string> = {
  recruiter: 'Recrutador(a)',
  interviewer: 'Entrevistador(a)',
  manager: 'Gestor(a)',
  hr: 'RH',
  other: 'Outro',
};

/** Situação de uma fase do processo seletivo. */
export const PHASE_STATUSES = [
  'pending',
  'scheduled',
  'done',
  'waiting',
  'approved',
  'rejected',
] as const;
export type PhaseStatus = (typeof PHASE_STATUSES)[number];
export const PHASE_STATUS_LABELS: Record<PhaseStatus, string> = {
  pending: 'Pendente',
  scheduled: 'Agendada',
  done: 'Feita',
  waiting: 'Aguardando retorno',
  approved: 'Aprovado',
  rejected: 'Reprovado',
};

/** Situação de um projeto pessoal. */
export const PROJECT_STATUSES = ['active', 'idea', 'paused', 'done'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: 'Em andamento',
  idea: 'Ideia',
  paused: 'Pausado',
  done: 'Finalizado',
};
