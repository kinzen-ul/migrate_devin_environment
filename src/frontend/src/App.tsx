import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/layout/Layout';
import { MigrationPage } from './pages/MigrationPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Navigate to="/playbooks" replace />} />
          <Route path="/:tab" element={<MigrationPage />} />
          <Route path="*" element={<Navigate to="/playbooks" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
