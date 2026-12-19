/** Tema escolhido neste aparelho: automático (segue o sistema), claro ou escuro. */
export type ThemePreference = 'system' | 'light' | 'dark';

const KEY = 'painel-de-carreira:tema';

export function getThemePreference(): ThemePreference {
  const value = localStorage.getItem(KEY);
  return value === 'light' || value === 'dark' ? value : 'system';
}

export function setThemePreference(pref: ThemePreference): void {
  if (pref === 'system') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, pref);
  applyTheme();
}

const media = () => window.matchMedia('(prefers-color-scheme: dark)');

export function applyTheme(): void {
  const pref = getThemePreference();
  const dark = pref === 'dark' || (pref === 'system' && media().matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', dark ? '#101012' : '#ffffff');
}

/** Aplica o tema e acompanha mudanças do sistema. */
export function initTheme(): void {
  applyTheme();
  media().addEventListener('change', applyTheme);
}
