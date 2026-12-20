/**
 * Currículo × vaga, tudo no aparelho e sem IA.
 *
 * 1. A vaga é separada em Exigido, Desejável, Formação e Responsabilidades pelos títulos.
 * 2. Cada tecnologia pedida ganha nota no currículo: 1 se aparece ligada a experiência ou
 *    projeto, 0,5 se só está em competências (ou aparece de forma indireta), 0 se não aparece.
 * 3. Pesos: Exigido 60%, Desejável 25%, Formação 15%, redistribuídos quando falta um grupo.
 *
 * Nada é inventado: toda nota acima de zero tem um trecho do currículo como evidência.
 */
import { COMPILED_SKILLS, normalizeText, type CompiledSkill } from './resumeSkills';

export { findSkills, normalizeText } from './resumeSkills';

export type Score = 0 | 0.5 | 1;
export type MatchGroup = 'exigido' | 'desejavel';
export type MatchBand = 'baixa' | 'média' | 'alta' | 'muito alta';

export interface MatchItem {
  item: string;
  nota: Score;
  /** Trecho curto do currículo, ou null quando não aparece. */
  evidencia: string | null;
  grupo: MatchGroup;
  /** Com nota 0,5: o que falta para virar 1,0. */
  falta?: string;
}

export interface EducationMatch {
  nota: Score;
  evidencia: string | null;
  /** O que a vaga pede, em poucas palavras. */
  pedido: string;
}

export interface GroupScore {
  /** Média das notas do grupo, de 0 a 1. */
  nota: number;
  /** Peso usado depois da redistribuição, de 0 a 1. */
  peso: number;
}

export interface ResumeMatchReport {
  /** De 0 a 100. Sem nada para comparar na vaga: null. */
  percentual: number | null;
  faixa: MatchBand | null;
  exigidos: MatchItem[];
  desejaveis: MatchItem[];
  formacao: EducationMatch | null;
  /** Itens com nota 0, exigidos primeiro. */
  faltando: string[];
  /** Itens com nota 0,5 e o que falta para virar 1,0. */
  parciais: string[];
  /** Perguntas sobre o que você pode ter vivido. Nunca afirmam nada. */
  sugestoes: string[];
  grupos: { exigido?: GroupScore; desejavel?: GroupScore; formacao?: GroupScore };
  /** Tecnologias citadas só nas responsabilidades (não entram na nota). */
  responsabilidades: string[];
}

// ---------------------------------------------------------------------------
// Vaga: seções
// ---------------------------------------------------------------------------

type JobSection = 'exigido' | 'desejavel' | 'formacao' | 'responsabilidades' | 'outro' | 'intro';

const JOB_HEADINGS: [JobSection, RegExp][] = [
  [
    'desejavel',
    /^(?:requisitos |conhecimentos |habilidades )?(?:desejave(?:l|is)|diferencia(?:l|is)|sera um (?:diferencial|plus)|nice to have|bonus|pontos extras|plus|preferred|extras?|seria (?:legal|otimo))\b/,
  ],
  [
    'exigido',
    /^(?:requisitos|pre-?requisitos|qualificacoes|experiencia exigida|exigencias|obrigatorios?|o que (?:buscamos|esperamos|procuramos)|o que voce precisa|voce precisa ter|conhecimentos|habilidades|competencias|perfil|must have|requirements|required|requisitos tecnicos|e importante que voce tenha|para se candidatar|stack)\b/,
  ],
  ['formacao', /^(?:formacao|escolaridade|educacao|education|graduacao)\b/],
  [
    'responsabilidades',
    /^(?:responsabilidades|atividades|atribuicoes|principais atividades|o que voce (?:vai|ira) fazer|(?:no |seu )?dia a dia|desafios|responsibilities|what you(?:'| wi)ll do|sobre a vaga|descricao da vaga)\b/,
  ],
  [
    'outro',
    /^(?:beneficios|sobre (?:a empresa|nos|a gente|o time)|quem somos|local(?: de trabalho)?|salario|remuneracao|contratacao|modelo de (?:trabalho|contratacao)|etapas|processo seletivo|informacoes adicionais|regime|horario|diversidade|o que oferecemos)\b/,
  ],
];

const DESIRABLE_MARK =
  /\b(?:desejave(?:l|is)|diferencia(?:l|is)|nice to have|sera um plus|e um plus|(?:um )?plus\b|bonus)/;

interface JobLine {
  section: JobSection;
  text: string;
  /** O mesmo trecho como foi escrito (com acentos e maiúsculas), para mostrar. */
  original: string;
}

const HEADING_FILLER = new Set(
  `e qualificacoes obrigatorios obrigatorias tecnicos tecnicas necessarios necessarias academica
  minima minimos basicos profissional profissionais desejaveis adicionais exigidos exigidas se voce
  tivesse tiver do da de para a o vaga cargo sua seu time requisitos diferenciais esperamos
  buscamos`.split(/\s+/),
);

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;
const hasSkill = (text: string) => COMPILED_SKILLS.some((s) => s.regex.test(text));

/**
 * Linha que é título de seção: curta ("Requisitos e qualificações", "Diferenciais") ou
 * "Título: conteúdo" na mesma linha. Num item de lista ("- Desejável: AWS"), vale só para a
 * própria linha (`inline`).
 */
function headingOf(norm: string): { section: JobSection; rest: string; inline: boolean } | null {
  const bullet = /^\s*[-•*>|]/.test(norm);
  const clean = norm.replace(/^[\s\-•*#>|]+/, '').trim();
  for (const [section, regex] of JOB_HEADINGS) {
    const found = regex.exec(clean);
    if (!found) continue;
    const after = clean.slice(found[0].length);
    const colon = /^[^:]{0,40}:\s*(.*)$/.exec(after);
    if (colon) {
      const rest = colon[1] ?? '';
      return { section, rest, inline: bullet && rest.trim() !== '' };
    }
    // Sem dois-pontos: só é título se o resto for só palavras de título
    // ("Requisitos e qualificações"); "Graduação em Tecnologia" é conteúdo.
    const words = after.split(/\s+/).filter(Boolean);
    if (words.every((w) => HEADING_FILLER.has(w)) && !/[.;]$/.test(clean)) {
      return { section, rest: '', inline: false };
    }
  }
  return null;
}

function jobLines(job: string): JobLine[] {
  const lines: JobLine[] = [];
  let section: JobSection = 'intro';
  for (const raw of job.split(/\r?\n/)) {
    const line = normalizeText(raw).trim();
    if (!line) continue;
    const written = raw
      .trim()
      .replace(/^[\s\-•*#>|]+/, '')
      .trim();
    const heading = headingOf(line);
    if (heading?.rest) {
      const original = written.slice(written.indexOf(':') + 1).trim();
      if (!heading.inline) section = heading.section;
      lines.push({ section: heading.section, text: heading.rest, original });
      continue;
    }
    if (heading) {
      section = heading.section;
      continue;
    }
    lines.push({ section, text: line, original: written });
  }
  return lines;
}

interface JobItems {
  exigido: CompiledSkill[];
  desejavel: CompiledSkill[];
  responsabilidades: string[];
}

function skillsIn(text: string): CompiledSkill[] {
  return COMPILED_SKILLS.filter((s) => s.regex.test(text));
}

export function extractJobItems(job: string): JobItems {
  const lines = jobLines(job);
  const hasRequirementHeadings = lines.some(
    (l) => l.section === 'exigido' || l.section === 'desejavel',
  );
  const required = new Map<string, CompiledSkill>();
  const desirable = new Map<string, CompiledSkill>();
  const context = new Map<string, CompiledSkill>();

  for (const line of lines) {
    const found = skillsIn(line.text);
    if (found.length === 0) continue;
    const markedDesirable = line.section === 'desejavel' || DESIRABLE_MARK.test(line.text);
    let target: Map<string, CompiledSkill> | null;
    if (markedDesirable) target = desirable;
    else if (line.section === 'exigido') target = required;
    else if (line.section === 'outro' || line.section === 'formacao') target = null;
    // Sem títulos de requisitos, tudo o que não é desejável conta como exigido.
    else target = hasRequirementHeadings ? context : required;
    if (!target) continue;
    for (const skill of found) target.set(skill.name, skill);
  }

  // Nada técnico em "Requisitos": o resto da vaga (intro, responsabilidades) vira o exigido.
  if (required.size === 0) {
    for (const [name, skill] of context) required.set(name, skill);
    context.clear();
  }
  for (const name of required.keys()) desirable.delete(name);
  const responsabilidades = [...context.keys()].filter(
    (name) => !required.has(name) && !desirable.has(name),
  );
  return { exigido: [...required.values()], desejavel: [...desirable.values()], responsabilidades };
}

// ---------------------------------------------------------------------------
// Currículo: seções e notas
// ---------------------------------------------------------------------------

export type ResumeSection =
  | 'experiencia'
  | 'projetos'
  | 'competencias'
  | 'formacao'
  | 'cursos'
  | 'resumo'
  | 'idiomas'
  | 'outro'
  | 'topo';

const RESUME_HEADINGS: [ResumeSection, RegExp][] = [
  [
    'experiencia',
    /^(?:experiencias?|historico profissional|atuacao profissional|(?:work |professional )?experience|carreira)\b/,
  ],
  ['projetos', /^(?:projetos?|portfolio|projects?)\b/],
  [
    'competencias',
    /^(?:habilidades|competencias|conhecimentos|tecnologias|principais tecnologias|stack|tech stack|ferramentas|hard skills|skills|soft skills)\b/,
  ],
  ['formacao', /^(?:formacao|educacao|escolaridade|education|academico)\b/],
  ['cursos', /^(?:cursos|certificacoes|certificados|certifications)\b/],
  ['resumo', /^(?:resumo|sobre(?: mim)?$|perfil|objetivo|apresentacao|summary|about)\b/],
  ['idiomas', /^(?:idiomas|linguas|languages)\b/],
  [
    'outro',
    /^(?:contato|informacoes pessoais|dados pessoais|voluntariado|interesses|atividades complementares|links)\b/,
  ],
];

/** Título de seção do currículo: começa com a palavra da seção, curto e sem tecnologia. */
function resumeHeading(title: string): ResumeSection | undefined {
  if (title.length > 40 || wordCount(title) > 4 || hasSkill(title)) return undefined;
  return RESUME_HEADINGS.find(([, regex]) => regex.test(title))?.[0];
}

export const ACTION =
  /\b(?:desenvolvi|desenvolvo|desenvolvendo|criei|crio|criando|implementei|implemento|implementando|construi|construo|construindo|atuei|atuo|atuando|trabalhei|trabalho com|participei|integrei|automatizei|refatorei|mantive|mantenho|apliquei|utilizei|utilizo|utilizando|usei|uso|usando|com uso de|responsavel por|built|developed|implemented|created|designed|worked|using)\b/;

export interface ResumeLine {
  section: ResumeSection;
  norm: string;
  original: string;
  /** Linha que é o próprio título da seção ("Experiência Profissional"). */
  heading?: boolean;
}

/** Todas as linhas com texto, cada uma com a seção em que está; os títulos vêm marcados. */
export function resumeOutline(resume: string): ResumeLine[] {
  const lines: ResumeLine[] = [];
  let section: ResumeSection = 'topo';
  for (const original of resume.replace(/\r\n?/g, '\n').split('\n')) {
    const norm = normalizeText(original).trim();
    if (!norm) continue;
    const title = norm
      .replace(/[:\-–|•*#]+$/g, '')
      .replace(/^[\s\-•*#]+/, '')
      .trim();
    const heading = resumeHeading(title);
    if (heading) {
      section = heading;
      lines.push({ section, norm, original: original.trim(), heading: true });
      continue;
    }
    lines.push({ section, norm, original: original.trim() });
  }
  return lines;
}

function resumeLines(resume: string): ResumeLine[] {
  return resumeOutline(resume).filter((line) => !line.heading);
}

/** Onde o termo foi achado, para explicar a nota 0,5. */
const FOUND_IN: Record<ResumeSection, string> = {
  competencias: 'só em Competências',
  cursos: 'só em Cursos',
  resumo: 'só no Resumo',
  formacao: 'só em Formação',
  idiomas: 'só em Idiomas',
  outro: 'só numa seção sem experiência ou projeto',
  topo: 'só no topo do currículo',
  experiencia: 'em Experiência',
  projetos: 'em Projetos',
};

/** Trecho curto da linha, centrado no termo. */
function excerpt(line: ResumeLine, regex: RegExp): string {
  const text = line.original;
  if (text.length <= 100) return text;
  const at = Math.max(0, (regex.exec(line.norm)?.index ?? 0) - 40);
  const piece = text.slice(at, at + 100).trim();
  return `${at > 0 ? '…' : ''}${piece}${at + 100 < text.length ? '…' : ''}`;
}

const inWork = (line: ResumeLine) => line.section === 'experiencia' || line.section === 'projetos';

/** Nota de um item no currículo: 1 em experiência ou projeto, 0,5 só listado ou indireto. */
export function scoreSkill(
  skill: CompiledSkill,
  lines: ResumeLine[],
  grupo: MatchGroup,
): MatchItem {
  let best: MatchItem = { item: skill.name, nota: 0, evidencia: null, grupo };
  for (const line of lines) {
    const regex = skill.resumeRegexes.find((r) => r.test(line.norm));
    if (!regex) continue;
    const inContext = inWork(line) || (line.section !== 'competencias' && ACTION.test(line.norm));
    const indirect = skill.fullCredit !== undefined && !skill.fullCredit.test(line.norm);
    const nota: Score = inContext && !indirect ? 1 : 0.5;
    if (nota <= best.nota) continue;
    const evidencia = excerpt(line, regex);
    best = { item: skill.name, nota, evidencia, grupo };
    if (nota === 0.5) {
      best.falta = indirect
        ? `encontrado de forma indireta ${FOUND_IN[line.section].replace(/^só /, '')} (“${evidencia}”); falta mostrar o uso direto, se você tiver`
        : `encontrado ${FOUND_IN[line.section]} (“${evidencia}”); falta mostrar em Experiência ou Projetos onde você usou`;
    }
    if (nota === 1) break;
  }
  // Uso mostrado sem o termo: "integração por API com OAuth e webhooks" vale como APIs REST.
  const context = skill.contextRegex;
  if (best.nota < 1 && context) {
    const line = lines.find((l) => inWork(l) && context.test(l.norm));
    if (line) {
      return { item: skill.name, nota: 1, evidencia: excerpt(line, context), grupo };
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Idiomas
// ---------------------------------------------------------------------------

const LEVELS = ['basico', 'intermediario', 'avancado', 'fluente'] as const;
type Level = (typeof LEVELS)[number];
const LEVEL_LABELS: Record<Level, string> = {
  basico: 'básico',
  intermediario: 'intermediário',
  avancado: 'avançado',
  fluente: 'fluente',
};

const LEVEL_PATTERNS: [Level, RegExp][] = [
  ['fluente', /\b(?:fluente|fluencia|nativo|native|fluent|proficiente|c2)\b/],
  ['avancado', /\b(?:avancado|advanced|c1)\b/],
  ['intermediario', /\b(?:intermediario|intermediate|b1|b2)\b/],
  ['basico', /\b(?:basico|basic|iniciante|a1|a2)\b/],
];
/** Leitura e escrita técnica (documentação), sem fala. */
const READING =
  /\b(?:leitura|ler|le|documentac(?:ao|oes)|escrita tecnica|tecnico|instrumental|reading|technical|docs)\b/;
/** Fala, conversação: o que a leitura sozinha não cobre. */
const SPEAKING =
  /\b(?:conversacao|conversar|conversation|conversational|fala|falado|oral|speaking|reunioes|comunicacao verbal)\b/;

interface LanguageClaim {
  /** "leitura": só leitura/escrita técnica; "geral": nível sem restrição (ou com fala). */
  scope: 'leitura' | 'geral';
  level: Level | null;
}

function languageClaim(text: string): LanguageClaim {
  const level = LEVEL_PATTERNS.find(([, regex]) => regex.test(text))?.[0] ?? null;
  const readingOnly = READING.test(text) && !SPEAKING.test(text);
  return { scope: readingOnly ? 'leitura' : 'geral', level };
}

/**
 * Idioma: vale o nível declarado (normalmente na seção Idiomas), comparado com o pedido.
 * - vaga pede leitura/documentação: qualquer declaração cobre (salvo básico × avançado);
 * - vaga pede fluente/conversação/avançado sem dizer leitura: só leitura vale 0,5.
 */
export function scoreLanguage(
  skill: CompiledSkill,
  jobText: string,
  lines: ResumeLine[],
  grupo: MatchGroup,
): MatchItem {
  const line = lines.find((l) => skill.regex.test(l.norm));
  if (!line) return { item: skill.name, nota: 0, evidencia: null, grupo };
  const evidencia = excerpt(line, skill.regex);
  const declared = languageClaim(line.norm);
  const asked = languageClaim(jobText);
  const rank = (level: Level | null) => (level ? LEVELS.indexOf(level) : -1);
  const full: MatchItem = { item: skill.name, nota: 1, evidencia, grupo };
  const declaredText = `declarado: ${declared.level ? LEVEL_LABELS[declared.level] : 'sem nível'}${declared.scope === 'leitura' ? ' em leitura' : ''}`;

  const jobAsksSpeaking =
    asked.scope === 'geral' &&
    (asked.level === 'avancado' || asked.level === 'fluente' || SPEAKING.test(jobText));
  if (jobAsksSpeaking && declared.scope === 'leitura') {
    return { ...full, nota: 0.5, falta: `${declaredText}; conversação não declarada` };
  }
  if (asked.level && rank(declared.level) >= 0 && rank(declared.level) < rank(asked.level)) {
    return {
      ...full,
      nota: 0.5,
      falta: `${declaredText}; a vaga pede ${LEVEL_LABELS[asked.level]}`,
    };
  }
  return full;
}

// ---------------------------------------------------------------------------
// Formação
// ---------------------------------------------------------------------------

const TECH_COURSE =
  /\b(?:analise e desenvolvimento de sistemas|ads|ciencias? da computacao|sistemas de informacao|engenharia (?:de software|da computacao|de computacao)|tecnologia da informacao|gestao da tecnologia da informacao|redes de computadores|banco de dados|desenvolvimento (?:de software|web|full ?stack)|seguranca da informacao|ciencia de dados|computacao|informatica)\b/;
const RELATED_COURSE =
  /\b(?:engenharia|matematica|fisica|estatistica|automacao|mecatronica|eletronica|telecomunicacoes)\b/;
const HIGHER_EDUCATION =
  /\b(?:tecnologo|bacharelado|bacharel|graduacao|licenciatura|ensino superior|superior|faculdade|universidade|uninter|engenharia|ads)\b/;
const IN_PROGRESS =
  /\b(?:cursando|em andamento|andamento|previsao|conclusao prevista|atual|atualmente|presente|o momento|\d{1,2}o? (?:semestre|periodo)|semestre)\b/;
const JOB_EDUCATION =
  /\b(?:graduacao|graduado|ensino superior|superior completo|superior em andamento|bacharel(?:ado)?|tecnologo|formacao (?:superior|academica)|faculdade|cursando|formado em)\b/;
const JOB_COMPLETE =
  /\b(?:completo|completa|concluido|concluida|formado|formada|graduado|graduada)\b/;
const JOB_ANY_AREA_OK = /\b(?:qualquer area|areas? (?:afins|correlatas|relacionadas)|exatas)\b/;
const JOB_TECH_AREA =
  /\b(?:tecnologia|ti|computacao|sistemas|software|informatica|engenharia|exatas|ads|areas? (?:afins|correlatas|relacionadas))\b/;

interface EducationRequest {
  completa: boolean;
  areaTech: boolean;
  aceitaCorrelata: boolean;
  pedido: string;
}

function jobEducation(job: string): EducationRequest | null {
  const lines = jobLines(job);
  const line =
    lines.find((l) => l.section === 'formacao' && JOB_EDUCATION.test(l.text)) ??
    lines.find((l) => JOB_EDUCATION.test(l.text)) ??
    lines.find((l) => l.section === 'formacao');
  if (!line) return null;
  const completa = JOB_COMPLETE.test(line.text) && !/cursando|andamento/.test(line.text);
  const areaTech = JOB_TECH_AREA.test(line.text);
  const pedido = line.original.length > 90 ? `${line.original.slice(0, 87)}…` : line.original;
  return { completa, areaTech, aceitaCorrelata: JOB_ANY_AREA_OK.test(line.text), pedido };
}

function educationScore(
  request: EducationRequest,
  resume: ResumeLine[],
  now: Date,
): EducationMatch {
  const year = now.getFullYear();
  const window = (i: number) =>
    resume
      .slice(i, i + 3)
      .map((l) => l.norm)
      .join(' ');
  const candidates = resume
    .map((line, i) => ({ line, i }))
    .sort((a, b) => Number(b.line.section === 'formacao') - Number(a.line.section === 'formacao'));

  let best: EducationMatch = { nota: 0, evidencia: null, pedido: request.pedido };
  for (const { line, i } of candidates) {
    const tech = TECH_COURSE.test(line.norm);
    const related = !tech && RELATED_COURSE.test(line.norm);
    if (!tech && !related) continue;
    const around = window(i);
    const isTechnical = /\btecnico em\b/.test(line.norm) && !HIGHER_EDUCATION.test(line.norm);
    if (!HIGHER_EDUCATION.test(around) && !isTechnical && line.section !== 'formacao') continue;
    const endYears = [...around.matchAll(/\b(20\d\d)\b/g)].map((m) => Number(m[1]));
    const lastYear = endYears.length > 0 ? Math.max(...endYears) : undefined;
    const inProgress = IN_PROGRESS.test(around) || (lastYear !== undefined && lastYear > year);

    let nota: Score;
    if (isTechnical) nota = 0.5;
    else if (tech || !request.areaTech || request.aceitaCorrelata) {
      nota = request.completa && inProgress ? 0.5 : 1;
    } else nota = 0.5;
    if (nota > best.nota) {
      best = {
        nota,
        evidencia: line.original.length > 100 ? `${line.original.slice(0, 97)}…` : line.original,
        pedido: request.pedido,
      };
    }
    if (best.nota === 1) break;
  }
  return best;
}

// ---------------------------------------------------------------------------
// Resultado
// ---------------------------------------------------------------------------

const WEIGHTS = { exigido: 0.6, desejavel: 0.25, formacao: 0.15 } as const;

export function bandOf(percent: number): MatchBand {
  if (percent >= 85) return 'muito alta';
  if (percent >= 70) return 'alta';
  if (percent >= 50) return 'média';
  return 'baixa';
}

const QUESTIONS: Record<string, string> = {
  'IA no desenvolvimento':
    'Você usa ferramentas de IA para programar (Copilot, Cursor, Claude, ChatGPT)? Se sim, cite quais e para quê.',
  'Métodos ágeis':
    'Você já trabalhou com Scrum ou Kanban (sprints, daily, quadro de tarefas), mesmo num projeto da faculdade ou pessoal? Se sim, cite onde.',
  Git: 'Você versiona os seus projetos com Git e GitHub? Se sim, deixe isso claro e coloque o link do seu GitHub.',
  'Testes automatizados':
    'Você já escreveu testes automatizados (JUnit, Jest...) em algum projeto? Se sim, cite qual e o que testou.',
  Inglês:
    'Qual é o seu nível de inglês em leitura, escrita e conversação? Declare cada um em Idiomas (ex.: “Inglês: avançado em leitura técnica, intermediário em conversação”).',
  Espanhol:
    'Qual é o seu nível de espanhol em leitura, escrita e conversação? Se tiver, declare em Idiomas.',
  'CI/CD':
    'Você já configurou deploy ou pipeline automático (GitHub Actions, por exemplo)? Se sim, cite em qual projeto.',
  Docker: 'Você já rodou algum projeto com Docker (Dockerfile, docker-compose)? Se sim, cite qual.',
  'APIs REST': 'Você já criou ou consumiu APIs REST? Se sim, cite o projeto e o que a API fazia.',
  Mensageria:
    'Você já usou filas ou mensageria (SQS, RabbitMQ, Kafka) em algum projeto ou curso? Se sim, cite onde.',
  AWS: 'Você já usou algum serviço da AWS (Lambda, S3, EC2...), mesmo em curso ou conta gratuita? Se sim, cite qual e para quê.',
};

function questionFor(item: MatchItem): string {
  const specific = QUESTIONS[item.item];
  if (specific) return specific;
  return item.nota === 0
    ? `Você já usou ${item.item} em algum projeto, curso ou trabalho? Se sim, cite onde e o que fez.`
    : `Você usou ${item.item} em algum projeto ou experiência? Se sim, descreva num bullet o que fez com ele.`;
}

const average = (items: MatchItem[]) =>
  items.reduce((sum, item) => sum + item.nota, 0) / items.length;

export function resumeMatch(
  jobDescription: string,
  resumeText: string,
  now: Date = new Date(),
): ResumeMatchReport {
  const job = extractJobItems(jobDescription);
  const lines = resumeLines(resumeText);
  const jobText = jobLines(jobDescription);
  const score = (skill: CompiledSkill, grupo: MatchGroup) =>
    skill.language
      ? scoreLanguage(
          skill,
          jobText
            .filter((l) => skill.regex.test(l.text))
            .map((l) => l.text)
            .join(' '),
          lines,
          grupo,
        )
      : scoreSkill(skill, lines, grupo);
  const exigidos = job.exigido.map((s) => score(s, 'exigido'));
  const desejaveis = job.desejavel.map((s) => score(s, 'desejavel'));
  const request = jobEducation(jobDescription);
  const formacao = request ? educationScore(request, lines, now) : null;

  const raw: { exigido?: number; desejavel?: number; formacao?: number } = {};
  if (exigidos.length > 0) raw.exigido = average(exigidos);
  if (desejaveis.length > 0) raw.desejavel = average(desejaveis);
  if (formacao) raw.formacao = formacao.nota;
  const present = (Object.keys(raw) as (keyof typeof raw)[]).filter((k) => raw[k] !== undefined);
  const totalWeight = present.reduce((sum, k) => sum + WEIGHTS[k], 0);

  const grupos: ResumeMatchReport['grupos'] = {};
  let total = 0;
  for (const key of present) {
    const nota = raw[key] ?? 0;
    const peso = WEIGHTS[key] / totalWeight;
    grupos[key] = { nota, peso };
    total += nota * peso;
  }
  const percentual = present.length === 0 ? null : Math.round(total * 100);

  const scored = [...exigidos, ...desejaveis];
  const faltando = scored.filter((i) => i.nota === 0).map((i) => i.item);
  if (formacao?.nota === 0) faltando.push('Formação pedida pela vaga');
  const parciais = scored
    .filter((i) => i.nota === 0.5)
    .map((i) => `${i.item}: ${i.falta ?? 'mostre num projeto ou experiência'}`);
  if (formacao?.nota === 0.5) {
    parciais.push(`Formação: atende em parte ("${formacao.evidencia ?? ''}")`);
  }

  const sugestoes = scored.filter((i) => i.nota < 1).map(questionFor);
  if (formacao?.nota === 0) {
    sugestoes.push(
      'Você tem algum curso superior ou técnico na área, mesmo em andamento? Se sim, inclua em Formação com a previsão de conclusão.',
    );
  }

  return {
    percentual,
    faixa: percentual === null ? null : bandOf(percentual),
    exigidos,
    desejaveis,
    formacao,
    faltando,
    parciais,
    sugestoes: sugestoes.slice(0, 8),
    grupos,
    responsabilidades: job.responsabilidades,
  };
}

/** A análise no formato JSON combinado (sem os campos só de tela). */
export function reportJson(report: ResumeMatchReport): string {
  const item = ({ item, nota, evidencia }: MatchItem) => ({ item, nota, evidencia });
  return JSON.stringify(
    {
      percentual: report.percentual,
      faixa: report.faixa,
      exigidos: report.exigidos.map(item),
      desejaveis: report.desejaveis.map(item),
      formacao: report.formacao && {
        nota: report.formacao.nota,
        evidencia: report.formacao.evidencia,
      },
      faltando: report.faltando,
      parciais: report.parciais,
      sugestoes: report.sugestoes,
    },
    null,
    2,
  );
}

/** Versão do currículo que mais combina com a vaga, entre as que têm texto. */
export function bestResumeFor<T extends { id: string; text?: string }>(
  jobDescription: string,
  resumes: readonly T[],
): { resume: T; score: number } | undefined {
  let best: { resume: T; score: number } | undefined;
  for (const resume of resumes) {
    if (!resume.text?.trim()) continue;
    const { percentual } = resumeMatch(jobDescription, resume.text);
    if (percentual === null) return undefined;
    if (!best || percentual > best.score) best = { resume, score: percentual };
  }
  return best;
}

/** Tira e-mails e telefones antes de copiar o currículo para um pedido. */
export function redactContacts(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[e-mail]')
    .replace(/(?:\+?55[\s-]?)?\(?\d{2}\)?[\s-]?9?\d{4}[\s-]?\d{4}/g, '[telefone]');
}

const label = (score: Score) => (score === 1 ? '1,0' : score === 0.5 ? '0,5' : '0');

/**
 * Pedido para o Claude ajustar o currículo. Não afirma nada que o currículo não tem: lista o que
 * falta e pede que ele PERGUNTE antes de incluir cada ponto.
 */
export function resumeTailorPrompt(
  job: { company?: string; role?: string; jobDescription: string },
  resumeText: string,
  report: ResumeMatchReport,
): string {
  const target = [job.role?.trim(), job.company?.trim()].filter(Boolean).join(' na ');
  const lines = [`Quero ajustar meu currículo para esta vaga${target ? `: ${target}` : ''}.`];
  if (report.percentual !== null) {
    lines.push(
      '',
      `Uma análise automática estimou ${report.percentual}% de aderência (faixa ${report.faixa}).`,
    );
  }
  const list = (title: string, items: MatchItem[]) => {
    if (items.length === 0) return;
    lines.push('', `${title}:`);
    for (const i of items) lines.push(`- ${i.item}: nota ${label(i.nota)}`);
  };
  list('Itens exigidos pela vaga', report.exigidos);
  list('Itens desejáveis', report.desejaveis);
  if (report.faltando.length > 0)
    lines.push('', `Não aparecem no currículo: ${report.faltando.join(', ')}.`);
  if (report.parciais.length > 0) {
    lines.push('', 'Aparecem só em parte:');
    for (const p of report.parciais) lines.push(`- ${p}`);
  }
  lines.push(
    '',
    'Regras (importante):',
    '- NÃO escreva nada que afirme experiência, curso, ferramenta ou número que não esteja no meu currículo abaixo.',
    '- Antes de incluir qualquer item que falta ou está em parte, me PERGUNTE se eu realmente tenho essa experiência e espere a minha resposta. Uma pergunta por item.',
    '- Não sugira adicionar tecnologias que eu não declarei. Se algo me falta de verdade, diga só o que estudar.',
    '- Mantenha em português e com no máximo uma página.',
    '',
    'Primeiro me faça as perguntas. Depois das minhas respostas, me devolva:',
    '1. Resumo profissional reescrito para a vaga (3 a 4 linhas), só com o que é verdade.',
    '2. Onde encaixar as palavras-chave que eu confirmei.',
    '3. Os bullets de projetos e experiências reescritos (verbo de ação + o que fiz + resultado), sem inventar números.',
    '4. O que tirar ou encurtar.',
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
