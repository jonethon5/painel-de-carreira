import { createContext, useContext } from 'react';

export interface LayoutState {
  openSidebar: () => void;
  openSearch: () => void;
}

export const LayoutContext = createContext<LayoutState | null>(null);

export function useLayout(): LayoutState {
  const value = useContext(LayoutContext);
  if (!value) throw new Error('useLayout precisa estar dentro do <Layout>.');
  return value;
}
