import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import Shell from './components/Shell';
import { api } from './lib/api';
import { useToast } from './ui';
import Cases from './pages/Cases';
import CaseLayout from './pages/CaseLayout';
import Overview from './pages/Overview';
import CallsPage from './pages/Calls';
import MapPage from './pages/MapPage';
import GraphPage from './pages/Graph';
import Explorer from './pages/Explorer';
import Evidence from './pages/Evidence';

export default function App() {
  return (
    <BrowserRouter>
      <Root />
    </BrowserRouter>
  );
}

function Root() {
  const [cases, setCases] = useState(null);
  const toast = useToast();
  const refresh = useCallback(() => { api.cases().then(setCases).catch(() => setCases([])); }, []);
  useEffect(refresh, [refresh]);

  return (
    <Routes>
      <Route path="/" element={
        <Framed cases={cases} toast={toast}>
          <Cases onChanged={refresh} toast={toast.push} />
        </Framed>} />
      <Route path="/case/:caseId" element={
        <FramedCase cases={cases} toast={toast}>
          <CaseLayout toast={toast.push} onChanged={refresh} />
        </FramedCase>}>
        <Route index element={<Overview />} />
        <Route path="calls" element={<CallsPage />} />
        <Route path="map" element={<MapPage />} />
        <Route path="graph" element={<GraphPage />} />
        <Route path="explorer" element={<Explorer />} />
        <Route path="evidence" element={<Evidence />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

const Framed = ({ cases, toast, children }) => (
  <Shell cases={cases} toast={toast.view}>{children}</Shell>
);

function FramedCase({ cases, toast, children }) {
  const { caseId } = useParams();
  return <Shell cases={cases} caseId={caseId} toast={toast.view}>{children}</Shell>;
}
