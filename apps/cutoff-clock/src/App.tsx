import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@x10/shared/runtime';

import { AboutPage } from './pages/AboutPage';
import { AlmanacPage } from './pages/AlmanacPage';
import { ChimePage } from './pages/ChimePage';
import { EscapementPage } from './pages/EscapementPage';
import { HomePage } from './pages/HomePage';
import { RewindPage } from './pages/RewindPage';
import { WindingKeyPage } from './pages/WindingKeyPage';

export function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <AppShell immersive>
            <HomePage />
          </AppShell>
        }
      />
      <Route
        path="/winding-key"
        element={
          <AppShell wide>
            <WindingKeyPage />
          </AppShell>
        }
      />
      <Route
        path="/escapement"
        element={
          <AppShell wide>
            <EscapementPage />
          </AppShell>
        }
      />
      <Route
        path="/chime"
        element={
          <AppShell wide>
            <ChimePage />
          </AppShell>
        }
      />
      <Route
        path="/almanac"
        element={
          <AppShell>
            <AlmanacPage />
          </AppShell>
        }
      />
      <Route
        path="/rewind"
        element={
          <AppShell wide>
            <RewindPage />
          </AppShell>
        }
      />
      <Route
        path="/about"
        element={
          <AppShell>
            <AboutPage />
          </AppShell>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
