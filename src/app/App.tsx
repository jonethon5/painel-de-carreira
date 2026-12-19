import { BrowserRouter } from 'react-router-dom';
import { createDataStore } from '../storage';
import { AppRoutes } from './AppRoutes';
import { ConfirmProvider } from './ConfirmProvider';
import { DataProvider } from './DataProvider';
import { ToastProvider } from './ToastProvider';

const store = createDataStore();

export function App() {
  return (
    <DataProvider store={store}>
      <ToastProvider>
        <ConfirmProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </ConfirmProvider>
      </ToastProvider>
    </DataProvider>
  );
}
