import { createContext, useContext } from 'react';
import type {
  Application,
  Assessment,
  Discipline,
  Exercise,
  Gap,
  Material,
  Mistake,
  Project,
  Resume,
  Settings,
  Task,
  Term,
  Topic,
  Track,
} from '../domain/types';
import type { DataStore } from '../storage';

export interface DataState {
  store: DataStore;
  applications: Application[];
  tasks: Task[];
  resumes: Resume[];
  tracks: Track[];
  topics: Topic[];
  exercises: Exercise[];
  terms: Term[];
  projects: Project[];
  mistakes: Mistake[];
  gaps: Gap[];
  disciplines: Discipline[];
  assessments: Assessment[];
  materials: Material[];
  settings: Settings;
  ready: boolean;
}

export const DataContext = createContext<DataState | null>(null);

export function useData(): DataState {
  const value = useContext(DataContext);
  if (!value) throw new Error('useData precisa estar dentro de <DataProvider>.');
  return value;
}

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

export const ConfirmContext = createContext<((options: ConfirmOptions) => Promise<boolean>) | null>(
  null,
);

/** Abre um alerta de confirmação e resolve com a escolha. */
export function useConfirm() {
  const value = useContext(ConfirmContext);
  if (!value) throw new Error('useConfirm precisa estar dentro de <ConfirmProvider>.');
  return value;
}

export const ToastContext = createContext<((message: string) => void) | null>(null);

export function useToast() {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast precisa estar dentro de <ToastProvider>.');
  return value;
}
