/**
 * Realce de sintaxe simples para o editor de exercícios, sem bibliotecas.
 * Serve para linguagens parecidas com C (Java, JavaScript, TypeScript, C#, Kotlin, Go, PHP),
 * para Python e para SQL (PostgreSQL, MySQL). Não é um analisador: só separa comentários, textos, números, palavras-chave,
 * tipos e chamadas de função, o suficiente para as cores parecerem as do VS Code.
 */

export type TokenKind =
  | 'plain'
  | 'comment'
  | 'string'
  | 'number'
  | 'keyword'
  | 'control'
  | 'type'
  | 'function'
  | 'variable'
  | 'decorator';

export interface Token {
  kind: TokenKind;
  text: string;
}

export type CodeLanguage = 'c-like' | 'python' | 'sql';

const CONTROL = new Set(
  `if else for while do switch case default break continue return try catch finally throw
  throws yield await elif except raise pass with match when foreach in of`.split(/\s+/),
);

const KEYWORDS = new Set(
  `abstract assert boolean byte char class const double enum extends final float implements
  import instanceof int interface long native new package private protected public short static
  strictfp super synchronized this transient void volatile var let function async export from
  as typeof delete type namespace declare readonly keyof unknown any never string number
  bigint symbol undefined null true false record sealed permits non-sealed def lambda None
  True False and or not is global nonlocal del self cls fun val object data struct func
  using virtual override out ref get set`.split(/\s+/),
);

/** SQL: palavras-chave sem diferença de maiúsculas (select = SELECT). */
const SQL_KEYWORDS = new Set(
  `select from where and or not insert into values update set delete create table alter drop
  index unique primary key foreign references join inner left right full outer cross on as
  group by order having limit offset distinct union all in is null like ilike between exists
  case when then else end begin commit rollback transaction for share nowait skip locked
  returning default constraint check trigger function returns language execute procedure
  before after each row view with asc desc true false if replace cascade restrict add column
  rename to grant revoke declare return new old do nothing conflict lateral over partition`.split(
    /\s+/,
  ),
);

const SQL_TYPES = new Set(
  `serial bigserial smallint integer int bigint text varchar char character boolean bool
  numeric decimal real double precision date time timestamp timestamptz interval uuid json
  jsonb money bytea`.split(/\s+/),
);

/** Linguagem do realce pelo nome da trilha. */
export function languageFor(trackName: string | undefined): CodeLanguage {
  const name = trackName ?? '';
  if (/python/i.test(name)) return 'python';
  if (/sql|postgres|mysql|sqlite|mariadb|banco/i.test(name)) return 'sql';
  return 'c-like';
}

/**
 * Nome do arquivo mostrado no topo do editor, com a extensão da linguagem.
 * Java, Kotlin e C# usam maiúscula, como o nome da classe (Solucao.java).
 */
export function fileNameFor(trackName: string | undefined, base = 'solucao'): string {
  const name = (trackName ?? '').toLowerCase();
  const Base = base.charAt(0).toUpperCase() + base.slice(1);
  if (/typescript|\bts\b/.test(name)) return `${base}.ts`;
  if (/javascript|node|react|\bjs\b/.test(name)) return `${base}.js`;
  if (/kotlin/.test(name)) return `${Base}.kt`;
  if (/java/.test(name)) return `${Base}.java`;
  if (/python/.test(name)) return `${base}.py`;
  if (/c#|csharp|\.net/.test(name)) return `${Base}.cs`;
  if (/\bgo\b|golang/.test(name)) return `${base}.go`;
  if (/php/.test(name)) return `${base}.php`;
  if (/sql|postgres|mysql|sqlite|mariadb|banco/.test(name)) return `${base}.sql`;
  return `${base}.txt`;
}

const C_RULES: [TokenKind, RegExp][] = [
  ['comment', /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y],
  ['string', /"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|`(?:\\.|[^`\\])*`?/y],
];

const PY_RULES: [TokenKind, RegExp][] = [
  ['comment', /#[^\n]*/y],
  [
    'string',
    /"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|[fFrRbB]?"(?:\\.|[^"\\\n])*"?|[fFrRbB]?'(?:\\.|[^'\\\n])*'?/y,
  ],
];

const SQL_RULES: [TokenKind, RegExp][] = [
  ['comment', /--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y],
  ['string', /'(?:''|[^'])*'?/y],
];

const NUMBER = /(?:0[xX][\da-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)[lLfFdDmMnN]?(?![\w$])/y;
const WORD = /[A-Za-z_$][\w$]*/y;
const DECORATOR = /@[A-Za-z_][\w.]*/y;
const SPACE = /[ \t]+|\n/y;

function match(regex: RegExp, code: string, at: number): string | null {
  regex.lastIndex = at;
  const found = regex.exec(code);
  return found ? found[0] : null;
}

export function tokenize(code: string, language: CodeLanguage = 'c-like'): Token[] {
  const rules = language === 'python' ? PY_RULES : language === 'sql' ? SQL_RULES : C_RULES;
  const tokens: Token[] = [];
  const push = (kind: TokenKind, text: string) => {
    const last = tokens[tokens.length - 1];
    if (last && last.kind === kind && kind === 'plain') last.text += text;
    else tokens.push({ kind, text });
  };

  let at = 0;
  outer: while (at < code.length) {
    for (const [kind, regex] of rules) {
      const text = match(regex, code, at);
      if (text) {
        push(kind, text);
        at += text.length;
        continue outer;
      }
    }
    const space = match(SPACE, code, at);
    if (space) {
      push('plain', space);
      at += space.length;
      continue;
    }
    const decorator = match(DECORATOR, code, at);
    if (decorator) {
      push('decorator', decorator);
      at += decorator.length;
      continue;
    }
    const number = match(NUMBER, code, at);
    if (number && !/[\w$]/.test(code[at - 1] ?? '')) {
      push('number', number);
      at += number.length;
      continue;
    }
    const word = match(WORD, code, at);
    if (word) {
      const rest = code.slice(at + word.length);
      let kind: TokenKind = 'variable';
      if (language === 'sql') {
        const lower = word.toLowerCase();
        if (SQL_TYPES.has(lower)) kind = 'type';
        else if (SQL_KEYWORDS.has(lower)) kind = 'keyword';
        else if (/^\s*\(/.test(rest)) kind = 'function';
        push(kind, word);
        at += word.length;
        continue;
      }
      if (CONTROL.has(word)) kind = 'control';
      else if (KEYWORDS.has(word)) kind = 'keyword';
      else if (/^\s*\(/.test(rest)) kind = 'function';
      else if (/^[A-Z]/.test(word)) kind = 'type';
      push(kind, word);
      at += word.length;
      continue;
    }
    push('plain', code.charAt(at));
    at += 1;
  }
  return tokens;
}

/** Tokens por linha, quebrando os que atravessam linhas (comentários e textos longos). */
export function tokenizeLines(code: string, language: CodeLanguage = 'c-like'): Token[][] {
  let current: Token[] = [];
  const lines: Token[][] = [current];
  for (const token of tokenize(code, language)) {
    token.text.split('\n').forEach((part, i) => {
      if (i > 0) {
        current = [];
        lines.push(current);
      }
      if (part) current.push({ kind: token.kind, text: part });
    });
  }
  return lines;
}
