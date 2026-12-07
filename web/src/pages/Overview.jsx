import { useMemo } from 'react';
import { useOutletContext, Link } from 'react-router-dom';
import {
  Database, PhoneCall, Timer, HardDrive, RadioTower, Globe, ArrowRight, AlertTriangle,
} from 'lucide-react';
import { Panel, Stat, Badge, Empty, Button } from '../ui';
import { PageHeader, Page } from '../components/Shell';
import { ActivityChart, CategoryBars } from '../components/Charts';
import CallTimeline from '../components/CallTimeline';
import { bytes, dur, num, istFull } from '../lib/format';

export default function Overview() {
  const { summary: s, calls, activity, apps, caseId } = useOutletContext();
  const file = s.files?.[0];

  const categories = useMemo(() => {
    const m = new Map();
    for (const a of apps) m.set(a.category, (m.get(a.category) || 0) + a.events);
    return [...m.entries()].map(([category, events]) => ({ category, events }))
      .sort((a, b) => b.events - a.events).slice(0, 7);
  }, [apps]);
  const catTotal = categories.reduce((t, r) => t + r.events, 0);
  const unresolved = apps.filter((a) => a.org === 'Unresolved').reduce((t, a) => t + a.events, 0);
  const totalDest = apps.reduce((t, a) => t + a.events, 0);

  return (
    <>
      <PageHeader title={s.name}
        subtitle={<>
          Target <b className="tnum">{file?.target_msisdn}</b> · {file?.operator}
          {s.crime_no && <> · FIR {s.crime_no}</>}
          {' · '}{istFull(s.first_event).split(',')[0]} → {istFull(s.last_event).split(',')[0]}
        </>} />
      <Page>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(168px,1fr))',
                      gap: 12 }}>
          <Stat icon={Database}   label="Records"       value={num(s.events)}
                sub={`${num(s.sessions)} data sessions`} />
          <Stat icon={PhoneCall}  label="Answered calls" value={num(s.calls.answered)}
                sub={`of ${s.calls.total} attempts`} accent />
          <Stat icon={Timer}      label="Call time"      value={dur(s.calls.answered_secs)}
                sub="total, answered" />
          <Stat icon={HardDrive}  label="Data used"      value={bytes(s.total_bytes)}
                sub={`↑ ${bytes(s.up_bytes)}  ↓ ${bytes(s.down_bytes)}`} />
          <Stat icon={RadioTower} label="Towers"         value={num(s.towers)}
                sub={`${s.circles} circle${s.circles > 1 ? 's' : ''}`} />
          <Stat icon={Globe}      label="Destinations"   value={num(s.dest_ips)}
                sub="unique IPs" />
        </div>

        <Panel title="Reconstructed VoIP calls"
               hint="Derived from STUN/TURN relay flows — the only trace an end-to-end encrypted call leaves in IPDR."
               actions={<Button as={Link} to={`/case/${caseId}/calls`}
                                icon={ArrowRight} size="sm">Call log</Button>}>
          {calls.length ? <CallTimeline calls={calls} /> : <Empty>No VoIP sessions detected.</Empty>}
        </Panel>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(340px,1fr))',
                      gap: 16, alignItems: 'start' }}>
          <Panel title="Activity" hint="IPDR events per hour (IST).">
            <ActivityChart data={activity} />
          </Panel>
          <Panel title="Where the traffic went"
                 hint="Destination IPs resolved to a service category."
                 actions={unresolved / totalDest > 0.1
                   ? <Badge tone="warning" dot>
                       {Math.round((unresolved / totalDest) * 100)}% unresolved</Badge>
                   : null}>
            <CategoryBars rows={categories} total={catTotal} />
            <SocialEndpoints apps={apps} />
          </Panel>
        </div>
      </Page>
    </>
  );
}

function SocialEndpoints({ apps }) {
  const rows = apps.filter((a) => a.category === 'Social Media')
    .sort((a, b) => b.events - a.events).slice(0, 3);
  if (!rows.length) return null;
  return (
    <div style={{ marginTop: 15, paddingTop: 13, borderTop: '1px solid var(--grid)' }}>
      <div style={{ fontSize: 11.5, fontWeight: 600, marginBottom: 7 }}>
        Social / messaging endpoints
      </div>
      {rows.map((a) => (
        <div key={a.org + a.app} style={{ display: 'flex', justifyContent: 'space-between',
                                          fontSize: 12.5, marginTop: 5,
                                          color: 'var(--text-secondary)' }}>
          <span>{a.org} — {a.app}</span>
          <span className="tnum" style={{ color: 'var(--text-muted)' }}>{num(a.events)}</span>
        </div>
      ))}
    </div>
  );
}
