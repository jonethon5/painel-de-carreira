import { Navigate, Route, Routes } from 'react-router-dom';
import { ApplicationsPage } from '../features/applications/ApplicationsPage';
import { CalendarPage } from '../features/calendar/CalendarPage';
import { ResumesPage } from '../features/resumes/ResumesPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { TasksPage } from '../features/tasks/TasksPage';
import { Layout } from './Layout';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="candidaturas" element={<ApplicationsPage />} />
        <Route path="curriculos" element={<ResumesPage />} />
        <Route path="tarefas" element={<TasksPage />} />
        <Route path="calendario" element={<CalendarPage />} />
        <Route path="ajustes" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
