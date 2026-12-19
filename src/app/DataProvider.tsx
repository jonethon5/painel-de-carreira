import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  DEFAULT_SETTINGS,
  type Application,
  type Resume,
  type Settings,
  type Task,
} from '../domain/types';
import type { DataStore } from '../storage';
import { DataContext } from './contexts';

const INITIAL_SETTINGS: Settings = { ...DEFAULT_SETTINGS, updatedAt: new Date(0).toISOString() };

export function DataProvider({ store, children }: { store: DataStore; children: ReactNode }) {
  const [applications, setApplications] = useState<Application[] | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [resumes, setResumes] = useState<Resume[] | null>(null);

  useEffect(() => {
    const stops = [
      store.applications.watch(setApplications),
      store.tasks.watch(setTasks),
      store.settings.watch(setSettings),
      store.resumes.watch(setResumes),
    ];
    return () => stops.forEach((stop) => stop());
  }, [store]);

  const value = useMemo(
    () => ({
      store,
      applications: applications ?? [],
      tasks: tasks ?? [],
      resumes: resumes ?? [],
      settings: settings ?? INITIAL_SETTINGS,
      ready: applications !== null && tasks !== null && settings !== null && resumes !== null,
    }),
    [store, applications, tasks, settings, resumes],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
