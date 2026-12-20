/**
 * Currículo × vaga: compara o texto do anúncio com o texto do currículo, tudo no aparelho.
 * Procura tecnologias e competências conhecidas (com apelidos) e os termos que mais se repetem
 * na vaga. Não usa IA nem envia nada.
 */

interface SkillDefinition {
  name: string;
  /** Padrões sobre o texto normalizado (minúsculas, sem acento). */
  patterns: string[];
}

const SKILLS: SkillDefinition[] = [
  { name: 'Java', patterns: ['java'] },
  { name: 'Spring', patterns: ['spring boot', 'springboot', 'spring framework', 'spring'] },
  { name: 'Spring Security', patterns: ['spring security'] },
  { name: 'Hibernate/JPA', patterns: ['hibernate', 'jpa'] },
  { name: 'Maven', patterns: ['maven'] },
  { name: 'Gradle', patterns: ['gradle'] },
  { name: 'JUnit', patterns: ['junit', 'mockito'] },
  { name: 'Kotlin', patterns: ['kotlin'] },
  { name: 'JavaScript', patterns: ['javascript', 'js', 'ecmascript', 'es6'] },
  { name: 'TypeScript', patterns: ['typescript'] },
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
    patterns: [
      'sql',
      'postgresql',
      'postgres',
      'mysql',
      'sql server',
      'oracle',
      'sqlite',
      'mariadb',
    ],
  },
  { name: 'PostgreSQL', patterns: ['postgresql', 'postgres'] },
  { name: 'MySQL', patterns: ['mysql', 'mariadb'] },
  { name: 'NoSQL', patterns: ['nosql'] },
  { name: 'MongoDB', patterns: ['mongodb', 'mongo'] },
  { name: 'Redis', patterns: ['redis'] },
  { name: 'Banco de dados', patterns: ['bancos? de dados', 'databases?', 'modelagem de dados'] },
  { name: 'APIs REST', patterns: ['rest', 'restful', 'apis? rest'] },
  { name: 'GraphQL', patterns: ['graphql'] },
  { name: 'Swagger/OpenAPI', patterns: ['swagger', 'openapi'] },
  { name: 'JWT/OAuth', patterns: ['jwt', 'oauth2?'] },
  {
    name: 'Microsserviços',
    patterns: ['microsservicos?', 'microservicos?', 'micro-servicos?', 'microservices?'],
  },
  { name: 'Mensageria', patterns: ['mensageria', 'kafka', 'rabbitmq', 'sqs', 'filas?'] },
  { name: 'Kafka', patterns: ['kafka'] },
  { name: 'RabbitMQ', patterns: ['rabbitmq'] },
  { name: 'Docker', patterns: ['docker', 'containers?', 'conteineres'] },
  { name: 'Kubernetes', patterns: ['kubernetes', 'k8s'] },
  { name: 'AWS', patterns: ['aws', 'amazon web services'] },
  { name: 'Azure', patterns: ['azure'] },
  { name: 'Google Cloud', patterns: ['gcp', 'google cloud'] },
  { name: 'Terraform', patterns: ['terraform'] },
  {
    name: 'CI/CD',
    patterns: [
      'ci ?/ ?cd',
      'integracao continua',
      'entrega continua',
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
      'junit',
      'jest',
      'vitest',
      'mockito',
      'tdd',
    ],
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
  { name: 'Métodos ágeis', patterns: ['scrum', 'kanban', 'agil', 'ageis', 'agile'] },
  { name: 'Inglês', patterns: ['ingles', 'english'] },
  { name: 'Excel', patterns: ['excel'] },
  { name: 'Power BI', patterns: ['power ?bi'] },
];

/** Palavras comuns que não dizem nada sobre a vaga. Já normalizadas, com 4 letras ou mais. */
const STOPWORDS = new Set(
  `para pelo pela pelos pelas como mais menos sobre entre desde ate tambem quando onde
  cada todo toda todos todas muito muita muitos muitas outro outra outros outras mesmo mesma
  esse essa esses essas este esta estes estas isso isto aqui seja sera serao sendo sido
  temos tera fazer faz feito voce voces nossa nosso nossas nossos sua seus suas dele dela
  deles delas qual quais queremos buscamos procuramos busca procura oferecemos oportunidade
  vaga vagas empresa empresas time times equipe equipes area areas trabalho trabalhar
  experiencia experiencias conhecimento conhecimentos conhecer desejavel desejaveis
  diferencial diferenciais requisito requisitos responsabilidade responsabilidades
  atividade atividades beneficio beneficios obrigatorio obrigatorios necessario
  necessarios principais principal pessoa pessoas profissional profissionais junior
  pleno senior estagio estagiario estagiaria nivel anos meses hora horas dias semana
  local remoto remota hibrido hibrida presencial salario contrato regime clt cnpj
  vale refeicao alimentacao transporte saude odontologico plano auxilio bonus ferias
  inclusao diversidade candidato candidata candidatos candidatas processo seletivo
  etapa etapas entrevista entrevistas atuar atuacao atuara apoio apoiar ajudar ajuda
  desenvolver desenvolvimento desenvolvedor desenvolvedora desenvolvedores criar criacao
  manter manutencao garantir participar participacao contribuir identificar utilizar
  utilizacao forma formas bem boas bons bom boa grande grandes novo nova novos novas
  ensino superior cursando completo formado formada graduacao curso cursos areas afins
  with that this from your will have they them their what which about into more such
  team work working experience knowledge skills skill strong ability good must able
  years year including other also like using based within across role roles company
  requirements responsibilities benefits plus nice would should could looking join`
    .split(/\s+/)
    .filter(Boolean),
);

/** Minúsculas, sem acentos e com espaços simples. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

const compiled = SKILLS.map((skill) => ({
  name: skill.name,
  regex: new RegExp(`(?<![a-z0-9])(?:${skill.patterns.join('|')})(?![a-z0-9#])`, 'u'),
}));

/** Tecnologias e competências conhecidas que aparecem no texto. */
export function findSkills(text: string): string[] {
  const normalized = normalizeText(text);
  return compiled.filter((s) => s.regex.test(normalized)).map((s) => s.name);
}

const WORD = /[a-z][a-z0-9+#.-]*[a-z0-9+#]/g;

/** Plural simples fora, para "microsservico" e "microsservicos" contarem igual. */
const stem = (word: string) => (word.length > 4 ? word.replace(/e?s$/, '') : word);

/** Termos que mais se repetem no texto (fora as palavras comuns e as tecnologias conhecidas). */
export function frequentTerms(text: string, limit = 10): { term: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const word of normalizeText(text).match(WORD) ?? []) {
    if (word.length < 4 || STOPWORDS.has(word)) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  const known = new Set(
    [...counts.keys()].filter((word) => compiled.some((s) => s.regex.test(word))),
  );
  return [...counts.entries()]
    .filter(([word, count]) => count >= 2 && !known.has(word))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([term, count]) => ({ term, count }));
}

export interface ResumeMatch {
  /** Tecnologias da vaga que estão no currículo. */
  matched: string[];
  /** Tecnologias da vaga que não aparecem no currículo. */
  missing: string[];
  /** De 0 a 100. Sem tecnologias conhecidas na vaga: null. */
  score: number | null;
  /** Termos que se repetem na vaga e se aparecem no currículo. */
  terms: { term: string; count: number; inResume: boolean }[];
}

export function resumeMatch(jobDescription: string, resumeText: string): ResumeMatch {
  const jobSkills = findSkills(jobDescription);
  const resumeSkills = new Set(findSkills(resumeText));
  const matched = jobSkills.filter((s) => resumeSkills.has(s));
  const missing = jobSkills.filter((s) => !resumeSkills.has(s));
  const resumeWords = new Set((normalizeText(resumeText).match(WORD) ?? []).map(stem));
  const terms = frequentTerms(jobDescription).map((t) => ({
    ...t,
    inResume: resumeWords.has(stem(t.term)),
  }));
  return {
    matched,
    missing,
    score: jobSkills.length === 0 ? null : Math.round((matched.length / jobSkills.length) * 100),
    terms,
  };
}

/** Versão do currículo que mais combina com a vaga, entre as que têm texto. */
export function bestResumeFor<T extends { id: string; text?: string }>(
  jobDescription: string,
  resumes: readonly T[],
): { resume: T; score: number } | undefined {
  let best: { resume: T; score: number } | undefined;
  for (const resume of resumes) {
    if (!resume.text?.trim()) continue;
    const { score } = resumeMatch(jobDescription, resume.text);
    if (score === null) return undefined;
    if (!best || score > best.score) best = { resume, score };
  }
  return best;
}

/** Tira e-mails e telefones antes de copiar o currículo para um pedido. */
export function redactContacts(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[e-mail]')
    .replace(/(?:\+?55[\s-]?)?\(?\d{2}\)?[\s-]?9?\d{4}[\s-]?\d{4}/g, '[telefone]');
}

/** Pedido para o Claude: ajustar o currículo à vaga sem inventar nada. */
export function resumeTailorPrompt(
  job: { company?: string; role?: string; jobDescription: string },
  resumeText: string,
  match: ResumeMatch,
): string {
  const target = [job.role?.trim(), job.company?.trim()].filter(Boolean).join(' na ');
  const lines = [
    `Quero ajustar meu currículo para esta vaga${target ? `: ${target}` : ''}.`,
    '',
    'Regras:',
    '- Não invente experiências, cursos, tecnologias nem números que não estão no meu currículo.',
    '- Use as palavras da vaga quando eu realmente tiver aquilo.',
    '- Mantenha em português e com no máximo uma página.',
  ];
  if (match.missing.length > 0) {
    lines.push(
      '',
      `Itens da vaga que não aparecem no meu currículo: ${match.missing.join(', ')}.`,
      'Para cada um, pergunte se eu tenho alguma experiência (projeto, curso, faculdade).',
      'Se eu não tiver, diga o que estudar primeiro e um projeto pequeno para mostrar.',
    );
  }
  lines.push(
    '',
    'Me devolva:',
    '1. Resumo profissional reescrito para a vaga (3 a 4 linhas).',
    '2. Onde encaixar as palavras-chave que eu já tenho.',
    '3. Os bullets de projetos e experiências reescritos (verbo de ação + o que fiz + resultado).',
    '4. O que tirar ou encurtar.',
    '5. Uma nota de 0 a 10 de aderência e o motivo.',
    '',
    'Descrição da vaga:',
    '```',
    job.jobDescription.trim(),
    '```',
    '',
    'Meu currículo:',
    '```',
    redactContacts(resumeText.trim()),
    '```',
  );
  return lines.join('\n');
}
