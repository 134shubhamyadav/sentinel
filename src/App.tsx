import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SentinelProvider } from './context/SentinelContext';
import { AppLayout } from './layouts/AppLayout';
import { AssistantPage } from './pages/AssistantPage';
import { ComplaintsPage } from './pages/ComplaintsPage';
import { EducationPage } from './pages/EducationPage';
import { OverviewPage } from './pages/OverviewPage';
import { PayeeVerificationPage } from './pages/PayeeVerificationPage';
import { ScamDetectionPage } from './pages/ScamDetectionPage';
import { SettingsPage } from './pages/SettingsPage';
import { TransactionsPage } from './pages/TransactionsPage';

function LogoutRedirect() {
  return <Navigate to="/" replace />;
}

export default function App() {
  return (
    <SentinelProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/logout" element={<LogoutRedirect />} />
          <Route element={<AppLayout />}>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/assistant" element={<AssistantPage />} />
            <Route path="/scam-detection" element={<ScamDetectionPage />} />
            <Route path="/payee-verification" element={<PayeeVerificationPage />} />
            <Route path="/complaints" element={<ComplaintsPage />} />
            <Route path="/transactions" element={<TransactionsPage />} />
            <Route path="/education" element={<EducationPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </SentinelProvider>
  );
}
