import { useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { PhoneCall, PhoneMissed, Radio, Download } from 'lucide-react';
import { Panel, Segmented, Table, Badge, Empty, Button, Stat } from '../ui';
import { PageHeader, Page } from '../components/Shell';
import CallTimeline from '../components/CallTimeline';
import { dur, num, istDayLabel, istTime, istFull } from '../lib/format';

const CLASSES = [
  { value: 'answered',   label: 'Answered',   icon: PhoneCall },
  { value: 'attempt',    label: 'Attempt',    icon: PhoneMissed },
  { value: 'signalling', label: 'Signalling', icon: Radio },
  { value: 'all',        label: 'All' },
];

export default function Calls() {
  const { calls } = useOutletContext();
  const [cls, setCls] = useState('answered');
  const rows = useMemo(
    () => calls.filter((c) => cls === 'all' || c.confidence === cls), [calls, cls]);

  const counts = useMemo(() => calls.reduce((a, c) => {
    a[c.confidence] = (a[c.confidence] || 0) + 1; return a;
  }, {}), [calls]);
  const answered = calls.filter((c) => c.confidence === 'answered');
  const longest = answered.reduce((m, c) => (c.duration_s > (m?.duration_s ?? 0) ? c : m), null);

  const exportCsv = () => {
    const head = ['start_ist', 'duration_s', 'app', 'confidence', 'lat', 'lon', 'cgi', 'relay_ips'];
    const lines = rows.map((c) => [
      istFull(c.started_at), c.duration_s, c.app, c.confidence,
      c.lat ?? '', c.lon ?? '', c.cgi ?? '', (c.relay_ips || []).join(' '),
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
    const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `calls-${cls}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const columns = [
    { key: 'day', header: 'Day', min: 70, render: (c) => istDayLabel(c.started_at) },
    { key: 'time', header: 'Start (IST)', min: 90,
      render: (c) => <span className="tnum">{istTime(c.started_at)}</span> },
    { key: 'dur', header: 'Duration', min: 84, align: 'right',
      render: (c) => <b className="tnum">{dur(c.duration_s)}</b> },
    { key: 'app', header: 'App', min: 150, render: (c) => c.app },
    { key: 'conf', header: 'Class', min: 96,
      render: (c) => <Badge tone={c.confidence === 'answered' ? 'good' : undefined} dot>
        {c.confidence}</Badge> },
    { key: 'loc', header: 'Location', min: 130,
      render: (c) => <span className="tnum" style={{ color: 'var(--text-secondary)' }}>
        {c.lat != null ? `${(+c.lat).toFixed(4)}, ${(+c.lon).toFixed(4)}` : '—'}</span> },
    { key: 'relays', header: 'Relay IPs (for requisition)', min: 230,
      render: (c) => (
        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {(c.relay_ips || []).slice(0, 2).join(', ')}
          {c.relay_count > 2 && ` +${c.relay_count - 2}`}
        </span>
      ) },
  ];

  return (
    <>
      <PageHeader title="Calls"
        subtitle="VoIP sessions reconstructed from STUN/TURN relay traffic."
        actions={<Button icon={Download} onClick={exportCsv}>Export CSV</Button>} />
      <Page>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(168px,1fr))',
                      gap: 12 }}>
          <Stat icon={PhoneCall} label="Answered" value={num(counts.answered ?? 0)}
                sub="sustained relay traffic" accent />
          <Stat icon={PhoneMissed} label="Attempts" value={num(counts.attempt ?? 0)}
                sub="rang, not picked up" />
          <Stat icon={Radio} label="Signalling" value={num(counts.signalling ?? 0)}
                sub="single flow only" />
          <Stat icon={PhoneCall} label="Longest call"
                value={longest ? dur(longest.duration_s) : '—'}
                sub={longest ? istFull(longest.started_at).split(',')[0] : ''} />
        </div>

        <Panel title="Call timeline" hint="One lane per day; bar height is call duration.">
          {calls.length ? <CallTimeline calls={calls} /> : <Empty>No VoIP sessions detected.</Empty>}
        </Panel>

        <Panel title="Call log"
               hint="Relay IPs plus the session window are what a TSP requisition needs to name the B-party."
               actions={<Segmented value={cls} onChange={setCls} size="sm"
                          options={CLASSES.map((c) => ({ ...c, count: c.value === 'all'
                            ? calls.length : (counts[c.value] ?? 0) }))} />}>
          <Table columns={columns} rows={rows} rowKey={(c) => c.id} maxHeight={520}
                 empty="No calls in this class." />
        </Panel>
      </Page>
    </>
  );
}
