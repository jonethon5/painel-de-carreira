import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  DEFAULT_SETTINGS,
  type Application,
  type Assessment,
  type Discipline,
  type Exercise,
  type Gap,
  type Material,
  type Mistake,
  type Project,
  type Resume,
  type Settings,
  type Task,
  type Term,
  type Topic,
  type Track,
} from '../domain/types';
import type { DataStore } from '../storage';
import { DataContext } from './contexts';

const INITIAL_SETTINGS: Settings = { ...DEFAULT_SETTINGS, updatedAt: new Date(0).toISOString() };

export function DataProvider({ store, children }: { store: DataStore; children: ReactNode }) {
  const [applications, setApplications] = useState<Application[] | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [resumes, setResumes] = useState<Resume[] | null>(null);
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [topics, setTopics] = useState<Topic[] | null>(null);
  const [exercises, setExercises] = useState<Exercise[] | null>(null);
  const [terms, setTerms] = useState<Term[] | null>(null);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [mistakes, setMistakes] = useState<Mistake[] | null>(null);
  const [gaps, setGaps] = useState<Gap[] | null>(null);
  const [disciplines, setDisciplines] = useState<Discipline[] | null>(null);
  const [assessments, setAssessments] = useState<Assessment[] | null>(null);
  const [materials, setMaterials] = useState<Material[] | null>(null);

  useEffect(() => {
    const stops = [
      store.applications.watch(setApplications),
      store.tasks.watch(setTasks),
      store.settings.watch(setSettings),
      store.resumes.watch(setResumes),
      store.tracks.watch(setTracks),
      store.topics.watch(setTopics),
      store.exercises.watch(setExercises),
      store.terms.watch(setTerms),
      store.projects.watch(setProjects),
      store.mistakes.watch(setMistakes),
      store.gaps.watch(setGaps),
      store.disciplines.watch(setDisciplines),
      store.assessments.watch(setAssessments),
      store.materials.watch(setMaterials),
    ];
    return () => stops.forEach((stop) => stop());
  }, [store]);

  const value = useMemo(() => {
    const lists = [
      applications,
      tasks,
      resumes,
      tracks,
      topics,
      exercises,
      terms,
      projects,
      mistakes,
      gaps,
      disciplines,
      assessments,
      materials,
    ];
    return {
      store,
      applications: applications ?? [],
      tasks: tasks ?? [],
      resumes: resumes ?? [],
      tracks: tracks ?? [],
      topics: topics ?? [],
      exercises: exercises ?? [],
      terms: terms ?? [],
      projects: projects ?? [],
      mistakes: mistakes ?? [],
      gaps: gaps ?? [],
      disciplines: disciplines ?? [],
      assessments: assessments ?? [],
      materials: materials ?? [],
      settings: settings ?? INITIAL_SETTINGS,
      ready: settings !== null && lists.every((list) => list !== null),
    };
  }, [
    store,
    applications,
    tasks,
    settings,
    resumes,
    tracks,
    topics,
    exercises,
    terms,
    projects,
    mistakes,
    gaps,
    disciplines,
    assessments,
    materials,
  ]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
