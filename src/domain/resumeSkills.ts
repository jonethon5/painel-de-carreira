/**
 * Catálogo de tecnologias e competências para o Currículo × vaga.
 * Cada item junta os sinônimos (Node/NodeJS/Node.js, Postgres/PostgreSQL...) e agrupa o que é
 * da mesma família (SQS, RabbitMQ e Kafka viram "Mensageria"). Os padrões valem sobre o texto
 * normalizado: minúsculas e sem acento.
 */

export interface SkillDefinition {
  name: string;
  patterns: string[];
  /** No currículo, outros itens também contam por este (PostgreSQL conta como SQL). */
  impliedBy?: string[];
  /**
   * Só vale nota cheia se a linha tiver um destes padrões; senão é "indireto" (0,5).
   * Ex.: "API de IA (Gemini)" não é o mesmo que usar IA para programar.
   */
  fullCredit?: string[];
  /** Idioma: avaliado pelo nível declarado, em qualquer seção (normalmente Idiomas). */
  language?: boolean;
  /**
   * Em Experiência ou Projetos, também valem como uso (nota 1,0) mesmo sem o termo.
   * Ex.: "integração por API com OAuth e webhooks" mostra APIs REST na prática.
   */
  contextEvidence?: string[];
}

export const SKILLS: SkillDefinition[] = [
  { name: 'Java', patterns: ['java'] },
  { name: 'Spring', patterns: ['spring boot', 'springboot', 'spring framework', 'spring'] },
  { name: 'Hibernate/JPA', patterns: ['hibernate', 'jpa'] },
  { name: 'Maven/Gradle', patterns: ['maven', 'gradle'] },
  { name: 'JUnit', patterns: ['junit', 'mockito'] },
  { name: 'Kotlin', patterns: ['kotlin'] },
  // "js" e "ts" soltos, mas não o final de Node.js, React.js, Next.js.
  { name: 'JavaScript', patterns: ['javascript', '(?<!\\.)js', 'ecmascript', 'es6'] },
  { name: 'TypeScript', patterns: ['typescript', '(?<!\\.)ts'] },
  { name: 'Node.js', patterns: ['node\\.?js', 'node'] },
  { name: 'Express', patterns: ['express\\.?js', 'express'] },
  { name: 'NestJS', patterns: ['nest\\.?js'] },
  { name: 'Jest', patterns: ['jest', 'vitest'] },
  { name: 'React', patterns: ['react\\.?js', 'react'] },
  { name: 'Next.js', patterns: ['next\\.?js'] },
  { name: 'Angular', patterns: ['angular'] },
  { name: 'Vue', patterns: ['vue\\.?js', 'vue'] },
  { name: 'HTML', patterns: ['html5?'] },
  { name: 'CSS', patterns: ['css3?', 'sass', 'scss', 'tailwind'] },
  { name: 'Python', patterns: ['python'] },
  { name: 'C#', patterns: ['c#', 'csharp'] },
  { name: '.NET', patterns: ['\\.net', 'dotnet', 'asp\\.net'] },
  { name: 'PHP', patterns: ['php', 'laravel'] },
  { name: 'Go', patterns: ['golang'] },
  {
    name: 'SQL',
    patterns: ['sql', 'sql server', 'oracle', 'sqlite', 'bancos? de dados relaciona(?:l|is)'],
    impliedBy: ['PostgreSQL', 'MySQL'],
  },
  { name: 'PostgreSQL', patterns: ['postgresql', 'postgres'] },
  { name: 'MySQL', patterns: ['mysql', 'mariadb'] },
  { name: 'NoSQL', patterns: ['nosql'], impliedBy: ['MongoDB', 'Redis'] },
  { name: 'MongoDB', patterns: ['mongodb', 'mongo'] },
  { name: 'Redis', patterns: ['redis'] },
  {
    name: 'Banco de dados',
    patterns: ['bancos? de dados', 'databases?', 'modelagem de dados'],
    impliedBy: ['SQL', 'PostgreSQL', 'MySQL', 'MongoDB'],
  },
  {
    name: 'APIs REST',
    patterns: ['rest', 'restful', 'apis? rest(?:ful)?'],
    contextEvidence: [
      'apis?',
      'webhooks?',
      'oauth2?',
      'endpoints?',
      'express(?:\\.?js)?',
      'integracao (?:via|por|com) apis?',
    ],
  },
  { name: 'GraphQL', patterns: ['graphql'] },
  { name: 'Swagger/OpenAPI', patterns: ['swagger', 'openapi'] },
  { name: 'JWT/OAuth', patterns: ['jwt', 'oauth2?'] },
  {
    name: 'Microsserviços',
    patterns: ['microsservicos?', 'microservicos?', 'micro-servicos?', 'microservices?'],
  },
  {
    name: 'Mensageria',
    patterns: [
      'mensageria',
      'kafka',
      'rabbitmq',
      'sqs',
      'sns',
      'filas?',
      'message (?:queue|broker)s?',
    ],
  },
  { name: 'Docker', patterns: ['docker', 'docker-compose', 'containers?', 'conteineres'] },
  { name: 'Kubernetes', patterns: ['kubernetes', 'k8s'] },
  {
    name: 'AWS',
    patterns: ['aws', 'amazon web services', 'aws lambda', 'dynamodb', 's3', 'ec2', 'cloudwatch'],
  },
  { name: 'Azure', patterns: ['azure'] },
  { name: 'Google Cloud', patterns: ['gcp', 'google cloud'] },
  { name: 'Terraform', patterns: ['terraform'] },
  {
    name: 'CI/CD',
    patterns: [
      'ci ?/ ?cd',
      'integracao continua',
      'entrega continua',
      'deploy continuo',
      'continuous integration',
      'github actions',
      'gitlab ci',
      'jenkins',
      'pipelines?',
    ],
  },
  { name: 'Git', patterns: ['git', 'github', 'gitlab', 'bitbucket', 'versionamento'] },
  { name: 'Linux', patterns: ['linux', 'bash', 'shell'] },
  {
    name: 'Testes automatizados',
    patterns: [
      'testes? (?:unitarios?|automatizados?|de unidade|de integracao)',
      'unit tests?',
      'unit testing',
      'automated tests?',
    ],
    impliedBy: ['JUnit', 'Jest', 'TDD'],
  },
  { name: 'TDD', patterns: ['tdd', 'test driven development'] },
  { name: 'Clean Code', patterns: ['clean code', 'codigo limpo'] },
  { name: 'SOLID', patterns: ['solid'] },
  { name: 'Design Patterns', patterns: ['design patterns?', 'padroes de projeto'] },
  {
    name: 'Arquitetura',
    patterns: ['clean architecture', 'arquitetura limpa', 'arquitetura hexagonal', 'ddd', 'mvc'],
  },
  {
    name: 'Orientação a objetos',
    patterns: ['orientacao a objetos?', 'orientada a objetos', 'poo', 'oop', 'object oriented'],
  },
  {
    name: 'Estruturas de dados',
    patterns: ['estruturas? de dados', 'data structures?', 'algoritmos', 'algorithms'],
  },
  { name: 'Lógica de programação', patterns: ['logica de programacao'] },
  {
    name: 'Métodos ágeis',
    patterns: ['scrum', 'kanban', 'agil', 'ageis', 'agile', 'metodologias? ageis?', 'sprints?'],
  },
  {
    name: 'IA no desenvolvimento',
    patterns: [
      'ia',
      'inteligencia artificial',
      'ia generativa',
      'genai',
      'generative ai',
      'llms?',
      'copilot',
      'github copilot',
      'cursor',
      'claude',
      'claude code',
      'chatgpt',
      'gpt',
      'gemini',
      'openai',
      'codeium',
      'tabnine',
    ],
    fullCredit: [
      'copilot',
      'cursor',
      'claude',
      'chatgpt',
      'codeium',
      'tabnine',
      'ia (?:no|para|em|durante) (?:o )?(?:desenvolvimento|programar|programacao|codigo|dia a dia)',
      'ferramentas? de ia',
      'assistentes? de (?:codigo|ia|programacao)',
    ],
  },
  { name: 'Inglês', patterns: ['ingles', 'english'], language: true },
  { name: 'Espanhol', patterns: ['espanhol', 'spanish'], language: true },
  { name: 'Excel', patterns: ['excel'] },
  { name: 'Power BI', patterns: ['power ?bi'] },
];

/** Minúsculas, sem acentos e com espaços simples. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[ \t\u00a0]+/g, ' ');
}

const wordRegex = (patterns: string[]) =>
  new RegExp(`(?<![a-z0-9])(?:${patterns.join('|')})(?![a-z0-9#+])`, 'u');

export interface CompiledSkill {
  name: string;
  regex: RegExp;
  /** Regex de quem conta por este item no currículo (o próprio e os que o implicam). */
  resumeRegexes: RegExp[];
  fullCredit?: RegExp;
  language: boolean;
  contextRegex?: RegExp;
}

const byName = new Map(SKILLS.map((s) => [s.name, s]));

export const COMPILED_SKILLS: CompiledSkill[] = SKILLS.map((skill) => {
  const regex = wordRegex(skill.patterns);
  const implied = (skill.impliedBy ?? [])
    .map((name) => byName.get(name))
    .filter((s): s is SkillDefinition => Boolean(s))
    .map((s) => wordRegex(s.patterns));
  return {
    name: skill.name,
    regex,
    resumeRegexes: [regex, ...implied],
    fullCredit: skill.fullCredit ? wordRegex(skill.fullCredit) : undefined,
    language: skill.language ?? false,
    contextRegex: skill.contextEvidence ? wordRegex(skill.contextEvidence) : undefined,
  };
});

/** Tecnologias e competências conhecidas que aparecem no texto, na ordem do catálogo. */
export function findSkills(text: string): string[] {
  const normalized = normalizeText(text);
  return COMPILED_SKILLS.filter((s) => s.regex.test(normalized)).map((s) => s.name);
}
