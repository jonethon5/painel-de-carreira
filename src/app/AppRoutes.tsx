import { Navigate, Route, Routes } from 'react-router-dom';
import { ApplicationsPage } from '../features/applications/ApplicationsPage';
import { CalendarPage } from '../features/calendar/CalendarPage';
import { CollegePage } from '../features/college/CollegePage';
import { DisciplinePage } from '../features/college/DisciplinePage';
import { ResumeAtsPage } from '../features/resumes/ResumeAtsPage';
import { ResumesPage } from '../features/resumes/ResumesPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { TasksPage } from '../features/tasks/TasksPage';
import { GapsPage } from '../features/learning/GapsPage';
import { LearningPage } from '../features/learning/LearningPage';
import { MistakesPage } from '../features/learning/MistakesPage';
import { ReviewPage } from '../features/learning/ReviewPage';
import { ExercisePage } from '../features/learning/ExercisePage';
import {
  OldExerciseRedirect,
  OldTopicExercisesRedirect,
} from '../features/learning/ExerciseRedirects';
import { TermPage } from '../features/learning/TermPage';
import { TermsPage } from '../features/learning/TermsPage';
import { TopicPage } from '../features/learning/TopicPage';
import { TrackPage } from '../features/learning/TrackPage';
import { ProjectPage } from '../features/projects/ProjectPage';
import { ProjectsPage } from '../features/projects/ProjectsPage';
import { Layout } from './Layout';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="candidaturas" element={<ApplicationsPage />} />
        <Route path="curriculos" element={<ResumesPage />} />
        <Route path="curriculos/:resumeId/ats" element={<ResumeAtsPage />} />
        <Route path="tarefas" element={<TasksPage />} />
        <Route path="aprendizado" element={<LearningPage />} />
        <Route path="aprendizado/trilha/:trackId" element={<TrackPage />} />
        <Route path="aprendizado/topico/:topicId" element={<TopicPage />} />
        <Route path="aprendizado/exercicio/:exerciseId" element={<ExercisePage />} />
        {/* Endereços antigos, de quando os exercícios ficavam dentro do tópico. */}
        <Route
          path="aprendizado/topico/:topicId/exercicios"
          element={<OldTopicExercisesRedirect />}
        />
        <Route
          path="aprendizado/topico/:topicId/exercicios/:exerciseId"
          element={<OldExerciseRedirect />}
        />
        <Route path="aprendizado/revisao" element={<ReviewPage />} />
        <Route path="aprendizado/termos" element={<TermsPage />} />
        <Route path="aprendizado/termos/:termId" element={<TermPage />} />
        <Route path="aprendizado/lacunas" element={<GapsPage />} />
        <Route path="aprendizado/erros" element={<MistakesPage />} />
        <Route path="projetos" element={<ProjectsPage />} />
        <Route path="projetos/:projectId" element={<ProjectPage />} />
        <Route path="faculdade" element={<CollegePage />} />
        <Route path="faculdade/:disciplineId" element={<DisciplinePage />} />
        <Route path="calendario" element={<CalendarPage />} />
        <Route path="ajustes" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
