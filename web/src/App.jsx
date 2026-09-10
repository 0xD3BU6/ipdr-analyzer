import { useEffect, useMemo, useState } from 'react';
import CallTimeline from './components/CallTimeline';
import LinkGraph from './components/LinkGraph';
import CaseMap from './components/CaseMap';
import { ActivityChart, CategoryBars } from './components/Charts';
import { bytes, dur, istFull, istTime, istDayLabel, num } from './lib/format';

const api = (p) => fetch(`/api${p}`).then((r) => {
  if (!r.ok) throw new Error(`${p} -> ${r.status}`);
  return r.json();
});

export default function App() {
  const [caseId, setCaseId] = useState(null);
  const [cases, setCases] = useState([]);
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  // ?theme=light|dark forces a mode - handy for print/export screenshots.
  const [theme, setTheme] = useState(
    () => new URLSearchParams(location.search).get('theme')
       || localStorage.getItem('theme') || 'system'
  );

  useEffect(() => {
    if (theme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    api('/cases').then((cs) => { setCases(cs); setCaseId(cs[0]?.id ?? null); }).catch((e) => setErr(e.message));
  }, []);

  useEffect(() => {
    if (!caseId) return;
    setD(null);
    Promise.all([
      api(`/cases/${caseId}/summary`),
      api(`/cases/${caseId}/calls`),
      api(`/cases/${caseId}/activity`),
      api(`/cases/${caseId}/apps`),
      api(`/cases/${caseId}/towers`),
      api(`/cases/${caseId}/graph`),
      api(`/cases/${caseId}/map`),
    ]).then(([summary, calls, activity, apps, towers, graph, map]) =>
      setD({ summary, calls, activity, apps, towers, graph, map })
    ).catch((e) => setErr(e.message));
  }, [caseId]);

  if (err) return <Shell><Note tone="critical">API error: {err}. Is the server running on :4000?</Note></Shell>;
  if (!d) return <Shell><Note>Loading case…</Note></Shell>;

  const { summary: s, calls, activity, apps, towers, graph, map } = d;
  const file = s.files?.[0];

  return (
    <Shell>
      <header style={{ display: 'flex', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginBottom: 22 }}>
        <div style={{ flex: 1, minWidth: 260 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', letterSpacing: '.06em', textTransform: 'uppercase' }}>
            IPDR Analyzer
          </div>
          <h1 style={{ fontSize: 24, marginTop: 3 }}>{s.name}</h1>
          <div style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 5 }}>
            Target <b style={{ fontVariantNumeric: 'tabular-nums' }}>{file?.target_msisdn}</b>
            {' · '}{file?.operator}
            {' · '}{istFull(s.first_event).replace(', ', ' ')} → {istFull(s.last_event).split(', ')[0]}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {cases.length > 1 && (
            <select value={caseId} onChange={(e) => setCaseId(e.target.value)} style={selStyle}>
              {cases.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
          <select value={theme} onChange={(e) => setTheme(e.target.value)} style={selStyle} aria-label="Theme">
            <option value="system">Auto</option><option value="light">Light</option><option value="dark">Dark</option>
          </select>
        </div>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(148px,1fr))', gap: 12, marginBottom: 22 }}>
        <Tile label="Records" value={num(s.events)} sub={`${num(s.sessions)} sessions`} />
        <Tile label="Answered calls" value={num(s.calls.answered)} sub={`of ${s.calls.total} attempts`} accent />
        <Tile label="Call time" value={dur(s.calls.answered_secs)} sub="total, answered" />
        <Tile label="Data used" value={bytes(s.total_bytes)} sub={`↑ ${bytes(s.up_bytes)} ↓ ${bytes(s.down_bytes)}`} />
        <Tile label="Towers" value={num(s.towers)} sub={`${s.circles} circle${s.circles > 1 ? 's' : ''}`} />
        <Tile label="Destinations" value={num(s.dest_ips)} sub="unique IPs" />
      </div>

      <Card title="Reconstructed VoIP calls"
            hint="Derived from STUN/TURN relay flows — the only trace an end-to-end encrypted call leaves in IPDR.">
        <CallTimeline calls={calls} />
      </Card>

      <div style={{ marginTop: 16 }}>
        <Card title="Movement & geofence"
              hint="Tower positions, the chronological movement trail, and where each call was placed. Draw a circle anywhere to ask whether the target was there.">
          <CaseMap data={map} caseId={caseId} />
        </Card>
      </div>

      <div style={{ marginTop: 16 }}>
        <Card title="Link graph"
              hint="Subscriber, device, services, towers and NAT addresses as one network. Shape is the node type; colour groups them into subject / endpoint / place.">
          <LinkGraph data={graph} />
        </Card>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(340px,1fr))',
                    gap: 16, marginTop: 16, alignItems: 'start' }}>
        <Card title="Activity" hint="IPDR events per hour (IST).">
          <ActivityChart data={activity} />
        </Card>
        <Card title="Where the traffic went" hint="Destination IPs resolved to service category.">
          <CategoryTable apps={apps} />
        </Card>
      </div>

      <div style={{ marginTop: 16 }}>
        <Card title="Call log" hint="Every reconstructed session. Relay IPs are what a TSP requisition needs to unmask the B-party.">
          <CallTable calls={calls} />
        </Card>
      </div>

      <div style={{ marginTop: 16 }}>
        <Card title="Evidence" hint="Chain of custody for every imported file.">
          {s.files.map((f) => (
            <div key={f.id} style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'grid', gap: 3 }}>
              <div><b style={{ color: 'var(--text-primary)' }}>{f.filename}</b> — {num(f.row_count)} records
                {f.rejected_count > 0 && <span style={{ color: 'var(--text-muted)' }}> ({f.rejected_count} non-data rows skipped)</span>}
              </div>
              <div style={{ fontFamily: 'ui-monospace,monospace', fontSize: 11, color: 'var(--text-muted)', wordBreak: 'break-all' }}>
                sha256 {f.sha256}
              </div>
            </div>
          ))}
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 10 }}>
            {num(towers.length)} geo-located towers · all timestamps converted IST (UTC+05:30) → UTC on import
          </div>
        </Card>
      </div>
    </Shell>
  );
}

const selStyle = {
  background: 'var(--surface-1)', color: 'var(--text-primary)', border: '1px solid var(--border)',
  borderRadius: 8, padding: '6px 9px', fontSize: 13, fontFamily: 'inherit',
};

const Shell = ({ children }) => (
  <div style={{ maxWidth: 1180, margin: '0 auto', padding: '26px 20px 60px' }}>{children}</div>
);

const Note = ({ children, tone }) => (
  <div style={{ padding: 16, color: tone === 'critical' ? 'var(--status-critical)' : 'var(--text-secondary)' }}>
    {children}
  </div>
);

function Card({ title, hint, children }) {
  return (
    <section style={{ background: 'var(--surface-1)', border: '1px solid var(--border)',
                      borderRadius: 'var(--radius)', boxShadow: 'var(--shadow)', padding: '16px 18px 18px' }}>
      <h2 style={{ fontSize: 14 }}>{title}</h2>
      {hint && <p style={{ margin: '4px 0 14px', fontSize: 12, color: 'var(--text-muted)', maxWidth: 620 }}>{hint}</p>}
      {children}
    </section>
  );
}

function Tile({ label, value, sub, accent }) {
  return (
    <div style={{ background: 'var(--surface-1)', border: '1px solid var(--border)',
                  borderRadius: 'var(--radius)', boxShadow: 'var(--shadow)', padding: '13px 15px' }}>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.05em' }}>
        {label}
      </div>
      <div style={{ fontSize: 26, fontWeight: 600, marginTop: 4, lineHeight: 1.1,
                    color: accent ? 'var(--conf-answered)' : 'var(--text-primary)' }}>{value}</div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>{sub}</div>
    </div>
  );
}

function CategoryTable({ apps }) {
  const rows = useMemo(() => {
    const m = new Map();
    for (const a of apps) m.set(a.category, (m.get(a.category) || 0) + a.events);
    return [...m.entries()].map(([category, events]) => ({ category, events }))
      .sort((a, b) => b.events - a.events).slice(0, 8);
  }, [apps]);
  const total = rows.reduce((s, r) => s + r.events, 0);
  const social = apps.filter((a) => a.category === 'Social Media')
    .sort((a, b) => b.events - a.events).slice(0, 3);
  return (
    <>
      <CategoryBars rows={rows} total={total} />
      {social.length > 0 && (
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--grid)', fontSize: 12,
                      color: 'var(--text-secondary)' }}>
          <b style={{ color: 'var(--text-primary)' }}>Social/messaging endpoints</b>
          {social.map((a) => (
            <div key={a.org + a.app} style={{ display: 'flex', justifyContent: 'space-between', marginTop: 5 }}>
              <span>{a.org} — {a.app}</span>
              <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text-muted)' }}>{num(a.events)}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function CallTable({ calls }) {
  const [only, setOnly] = useState('answered');
  const rows = calls.filter((c) => only === 'all' || c.confidence === only);
  const th = { textAlign: 'left', fontWeight: 600, fontSize: 11, color: 'var(--text-muted)',
               textTransform: 'uppercase', letterSpacing: '.05em', padding: '0 10px 8px 0' };
  const td = { padding: '7px 10px 7px 0', borderTop: '1px solid var(--grid)', fontSize: 12,
               fontVariantNumeric: 'tabular-nums', verticalAlign: 'top' };
  return (
    <>
      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        {['answered', 'attempt', 'signalling', 'all'].map((k) => (
          <button key={k} onClick={() => setOnly(k)} style={{
            background: only === k ? 'var(--series-1)' : 'transparent',
            color: only === k ? '#fff' : 'var(--text-secondary)',
            border: '1px solid ' + (only === k ? 'transparent' : 'var(--border)'),
            borderRadius: 7, padding: '4px 11px', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit',
            textTransform: 'capitalize',
          }}>{k}</button>
        ))}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 620 }}>
          <thead><tr>
            <th style={th}>Day</th><th style={th}>Start (IST)</th><th style={th}>Duration</th>
            <th style={th}>App</th><th style={th}>Location</th><th style={th}>Relay IPs</th>
          </tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td style={td}>{istDayLabel(c.started_at)}</td>
                <td style={td}>{istTime(c.started_at)}</td>
                <td style={{ ...td, fontWeight: 600 }}>{dur(c.duration_s)}</td>
                <td style={{ ...td, fontVariantNumeric: 'normal' }}>{c.app}</td>
                <td style={td}>{c.lat != null ? `${(+c.lat).toFixed(4)}, ${(+c.lon).toFixed(4)}` : '—'}</td>
                <td style={{ ...td, color: 'var(--text-muted)', fontFamily: 'ui-monospace,monospace', fontSize: 11 }}>
                  {(c.relay_ips || []).slice(0, 2).join(', ')}
                  {c.relay_count > 2 && ` +${c.relay_count - 2}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <Note>No calls in this class.</Note>}
    </>
  );
}
