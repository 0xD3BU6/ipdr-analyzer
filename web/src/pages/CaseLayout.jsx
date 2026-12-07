import { Outlet, useParams, useNavigate } from 'react-router-dom';
import { useEffect, useState, useCallback } from 'react';
import { Upload } from 'lucide-react';
import { api } from '../lib/api';
import { Spinner, ErrorState, Empty, Button } from '../ui';
import { Page } from '../components/Shell';

/**
 * Loads everything a case workspace needs once, then hands it to the child
 * route via context. Views stay dumb and instant to switch between.
 */
export default function CaseLayout({ toast, onChanged }) {
  const { caseId } = useParams();
  const nav = useNavigate();
  const [state, setState] = useState({ loading: true, data: null, error: null });

  const load = useCallback(() => {
    let dead = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    Promise.all([
      api.summary(caseId), api.calls(caseId), api.activity(caseId),
      api.apps(caseId), api.towers(caseId), api.graph(caseId), api.map(caseId),
    ])
      .then(([summary, calls, activity, apps, towers, graph, map]) => {
        if (!dead) setState({ loading: false, error: null,
          data: { summary, calls, activity, apps, towers, graph, map } });
      })
      .catch((e) => { if (!dead) setState({ loading: false, data: null, error: e.message }); });
    return () => { dead = true; };
  }, [caseId]);

  useEffect(load, [load]);

  if (state.loading) return <Spinner label="Loading case…" />;
  if (state.error) return <Page><ErrorState>{state.error}</ErrorState></Page>;

  const { summary } = state.data;

  // A case with no data can only sensibly do one thing: import.
  if (summary.events === 0) {
    return (
      <Page>
        <Empty icon={Upload}
               action={<Button variant="primary" icon={Upload}
                               onClick={() => nav(`/case/${caseId}/evidence`)}>
                         Import IPDR files</Button>}>
          <b>{summary.name}</b> has no records yet.
        </Empty>
      </Page>
    );
  }

  return (
    <Outlet context={{
      ...state.data, caseId, toast,
      reload: () => { load(); onChanged?.(); },
    }} />
  );
}
