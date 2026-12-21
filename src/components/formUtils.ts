/** Converte o retorno de um formulário em "undefined" quando o campo está vazio. */
export function emptyToUndefined(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

/** Mapa campo → primeira mensagem de erro, a partir dos issues do Zod. */
export function issuesToErrors(
  issues: readonly { path: readonly PropertyKey[]; message: string }[],
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? '');
    if (key && !errors[key]) errors[key] = issue.message;
    // Campos dentro de listas também ganham a chave completa: "phases.0.name".
    if (issue.path.length > 1) {
      const full = issue.path.map(String).join('.');
      if (!errors[full]) errors[full] = issue.message;
    }
  }
  return errors;
}

/** Número digitado (aceita vírgula): undefined se vazio, NaN se não for número. */
export function parseNumber(value: string): number | undefined {
  const trimmed = value.trim().replace(',', '.');
  if (trimmed === '') return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : Number.NaN;
}
