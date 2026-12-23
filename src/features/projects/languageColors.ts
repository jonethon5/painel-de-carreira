/**
 * Cores das linguagens como o GitHub mostra (quem usa o GitHub já reconhece). O nome e o
 * percentual aparecem sempre ao lado: a cor nunca é a única pista.
 */
const COLORS: Record<string, string> = {
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Java: '#b07219',
  Python: '#3572a5',
  HTML: '#e34c26',
  CSS: '#663399',
  SCSS: '#c6538c',
  Shell: '#89e051',
  PowerShell: '#3b6ea5',
  Batchfile: '#c1f12e',
  Dockerfile: '#384d54',
  Go: '#00add8',
  Rust: '#dea584',
  'C#': '#178600',
  'C++': '#f34b7d',
  C: '#555555',
  PHP: '#4f5d95',
  Ruby: '#701516',
  Kotlin: '#a97bff',
  Swift: '#f05138',
  Dart: '#00b4ab',
  Vue: '#41b883',
  Svelte: '#ff3e00',
  Astro: '#ff5a03',
  PLpgSQL: '#336790',
  TSQL: '#e38c00',
  SQL: '#e38c00',
  'Jupyter Notebook': '#da5b0b',
  EJS: '#a91e50',
  Handlebars: '#f7931e',
  Makefile: '#427819',
  Lua: '#5a5ad6',
  Elixir: '#6e4a7e',
  MDX: '#fcb32c',
};

/** Sem cor conhecida (e "Outras"): cinza. */
const FALLBACK = '#8d8d96';

export const languageColor = (name: string) => COLORS[name] ?? FALLBACK;
