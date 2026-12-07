import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Filter } from 'lucide-react';
import { api } from '../lib/api';
import { Panel, Table, Button, Badge, Spinner, ErrorState, Segmented } from '../ui';
import { PageHeader, Page } from '../components/Shell';
import { istFull, num } from '../lib/format';

const PAGE = 100;

export default function Explorer() {
  const { caseId, summary } = useOutletContext();
  const [offset, setOffset] = useState(0);
  const [noDns, setNoDns] = useState('1');
  const [state, setState] = useState({ loading: true, rows: [], error: null });

  useEffect(() => {
    let dead = false;
    setState((s) => ({ ...s, loading: true }));
    api.events(caseId, { limit: PAGE, offset, noDns: noDns === '1' })
      .then((rows) => !dead && setState({ loading: false, rows, error: null }))
      .catch((e) => !dead && setState({ loading: false, rows: [], error: e.message }));
    return () => { dead = true; };
  }, [caseId, offset, noDns]);

  useEffect(() => { setOffset(0); }, [noDns]);

  const columns = [
    { key: 't', header: 'Time (IST)', min: 156, style: { whiteSpace: 'nowrap' },
      render: (r) => <span className="tnum">{istFull(r.event_start).replace(' 2026,', '')}</span> },
    { key: 'dst', header: 'Destination', min: 168,
      render: (r) => <span className="mono" style={{ fontSize: 11 }}>{r.dest_ip ?? '—'}</span> },
    { key: 'port', header: 'Port', min: 60, align: 'right',
      render: (r) => <span className="tnum">{r.dest_port ?? '—'}</span> },
    { key: 'svc', header: 'Service', min: 120,
      render: (r) => r.port_service ?? '—' },
    { key: 'org', header: 'Organisation', min: 190,
      style: { maxWidth: 230 },
      render: (r) => r.dest_org
        ? <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
               title={`${r.dest_org} · ${r.dest_app ?? ''}`}>
            {r.dest_org}{r.dest_app && r.dest_app !== r.dest_org
              && <span style={{ color: 'var(--text-muted)' }}> · {r.dest_app}</span>}
          </div>
        : <span style={{ color: 'var(--text-muted)' }}>unresolved</span> },
    { key: 'cat', header: 'Category', min: 118,
      render: (r) => r.is_voip ? <Badge tone="good" dot>VoIP</Badge>
                   : r.dest_category ?? '—' },
    { key: 'nat', header: 'NAT source', min: 190, style: { whiteSpace: 'nowrap' },
      render: (r) => (
        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {r.src_public_ip ? `${r.src_public_ip}:${r.src_public_port ?? '—'}` : '—'}
        </span>
      ) },
    { key: 'cgi', header: 'Cell', min: 168, style: { whiteSpace: 'nowrap' },
      render: (r) => <span className="mono" style={{ fontSize: 11,
                       color: 'var(--text-muted)' }}>{r.cgi ?? '—'}</span> },
  ];

  const total = summary.events;
  return (
    <>
      <PageHeader title="Explorer"
        subtitle="Every IPDR record with its destination resolved. DNS is hidden by default — it is 45% of a typical file and rarely the lead." />
      <Page>
        <Panel pad={false}
          title={`${num(total)} records`}
          actions={
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <Segmented size="sm" value={noDns} onChange={setNoDns} options={[
                { value: '1', label: 'Hide DNS', icon: Filter },
                { value: '0', label: 'Show all' },
              ]} />
              <span className="tnum" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {num(offset + 1)}–{num(offset + state.rows.length)}
              </span>
              <Button size="sm" icon={ChevronLeft} disabled={offset === 0}
                      onClick={() => setOffset((o) => Math.max(0, o - PAGE))} />
              <Button size="sm" icon={ChevronRight} disabled={state.rows.length < PAGE}
                      onClick={() => setOffset((o) => o + PAGE)} />
            </div>
          }>
          {state.loading ? <Spinner /> : state.error ? <ErrorState>{state.error}</ErrorState>
            : <div style={{ padding: '0 16px 16px' }}>
                <Table columns={columns} rows={state.rows} maxHeight="calc(100vh - 300px)" />
              </div>}
        </Panel>
      </Page>
    </>
  );
}
