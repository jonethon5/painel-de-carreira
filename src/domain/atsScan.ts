import type { AtsLayout } from './atsLayout';
import {
  ACTION,
  redactContacts,
  resumeOutline,
  scoreSkill,
  type MatchItem,
  type ResumeLine,
  type ResumeSection,
} from './resumeMatch';
import { COMPILED_SKILLS, normalizeText } from './resumeSkills';

/**
 * Scanner de ATS: o quanto um sistema de triagem consegue ler o currículo, sem vaga.
 * Cinco grupos que somam 100. Cada ponto perdido tem motivo e como corrigir; nada aqui
 * reescreve o currículo nem cobra tecnologia que a pessoa não declarou.
 */

export type AtsGroupId = 'A' | 'B' | 'C' | 'D' | 'E';
export type AtsBand = 'precisa de ajuste' | 'bom' | 'muito bom' | 'excelente';

export interface AtsCriterion {
  grupo: AtsGroupId;
  criterio: string;
  nota: number;
  peso: number;
  /** null quando não perdeu ponto. */
  problema: string | null;
  correcao: string | null;
}

export interface AtsGroupScore {
  id: AtsGroupId;
  nome: string;
  nota: number;
  peso: number;
}

export interface AtsQuickFix {
  texto: string;
  /** Pontos que voltam se corrigir. */
  ganho: number;
}

export interface AtsReport {
  pontuacao: number;
  faixa: AtsBand;
  grupos: AtsGroupScore[];
  criterios: AtsCriterion[];
  /** As 5 correções que mais devolvem pontos. */
  correcoesRapidas: AtsQuickFix[];
  /** Seções encontradas, na ordem do texto. */
  secoes: { tipo: ResumeSection; titulo: string }[];
  /** Tecnologias achadas e a nota de cada uma (1 em contexto, 0,5 só listada). */
  tecnologias: MatchItem[];
  leitura: {
    formato: AtsLayout['format'];
    paginas: number | null;
    colunas: number;
    fonte: number | null;
    caracteres: number;
  };
}

export interface AtsInput {
  fileName: string;
  /** O texto como sai do arquivo (o que o ATS lê). */
  text: string;
  layout: AtsLayout;
}

export const GROUP_NAMES: Record<AtsGroupId, string> = {
  A: 'Extração do texto',
  B: 'Estrutura e seções',
  C: 'Conteúdo e palavras-chave',
  D: 'Formato e tamanho',
  E: 'Qualidade de escrita',
};
const GROUP_WEIGHTS: Record<AtsGroupId, number> = { A: 25, B: 25, C: 25, D: 15, E: 10 };

export function atsBandOf(score: number): AtsBand {
  if (score >= 90) return 'excelente';
  if (score >= 80) return 'muito bom';
  if (score >= 60) return 'bom';
  return 'precisa de ajuste';
}

const half = (n: number) => Math.round(n * 2) / 2;
const clamp = (n: number, max: number) => Math.max(0, Math.min(max, half(n)));
const list = (items: string[], max = 5) =>
  items.length <= max
    ? items.join(', ')
    : `${items.slice(0, max).join(', ')} e mais ${items.length - max}`;
const quote = (items: string[], max = 5) =>
  list(
    items.map((i) => `“${i}”`),
    max,
  );

function criterion(
  grupo: AtsGroupId,
  criterio: string,
  peso: number,
  nota: number,
  problema: string | null,
  correcao: string | null,
): AtsCriterion {
  const final = clamp(nota, peso);
  const lost = final < peso;
  return {
    grupo,
    criterio,
    nota: final,
    peso,
    problema: lost ? (problema ?? 'Perdeu pontos neste item.') : null,
    correcao: lost ? correcao : null,
  };
}

// ---------------------------------------------------------------------------
// Datas
// ---------------------------------------------------------------------------

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTH = `(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez|feb|apr|may|aug|sep|oct|dec)[a-z]*\\.?`;
const YEAR = `(?:19|20)\\d{2}`;
const DATE = `(?:${MONTH}\\s*(?:\\/|de|\\s)\\s*${YEAR}|\\d{1,2}\\/${YEAR}|${YEAR})(?!\\d)`;
const NOW = `(?:atual(?:mente)?|o momento|presente|hoje|em andamento|cursando|current|present|now)`;
const RANGE = new RegExp(`(${DATE})\\s*(?:-|–|—|a|ate|to)\\s*(${DATE}|${NOW})`, 'g');

type DateKind = 'mês/ano' | 'mês ano' | 'mês de ano' | 'mm/aaaa' | 'só ano';

interface ParsedDate {
  kind: DateKind;
  year: number;
  /** 0 a 11; null quando só tem o ano. */
  month: number | null;
  invalidMonth: boolean;
}

const EN_MONTHS: Record<string, number> = {
  feb: 1,
  apr: 3,
  may: 4,
  aug: 7,
  sep: 8,
  oct: 9,
  dec: 11,
};

function parseDate(text: string): ParsedDate {
  const year = Number(/\d{4}/.exec(text)?.[0] ?? 0);
  const numeric = /^(\d{1,2})\/\d{4}$/.exec(text);
  if (numeric) {
    const month = Number(numeric[1]);
    return {
      kind: 'mm/aaaa',
      year,
      month: Math.min(11, Math.max(0, month - 1)),
      invalidMonth: month < 1 || month > 12,
    };
  }
  if (/^\d{4}$/.test(text)) return { kind: 'só ano', year, month: null, invalidMonth: false };
  const prefix = text.slice(0, 3);
  const month = MONTHS.includes(prefix) ? MONTHS.indexOf(prefix) : (EN_MONTHS[prefix] ?? 0);
  const kind: DateKind = /\//.test(text)
    ? 'mês/ano'
    : /\sde\s/.test(text)
      ? 'mês de ano'
      : 'mês ano';
  return { kind, year, month, invalidMonth: false };
}

interface DateRange {
  line: ResumeLine;
  start: ParsedDate;
  end: ParsedDate | 'agora';
  text: string;
}

function dateRanges(lines: ResumeLine[]): DateRange[] {
  const ranges: DateRange[] = [];
  for (const line of lines) {
    for (const m of line.norm.matchAll(RANGE)) {
      const [whole, start = '', end = ''] = m;
      ranges.push({
        line,
        start: parseDate(start.trim()),
        end: new RegExp(`^${NOW}$`).test(end.trim()) ? 'agora' : parseDate(end.trim()),
        text: whole.trim(),
      });
    }
  }
  return ranges;
}

const monthIndex = (d: ParsedDate, endOfYear: boolean) =>
  d.year * 12 + (d.month ?? (endOfYear ? 11 : 0));

// ---------------------------------------------------------------------------
// Grafia das tecnologias
// ---------------------------------------------------------------------------

interface Spelling {
  canonical: string;
  /** Formas aceitas além da oficial. */
  accepted?: string[];
  regex: RegExp;
}

const SPELLINGS: Spelling[] = [
  { canonical: 'Node.js', regex: /\bnode(?:\s?\.?\s?js)?\b/gi },
  { canonical: 'JavaScript', regex: /\bjava\s?script\b/gi },
  { canonical: 'TypeScript', regex: /\btype\s?script\b/gi },
  { canonical: 'PostgreSQL', regex: /\bpostgre(?:s|ss|e|sql|sq)?\b/gi },
  { canonical: 'MySQL', regex: /\bmy\s?sql\b/gi },
  { canonical: 'MongoDB', regex: /\bmongo(?:\s?db)?\b/gi },
  { canonical: 'GitHub', regex: /\bgit\s?hub\b/gi },
  { canonical: 'GitLab', regex: /\bgit\s?lab\b/gi },
  { canonical: 'Spring Boot', regex: /\bspring\s?boot\b/gi },
  { canonical: 'Docker', regex: /\bdocker\b(?!-)/gi },
  { canonical: 'React', accepted: ['React.js', 'ReactJS'], regex: /\breact(?:\.?js)?\b/gi },
  { canonical: 'Next.js', regex: /\bnext\s?\.?js\b/gi },
  { canonical: 'NestJS', regex: /\bnest\s?\.?js\b/gi },
  { canonical: 'Java', regex: /\bjava\b(?!\s?script)/gi },
  { canonical: 'Python', regex: /\bpython\b/gi },
  { canonical: 'SQL', regex: /\bsql\b/gi },
  { canonical: 'AWS', regex: /\baws\b/gi },
  { canonical: 'HTML', accepted: ['HTML5'], regex: /\bhtml5?\b/gi },
  { canonical: 'CSS', accepted: ['CSS3'], regex: /\bcss3?\b/gi },
  { canonical: 'Git', regex: /\bgit\b(?![-.])/gi },
];

/** Palavra (sem espaços) em volta da posição: para pular e-mails e links. */
function wordAround(text: string, index: number, length: number): string {
  let a = index;
  let b = index + length;
  while (a > 0 && !/\s/.test(text[a - 1] ?? ' ')) a--;
  while (b < text.length && !/\s/.test(text[b] ?? ' ')) b++;
  return text.slice(a, b);
}

/** Formas usadas de cada tecnologia, fora de links e e-mails. */
function spellingsUsed(text: string): Map<string, Set<string>> {
  const used = new Map<string, Set<string>>();
  for (const spelling of SPELLINGS) {
    for (const m of text.matchAll(spelling.regex)) {
      const around = wordAround(text, m.index, m[0].length);
      if (/[/@]|\.(?:com|io|dev|br)\b|www\./i.test(around)) continue;
      const set = used.get(spelling.canonical) ?? new Set<string>();
      set.add(m[0]);
      used.set(spelling.canonical, set);
    }
  }
  return used;
}

// ---------------------------------------------------------------------------
// Ortografia básica
// ---------------------------------------------------------------------------

/** Erros comuns em currículo: acento esquecido e grafias trocadas. */
const MISSPELLINGS: Record<string, string> = {
  experiencia: 'experiência',
  experiencias: 'experiências',
  competencias: 'competências',
  competencia: 'competência',
  formacao: 'formação',
  educacao: 'educação',
  graduacao: 'graduação',
  informacao: 'informação',
  informacoes: 'informações',
  analise: 'análise',
  tecnico: 'técnico',
  tecnica: 'técnica',
  tecnicas: 'técnicas',
  academico: 'acadêmico',
  academica: 'acadêmica',
  conclusao: 'conclusão',
  previsao: 'previsão',
  solucao: 'solução',
  solucoes: 'soluções',
  aplicacao: 'aplicação',
  aplicacoes: 'aplicações',
  integracao: 'integração',
  integracoes: 'integrações',
  manutencao: 'manutenção',
  automacao: 'automação',
  implementacao: 'implementação',
  otimizacao: 'otimização',
  comunicacao: 'comunicação',
  programacao: 'programação',
  configuracao: 'configuração',
  documentacao: 'documentação',
  producao: 'produção',
  versao: 'versão',
  criacao: 'criação',
  atuacao: 'atuação',
  funcao: 'função',
  migracao: 'migração',
  validacao: 'validação',
  autenticacao: 'autenticação',
  gestao: 'gestão',
  logica: 'lógica',
  basico: 'básico',
  intermediario: 'intermediário',
  avancado: 'avançado',
  ingles: 'inglês',
  portugues: 'português',
  area: 'área',
  areas: 'áreas',
  ageis: 'ágeis',
  agil: 'ágil',
  metodo: 'método',
  metodos: 'métodos',
  periodo: 'período',
  responsavel: 'responsável',
  usuario: 'usuário',
  usuarios: 'usuários',
  codigo: 'código',
  codigos: 'códigos',
  servico: 'serviço',
  servicos: 'serviços',
  atravez: 'através',
  concerteza: 'com certeza',
  excessao: 'exceção',
  excecao: 'exceção',
  previlegio: 'privilégio',
  seje: 'seja',
  esteje: 'esteja',
};

function spellingMistakes(text: string): string[] {
  const found = new Map<string, string>();
  for (const m of text.matchAll(/\p{L}+/gu)) {
    const word = m[0].toLowerCase();
    const right = MISSPELLINGS[word];
    if (right && right !== word) found.set(word, right);
  }
  for (const m of text.matchAll(/(?<!\p{L})(\p{L}{2,})[ \t]+\1(?!\p{L})/giu)) {
    found.set(m[0], m[1] ?? '');
  }
  return [...found.entries()].map(([wrong, right]) => `“${wrong}” → “${right}”`);
}

// ---------------------------------------------------------------------------
// Contato
// ---------------------------------------------------------------------------

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const PHONE = /(?:\+?55[\s-]?)?\(?\d{2}\)?[\s-]?9?\d{4}[\s-]?\d{4}/;
const UF = 'AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO';
const CITY = new RegExp(`\\p{Lu}[\\p{L}' ]{1,40}\\s*[-–/,]\\s*(?:${UF})\\b`, 'u');

function looksLikeName(line: string): boolean {
  const words = line.trim().split(/\s+/);
  return (
    words.length >= 2 &&
    words.length <= 6 &&
    words.every((w) => /^[\p{L}'.-]+$/u.test(w)) &&
    !EMAIL.test(line)
  );
}

// ---------------------------------------------------------------------------
// Nome do arquivo
// ---------------------------------------------------------------------------

function fileNameScore(fileName: string): { nota: number; problema: string | null } {
  const base = fileName.replace(/\.[a-z0-9]+$/i, '');
  const norm = normalizeText(base)
    .replace(/[_\-.]+/g, ' ')
    .trim();
  const generic =
    /^(?:documento|document|sem titulo|untitled|download|arquivo|scan|img|image|imagem|novo|new|cv|curriculo|resume)\s*(?:\(?\d+\)?)?$/;
  if (!/\p{L}{2}/u.test(norm) || generic.test(norm)) {
    return { nota: 0, problema: `O nome “${fileName}” não diz de quem é o currículo.` };
  }
  if (/\b(?:final|copia|copy|v\d+|novo|new)\b|\(\d+\)/.test(norm)) {
    return {
      nota: 1,
      problema: `O nome “${fileName}” tem marcas de rascunho (final, cópia, v2…).`,
    };
  }
  if (norm.split(/\s+/).length < 2) {
    return {
      nota: 1.5,
      problema: `O nome “${fileName}” tem só uma palavra; inclua nome e sobrenome.`,
    };
  }
  return { nota: 2, problema: null };
}

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

const bareUrl = (url: string) =>
  url
    .toLowerCase()
    .replace(/^mailto:.*$/, '')
    .replace(/[?#].*$/, '')
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[/?#]+$/, '');

// ---------------------------------------------------------------------------
// Grupos
// ---------------------------------------------------------------------------

const BULLET = /^\s*[-–•*▪●◦·>]/;
/** Itens do catálogo que não precisam aparecer "em uso" (idioma). */
const NOT_SKILLS = new Set(['Inglês']);
const withoutLinks = (text: string) =>
  text.replace(/\S*(?:https?:\/\/|www\.|\.com\b|\.io\b|\.dev\b|@)\S*/g, ' ');

const ACHIEVEMENT =
  /\b(?:versionei|revisei|escrevi|estruturei|colaborei|analisei|ajustei|defini|elaborei|otimizei|reduzi|aumentei|melhorei|liderei|migrei|configurei|documentei|testei|publiquei|modelei|projetei|entreguei|resolvi|corrigi|automatizei|escalei|economizei|acelerei|diminui|coordenei|treinei|apresentei|lancei|containerizei|monitorei|optimized|reduced|increased|improved|led|migrated|delivered)\b/;
const METRIC =
  /(?:~\s*\d|\d+(?:[.,]\d+)?\s*(?:%|x\b|ms\b|s\b|seg|min\b|minutos?|h\b|horas?|dias?|semanas?|meses|mil\b|k\b|mi\b|milh|usuarios|clientes|requisicoes|registros|pessoas|desenvolvedores|endpoints|testes|telas|apis|servicos|projetos|vezes|alunos|pedidos|transacoes|lojas|produtos|vendas|itens|tickets|chamados|modulos|tabelas|linhas|arquivos|anuncios|contas|empresas|sistemas|integracoes|canais|rotas|consultas|relatorios|paineis|times|equipes)|r\$\s*\d|\d+\s*[–-]\s*\d+\s*(?:%|s\b|ms\b|min\b|h\b|dias))/;

/** Substantivos de ação no começo do bullet ("Migração da…") e o verbo correspondente. */
const NOMINALS: Record<string, string> = {
  sincronizacao: 'Sincronizei',
  automacao: 'Automatizei',
  migracao: 'Migrei',
  implementacao: 'Implementei',
  implantacao: 'Implantei',
  desenvolvimento: 'Desenvolvi',
  criacao: 'Criei',
  integracao: 'Integrei',
  construcao: 'Construí',
  otimizacao: 'Otimizei',
  refatoracao: 'Refatorei',
  configuracao: 'Configurei',
  modelagem: 'Modelei',
  documentacao: 'Documentei',
  manutencao: 'Mantive',
  classificacao: 'Classifiquei',
  padronizacao: 'Padronizei',
  reducao: 'Reduzi',
  melhoria: 'Melhorei',
  correcao: 'Corrigi',
  validacao: 'Validei',
  publicacao: 'Publiquei',
  estruturacao: 'Estruturei',
  monitoramento: 'Monitorei',
  gestao: 'Gerenciei',
  analise: 'Analisei',
  elaboracao: 'Elaborei',
  organizacao: 'Organizei',
  atendimento: 'Atendi',
  conciliacao: 'Conciliei',
  geracao: 'Gerei',
  deploy: 'Fiz o deploy',
  testes: 'Testei',
  vendas: 'Vendi',
};
const NOMINAL = new RegExp(`^[\\s\\-–•*▪●◦·>]*(?:${Object.keys(NOMINALS).join('|')})\\b`);
const ARTICLES: Record<string, string> = {
  da: 'a',
  do: 'o',
  das: 'as',
  dos: 'os',
  de: '',
  em: 'em',
};

/** “Migração da bipagem…” → “Migrei a bipagem…”: só quando a troca é segura. */
function verbForm(original: string): string | null {
  const words = original.replace(/^[\s\-–•*▪●◦·>]+/, '').split(/\s+/);
  const [first = '', second = '', ...rest] = words;
  const verb = NOMINALS[normalizeText(first)];
  const article = ARTICLES[second.toLowerCase()];
  if (!verb || article === undefined) return null;
  const tail = [article, ...rest.slice(0, 3)].filter(Boolean).join(' ');
  const shown = words.slice(0, 5).join(' ');
  return `“${shown}…” → “${verb} ${tail}…”`;
}

interface Description {
  norm: string;
  original: string;
}

/**
 * Descrições de Experiência e Projetos: cada item de lista, com as linhas que o PDF quebrou
 * juntadas de volta. A linha de cargo e período não conta.
 */
function descriptions(lines: ResumeLine[]): Description[] {
  const out: Description[] = [];
  let open: Description | null = null;
  for (const line of lines) {
    if (line.section !== 'experiencia' && line.section !== 'projetos') {
      open = null;
      continue;
    }
    if (new RegExp(RANGE.source).test(line.norm) || /^\S+\.(?:com|io|dev)\b/.test(line.norm)) {
      open = null;
      continue;
    }
    const bullet = BULLET.test(line.original);
    if (!bullet && open && !/[.;!?]$/.test(open.original)) {
      open.norm += ` ${line.norm}`;
      open.original += ` ${line.original}`;
      continue;
    }
    if (bullet || line.norm.split(/\s+/).length >= 6) {
      open = { norm: line.norm, original: line.original };
      out.push(open);
    } else {
      open = null;
    }
  }
  return out;
}
const STRANGE = /[\uE000-\uF8FF\uFFFD]/gu;
const RATING = /[●○◉◯■□▪▫★☆⬤◆◇]{2,}|(?:[●■★⬤]\s?){3,}/gu;
const SPACED = /(?<!\p{L})(?:\p{L} ){4,}\p{L}(?!\p{L})/gu;

interface Context {
  input: AtsInput;
  text: string;
  outline: ResumeLine[];
  lines: ResumeLine[];
  sections: Set<ResumeSection>;
  now: Date;
}

function groupA({ input, text }: Context): AtsCriterion[] {
  const { layout } = input;
  const letters = (text.match(/\p{L}/gu) ?? []).length;
  if (letters < 80) {
    const why =
      input.layout.format === 'doc'
        ? 'O formato .doc antigo não foi lido; muitos ATS também têm dificuldade com ele.'
        : 'Não há texto selecionável: o arquivo parece ser uma imagem (escaneado ou exportado como figura).';
    return [
      criterion(
        'A',
        'Texto selecionável',
        25,
        0,
        why,
        'Exporte de novo pelo Word, Google Docs ou LibreOffice com “Salvar como PDF” (sem “imprimir como imagem”).',
      ),
    ];
  }
  const out: AtsCriterion[] = [];
  const pages = layout.pages ?? 1;
  const thin = layout.format === 'pdf' && layout.images > 0 && letters / pages < 500;
  out.push(
    criterion(
      'A',
      'Texto selecionável',
      8,
      thin ? 3 : 8,
      thin
        ? `Pouco texto para ${pages === 1 ? 'a página' : `${pages} páginas`} e há imagens: parte do conteúdo deve estar em imagem.`
        : null,
      'Escreva o conteúdo como texto; imagem (inclusive print de texto) é ignorada pelo ATS.',
    ),
  );

  let order = 7;
  const orderProblems: string[] = [];
  if (layout.columns > 1) {
    order -= layout.interleaved ? 7 : 4;
    orderProblems.push(
      layout.interleaved
        ? 'Duas colunas lidas linha a linha: o ATS mistura o texto das colunas.'
        : 'Layout em duas colunas: alguns ATS juntam as colunas fora de ordem.',
    );
  }
  if (layout.tables > 0) {
    order -= 2;
    orderProblems.push(
      `${layout.tables === 1 ? 'Uma tabela' : `${layout.tables} tabelas`} no layout.`,
    );
  }
  if (layout.textBoxes > 0) {
    order -= 3;
    orderProblems.push(
      `${layout.textBoxes === 1 ? 'Uma caixa de texto' : `${layout.textBoxes} caixas de texto`}: muitos ATS pulam o conteúdo delas.`,
    );
  }
  out.push(
    criterion(
      'A',
      'Ordem de leitura',
      7,
      order,
      orderProblems.join(' '),
      'Use uma coluna só, sem tabelas nem caixas de texto; títulos e parágrafos comuns.',
    ),
  );

  const strange = [...text.matchAll(STRANGE)].length;
  const ratings = [...text.matchAll(RATING)].map((m) => m[0]);
  const spaced = [...text.matchAll(SPACED)].map((m) => m[0]);
  let chars = 6 - Math.min(4, Math.ceil(strange / 3)) - (ratings.length > 0 ? 2 : 0);
  if (spaced.length > 0) chars -= 2;
  const charProblems = [
    strange > 0 &&
      `${strange} caractere(s) que viraram símbolo estranho (ícones de fonte no lugar de palavras).`,
    ratings.length > 0 && `Barras ou bolinhas de nível (${quote(ratings, 2)}): o ATS não entende.`,
    spaced.length > 0 &&
      `Letras separadas por espaço (${quote(spaced, 2)}): o ATS lê como letras soltas.`,
  ].filter(Boolean) as string[];
  out.push(
    criterion(
      'A',
      'Caracteres e ícones',
      6,
      chars,
      charProblems.join(' '),
      'Troque ícones por palavras (“E-mail:”, “Telefone:”) e níveis por texto (“Inglês: intermediário”).',
    ),
  );

  const hf = layout.headerFooterText;
  const contactOnlyInHeader =
    layout.format === 'docx' && (EMAIL.test(hf) || PHONE.test(hf)) && !EMAIL.test(text);
  let margins = 4;
  let marginProblem: string | null = null;
  if (contactOnlyInHeader) {
    margins = 0;
    marginProblem = 'O contato está no cabeçalho/rodapé do Word: muitos ATS não leem essa área.';
  } else if (hf) {
    margins = 2;
    marginProblem = `Texto repetido no topo ou pé de cada página (“${hf.slice(0, 60)}”): entra no meio da leitura.`;
  }
  out.push(
    criterion(
      'A',
      'Cabeçalho e rodapé',
      4,
      margins,
      marginProblem,
      'Coloque nome e contato no corpo da primeira página, não no cabeçalho/rodapé.',
    ),
  );
  return out;
}

const SECTION_POINTS: { tipo: ResumeSection[]; nome: string; pontos: number }[] = [
  { tipo: ['resumo'], nome: 'Resumo', pontos: 1.5 },
  { tipo: ['competencias'], nome: 'Competências', pontos: 2 },
  { tipo: ['experiencia', 'projetos'], nome: 'Experiência Profissional ou Projetos', pontos: 3 },
  { tipo: ['formacao'], nome: 'Formação', pontos: 2 },
  { tipo: ['idiomas'], nome: 'Idiomas', pontos: 1.5 },
];

function groupB({ text, outline, lines, sections, input }: Context): AtsCriterion[] {
  const out: AtsCriterion[] = [];
  const missing = SECTION_POINTS.filter((s) => !s.tipo.some((t) => sections.has(t)));
  const sectionScore = 10 - missing.reduce((sum, s) => sum + s.pontos, 0);
  out.push(
    criterion(
      'B',
      'Seções padrão',
      10,
      sectionScore,
      missing.length > 0 ? `Não encontrei: ${missing.map((s) => s.nome).join(', ')}.` : null,
      'Use títulos comuns, numa linha só: Resumo, Competências, Experiência Profissional, Projetos, Formação, Idiomas.',
    ),
  );

  const workLines = lines.filter((l) => l.section === 'experiencia');
  const ranges = dateRanges(workLines.length > 0 ? workLines : []);
  if (!sections.has('experiencia')) {
    out.push(criterion('B', 'Cargo, empresa e período', 8, 8, null, null));
  } else {
    let score = 8;
    const problems: string[] = [];
    if (ranges.length === 0) {
      score -= 5;
      problems.push('Nenhuma experiência tem período (mês/ano de início e fim).');
    } else {
      const kinds = [...new Set(ranges.map((r) => r.start.kind))];
      if (kinds.length > 1) {
        score -= 2;
        problems.push(`Datas em formatos diferentes (${list(kinds)}).`);
      }
      if (ranges.some((r) => r.start.kind === 'só ano')) {
        score -= 1;
        problems.push('Há período só com o ano; o ATS calcula tempo de experiência pelo mês.');
      }
      const bare = ranges.filter((r) => {
        const rest = r.line.norm.replace(r.text, '').replace(/[|•·,\-–—()]/g, ' ');
        const index = outline.indexOf(r.line);
        const before = outline[index - 1];
        return rest.trim().split(/\s+/).filter(Boolean).length < 2 && (!before || before.heading);
      });
      if (bare.length > 0) {
        score -= 1;
        problems.push('Há período sem cargo ou empresa por perto.');
      }
    }
    out.push(
      criterion(
        'B',
        'Cargo, empresa e período',
        8,
        score,
        problems.join(' '),
        'Em cada experiência: “Cargo — Empresa | Jan/2025 – Atual”, sempre no mesmo formato.',
      ),
    );
  }

  const top = outline.slice(0, 8).map((l) => l.original);
  const firstLine = outline.find((l) => !l.heading)?.original ?? '';
  const body = text;
  const found = {
    nome: looksLikeName(firstLine) || top.slice(0, 3).some(looksLikeName),
    email: EMAIL.test(body),
    telefone: PHONE.test(body),
    cidade: CITY.test(body),
    linkedin: /linkedin/i.test(body),
    github: /github/i.test(body),
  };
  const points = { nome: 1.5, email: 1.5, telefone: 1, cidade: 1, linkedin: 1, github: 1 };
  const labels = {
    nome: 'nome na primeira linha',
    email: 'e-mail',
    telefone: 'telefone',
    cidade: 'cidade/UF',
    linkedin: 'LinkedIn',
    github: 'GitHub',
  };
  const lacking = (Object.keys(found) as (keyof typeof found)[]).filter((k) => !found[k]);
  const fromHeader =
    input.layout.format === 'docx' &&
    (EMAIL.test(input.layout.headerFooterText) || PHONE.test(input.layout.headerFooterText));
  out.push(
    criterion(
      'B',
      'Contato no corpo do documento',
      7,
      7 - lacking.reduce((sum, k) => sum + points[k], 0),
      lacking.length > 0
        ? `Não encontrei no texto: ${lacking.map((k) => labels[k]).join(', ')}.${fromHeader ? ' (Parte do contato está no cabeçalho/rodapé.)' : ''}`
        : null,
      'No topo, em texto: nome; cidade/UF; e-mail; telefone; linkedin.com/in/…; github.com/…',
    ),
  );
  return out;
}

function groupC({ text, lines }: Context): {
  criterios: AtsCriterion[];
  tecnologias: MatchItem[];
} {
  const out: AtsCriterion[] = [];

  const used = spellingsUsed(text);
  const wrong: string[] = [];
  const fixes: string[] = [];
  for (const spelling of SPELLINGS) {
    const forms = used.get(spelling.canonical);
    if (!forms) continue;
    const ok = new Set([spelling.canonical, ...(spelling.accepted ?? [])]);
    const bad = [...forms].filter((f) => !ok.has(f));
    if (bad.length > 0) {
      wrong.push(...bad);
      fixes.push(spelling.canonical);
    }
  }
  if (/(?<![.\w])JS\b/.test(text) && !used.has('JavaScript')) {
    wrong.push('JS');
    fixes.push('JavaScript');
  }
  if (/(?<![.\w])TS\b/.test(text) && !used.has('TypeScript')) {
    wrong.push('TS');
    fixes.push('TypeScript');
  }
  out.push(
    criterion(
      'C',
      'Termos técnicos padronizados',
      8,
      8 - 1.5 * fixes.length,
      wrong.length > 0 ? `Escritos fora do padrão: ${quote([...new Set(wrong)])}.` : null,
      `Use a grafia oficial, que é a que o recrutador digita na busca: ${list([...new Set(fixes)], 8)}.`,
    ),
  );

  // Links e e-mails não contam ("github.com/fulano" não é uso de Git).
  const plain = lines.map((l) => ({ ...l, norm: withoutLinks(l.norm) }));
  const norm = plain.map((l) => l.norm).join('\n');
  const tecnologias = COMPILED_SKILLS.filter(
    (s) => !NOT_SKILLS.has(s.name) && s.regex.test(norm),
  ).map((s) => scoreSkill(s, plain, 'exigido'));
  const listedOnly = tecnologias.filter((t) => t.nota < 1).map((t) => t.item);
  const ratio =
    tecnologias.length === 0
      ? 0
      : tecnologias.reduce((sum, t) => sum + t.nota, 0) / tecnologias.length;
  out.push(
    criterion(
      'C',
      'Competências mostradas em contexto',
      9,
      tecnologias.length === 0 ? 0 : 9 * ratio,
      tecnologias.length === 0
        ? 'Não encontrei tecnologias ou ferramentas conhecidas no texto.'
        : `Aparecem só na lista, sem um projeto ou experiência que mostre o uso: ${list(listedOnly, 8)}.`,
      `Para cada uma que você realmente usou, cite onde num bullet de experiência ou projeto (ex.: “Usei ${listedOnly[0] ?? 'a tecnologia'} para …”, se for verdade).`,
    ),
  );

  const items = descriptions(lines);
  const verbal = items.filter((d) => ACTION.test(d.norm) || ACHIEVEMENT.test(d.norm));
  const nominal = items.filter((d) => !verbal.includes(d) && NOMINAL.test(d.norm));
  const withMetric = items.filter((d) => METRIC.test(d.norm.replace(/\b(?:19|20)\d{2}\b/g, '')));
  const actionRatio =
    items.length === 0 ? 0 : (verbal.length + nominal.length * 0.5) / items.length;
  const actionScore =
    actionRatio >= 0.75
      ? 4
      : actionRatio >= 0.5
        ? 3
        : actionRatio >= 0.3
          ? 2
          : actionRatio > 0
            ? 1
            : 0;
  const metricScore =
    withMetric.length >= 3 ? 4 : withMetric.length === 2 ? 3 : withMetric.length === 1 ? 2 : 0;
  const examples = nominal
    .map((d) => verbForm(d.original))
    .filter((e): e is string => Boolean(e))
    .slice(0, 2);
  out.push(
    criterion(
      'C',
      'Verbos de ação',
      4,
      actionScore,
      items.length === 0
        ? 'Não encontrei descrições nas seções de Experiência ou Projetos.'
        : [
            `${verbal.length} de ${items.length} descrições dizem com um verbo o que você fez.`,
            nominal.length > 0 &&
              `${nominal.length} começam com substantivo (“Migração…”, “Automação…”) em vez de verbo (“Migrei…”, “Automatizei…”).`,
          ]
            .filter(Boolean)
            .join(' '),
      examples.length > 0
        ? `Comece cada bullet com um verbo no passado. Reformule assim, se for verdade: ${examples.join('; ')}.`
        : 'Comece cada bullet com um verbo no passado: “Desenvolvi…”, “Integrei…”, “Automatizei…”.',
    ),
  );
  out.push(
    criterion(
      'C',
      'Resultados com números',
      4,
      metricScore,
      items.length === 0
        ? 'Sem descrições de experiência ou projeto para medir.'
        : withMetric.length === 0
          ? 'Nenhuma descrição traz número (%, tempo, volume, usuários).'
          : `Só ${withMetric.length} de ${items.length} descrições trazem número (%, tempo, volume, usuários).`,
      'Onde for verdade, diga o tamanho do resultado; reformule assim, se for verdade: “Reduzi o tempo de resposta da API de X s para Y s”, “Atendi N usuários”.',
    ),
  );
  return { criterios: out, tecnologias };
}

function groupD({ input, text }: Context): AtsCriterion[] {
  const { layout } = input;
  const out: AtsCriterion[] = [];
  const words = text.split(/\s+/).filter(Boolean).length;
  const pages = layout.pages ?? (words > 1100 ? Math.ceil(words / 550) : null);
  out.push(
    criterion(
      'D',
      'Tamanho (1 a 2 páginas)',
      4,
      pages === null || pages <= 2 ? 4 : pages === 3 ? 1.5 : 0,
      pages !== null && pages > 2
        ? `${pages} páginas${layout.pages === null ? ' (estimado pelo número de palavras)' : ''}.`
        : null,
      'Corte para até 2 páginas: deixe o que tem a ver com as vagas que você busca.',
    ),
  );
  const min = layout.minFontPt;
  out.push(
    criterion(
      'D',
      'Fonte de 10 pt ou mais',
      3,
      min === null || min >= 9.75 ? 3 : min >= 8.75 ? 1.5 : 0,
      min !== null && min < 9.75
        ? `Parte relevante do texto está em ${String(min).replace('.', ',')} pt.`
        : null,
      'Use 10 a 12 pt no texto e 14 a 16 pt nos títulos.',
    ),
  );
  const layoutProblems = [
    layout.columns > 1 && 'várias colunas',
    layout.tables > 0 && 'tabela',
    layout.textBoxes > 0 && 'caixa de texto',
    layout.images > 0 && `${layout.images} imagem(ns) (foto, ícone ou logo: o ATS ignora)`,
  ].filter(Boolean) as string[];
  out.push(
    criterion(
      'D',
      'Layout simples',
      4,
      4 -
        (layout.columns > 1 ? 2 : 0) -
        (layout.tables > 0 ? 1 : 0) -
        (layout.textBoxes > 0 ? 1 : 0) -
        (layout.images > 0 ? 1 : 0),
      layoutProblems.length > 0 ? `Encontrei: ${layoutProblems.join(', ')}.` : null,
      'Uma coluna, sem tabelas nem caixas; foto é opcional, mas nenhuma informação pode estar só em imagem.',
    ),
  );
  const file = fileNameScore(input.fileName);
  out.push(
    criterion(
      'D',
      'Nome do arquivo',
      2,
      file.nota,
      file.problema,
      'Ex.: “Nome-Sobrenome-Curriculo-Desenvolvedor-Backend.pdf”.',
    ),
  );

  const visible = normalizeText(text).replace(/\s+/g, '');
  const hidden = layout.links
    .map(bareUrl)
    .filter((url) => url && !visible.includes(url.replace(/\s+/g, '')));
  const namedOnly = ['linkedin', 'github']
    .filter((site) => new RegExp(site, 'i').test(text))
    .filter((site) => !new RegExp(`${site}\\.com/`, 'i').test(text));
  const linkProblems = [
    hidden.length > 0 &&
      `Link escondido atrás de outra palavra (${list(hidden, 3)}): no papel e em muitos ATS o endereço some.`,
    namedOnly.length > 0 &&
      `${namedOnly.map((s) => (s === 'linkedin' ? 'LinkedIn' : 'GitHub')).join(' e ')} citado sem o endereço.`,
  ].filter(Boolean) as string[];
  out.push(
    criterion(
      'D',
      'Links em texto visível',
      2,
      2 - (hidden.length > 0 ? 1 : 0) - (namedOnly.length > 0 ? 1 : 0),
      linkProblems.join(' '),
      'Escreva o endereço por extenso: linkedin.com/in/seu-perfil e github.com/seu-usuario.',
    ),
  );
  return out;
}

function groupE({ text, lines, now }: Context): AtsCriterion[] {
  const out: AtsCriterion[] = [];
  const mistakes = spellingMistakes(text);
  out.push(
    criterion(
      'E',
      'Ortografia básica',
      4,
      4 - mistakes.length,
      mistakes.length > 0 ? `Possíveis erros: ${list(mistakes)}.` : null,
      'Corrija os acentos e palavras repetidas; o recrutador busca “experiência”, com acento.',
    ),
  );

  const used = spellingsUsed(text);
  const mixed = [...used.entries()]
    .filter(([, forms]) => forms.size > 1)
    .map(([canonical, forms]) => `${canonical} (${[...forms].join(' / ')})`);
  out.push(
    criterion(
      'E',
      'Siglas e tecnologias consistentes',
      3,
      3 - 1.5 * mixed.length,
      mixed.length > 0
        ? `A mesma tecnologia escrita de jeitos diferentes: ${list(mixed, 3)}.`
        : null,
      'Escolha uma grafia (a oficial) e use igual no currículo todo.',
    ),
  );

  const current = now.getFullYear() * 12 + now.getMonth();
  const problems: string[] = [];
  for (const range of dateRanges(lines)) {
    const start = monthIndex(range.start, false);
    if (range.start.invalidMonth || (range.end !== 'agora' && range.end.invalidMonth)) {
      problems.push(`mês inválido em “${range.text}”`);
    } else if (range.end !== 'agora' && monthIndex(range.end, true) < start) {
      problems.push(`fim antes do início em “${range.text}”`);
    } else if (start > current) {
      problems.push(`início no futuro em “${range.text}”`);
    }
  }
  for (const line of lines.filter((l) => l.section === 'formacao')) {
    if (!/\b(?:cursando|em andamento)\b/.test(line.norm)) continue;
    const years = [...line.norm.matchAll(/\b(?:19|20)\d{2}\b/g)].map((m) => Number(m[0]));
    const last = Math.max(0, ...years);
    if (last > 0 && last < now.getFullYear()) {
      problems.push(`curso “em andamento” com fim em ${last}`);
    }
  }
  out.push(
    criterion(
      'E',
      'Datas e cargos sem contradição',
      3,
      3 - 1.5 * problems.length,
      problems.length > 0 ? `Encontrei: ${list(problems, 3)}.` : null,
      'Confira as datas: início antes do fim, mês entre 1 e 12, previsão de conclusão no futuro.',
    ),
  );
  return out;
}

const NO_TEXT = 'O ATS não conseguiu ler texto no arquivo, então não há o que avaliar aqui.';

export function atsScan(input: AtsInput, now = new Date()): AtsReport {
  const text = input.text.replace(/\r\n?/g, '\n');
  const outline = resumeOutline(text);
  const lines = outline.filter((l) => !l.heading);
  const headings = outline.filter((l) => l.heading);
  const context: Context = {
    input,
    text,
    outline,
    lines,
    sections: new Set(headings.map((h) => h.section)),
    now,
  };

  const readable = (text.match(/\p{L}/gu) ?? []).length >= 80;
  const unreadable = (grupo: AtsGroupId) => [
    criterion(grupo, 'Sem texto para avaliar', GROUP_WEIGHTS[grupo], 0, NO_TEXT, null),
  ];
  const content = readable ? groupC(context) : { criterios: unreadable('C'), tecnologias: [] };
  const criterios = [
    ...groupA(context),
    ...(readable ? groupB(context) : unreadable('B')),
    ...content.criterios,
    ...groupD(context),
    ...(readable ? groupE(context) : unreadable('E')),
  ];
  const grupos = (Object.keys(GROUP_NAMES) as AtsGroupId[]).map((id) => ({
    id,
    nome: GROUP_NAMES[id],
    nota: half(criterios.filter((c) => c.grupo === id).reduce((sum, c) => sum + c.nota, 0)),
    peso: GROUP_WEIGHTS[id],
  }));
  const pontuacao = Math.round(grupos.reduce((sum, g) => sum + g.nota, 0));
  const correcoesRapidas = criterios
    .filter((c) => c.correcao && c.nota < c.peso)
    .map((c) => ({ texto: c.correcao ?? '', ganho: half(c.peso - c.nota) }))
    .sort((a, b) => b.ganho - a.ganho)
    .slice(0, 5);

  return {
    pontuacao,
    faixa: atsBandOf(pontuacao),
    grupos,
    criterios,
    correcoesRapidas,
    secoes: headings.map((h) => ({ tipo: h.section, titulo: h.original })),
    tecnologias: content.tecnologias,
    leitura: {
      formato: input.layout.format,
      paginas: input.layout.pages,
      colunas: input.layout.columns,
      fonte: input.layout.bodyFontPt,
      caracteres: text.trim().length,
    },
  };
}

/** Linhas do texto como o ATS lê, com os títulos de seção marcados e sem e-mail e telefone. */
export function robotView(text: string): { texto: string; secao?: ResumeSection }[] {
  return resumeOutline(text).map((line) => ({
    texto: redactContacts(line.original),
    secao: line.heading ? line.section : undefined,
  }));
}

/** O que fica guardado no currículo (entra no backup). */
export function atsSummary(report: AtsReport, scannedAt: Date) {
  return {
    scannedAt: scannedAt.toISOString(),
    pontuacao: report.pontuacao,
    grupos: report.grupos.map((g) => ({ id: g.id, nota: g.nota, peso: g.peso })),
    criterios: report.criterios.map((c) => ({
      ...c,
      problema: c.problema && redactContacts(c.problema),
      correcao: c.correcao && redactContacts(c.correcao),
    })),
    correcoesRapidas: report.correcoesRapidas.map((f) => ({
      ...f,
      texto: redactContacts(f.texto),
    })),
  };
}

export interface AtsJobComparison {
  empresa: string;
  cargo: string;
  percentual: number | null;
  faixa: string | null;
  naoEncontradas: string[];
}

/** JSON para copiar: sem e-mail nem telefone. */
export function atsReportJson(report: AtsReport, vaga?: AtsJobComparison): string {
  const data = {
    pontuacao: report.pontuacao,
    faixa: report.faixa,
    grupos: Object.fromEntries(
      report.grupos.map((g) => [g.id, { nome: g.nome, nota: g.nota, peso: g.peso }]),
    ),
    criterios: report.criterios.map((c) => ({
      grupo: c.grupo,
      criterio: c.criterio,
      nota: c.nota,
      peso: c.peso,
      problema: c.problema,
      correcao: c.correcao,
    })),
    correcoesRapidas: report.correcoesRapidas.map((f) => f.texto),
    secoes: report.secoes.map((s) => s.titulo),
    leitura: report.leitura,
    ...(vaga ? { vaga } : {}),
  };
  return redactContacts(JSON.stringify(data, null, 2));
}
