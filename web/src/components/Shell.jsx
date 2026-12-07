import { NavLink, useParams, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard, PhoneCall, Map as MapIcon, Share2, Table2, ShieldCheck,
  FolderOpen, ChevronDown, Sun, Moon, MonitorSmartphone, Radar,
} from 'lucide-react';

const NAV = [
  { to: '',          label: 'Overview',   Icon: LayoutDashboard, end: true },
  { to: 'calls',     label: 'Calls',      Icon: PhoneCall },
  { to: 'map',       label: 'Movement',   Icon: MapIcon },
  { to: 'graph',     label: 'Link graph', Icon: Share2 },
  { to: 'explorer',  label: 'Explorer',   Icon: Table2 },
  { to: 'evidence',  label: 'Evidence',   Icon: ShieldCheck },
];

export default function Shell({ cases, caseId, children, toast }) {
  const nav = useNavigate();
  const kase = cases?.find((c) => String(c.id) === String(caseId));

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'var(--rail-w) 1fr', height: '100%' }}>
      <aside style={{ background: 'var(--rail)', color: 'var(--rail-text)',
                      display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <div style={{ padding: '16px 16px 12px', display: 'flex', alignItems: 'center', gap: 9 }}>
          <span style={{ width: 28, height: 28, borderRadius: 8, background: 'var(--series-1)',
                         display: 'grid', placeItems: 'center', color: '#fff', flex: 'none' }}>
            <Radar size={16} strokeWidth={2.4} />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ color: 'var(--rail-text-on)', fontWeight: 600, fontSize: 13.5,
                          lineHeight: 1.2 }}>IPDR Analyzer</div>
            <div style={{ fontSize: 10.5, opacity: 0.65 }}>Investigation Suite</div>
          </div>
        </div>

        <CasePicker cases={cases} kase={kase} onPick={(id) => nav(`/case/${id}`)}
                    onAll={() => nav('/')} />

        {caseId && (
          <nav style={{ padding: '4px 8px', display: 'grid', gap: 2 }}>
            {NAV.map(({ to, label, Icon, end }) => (
              <NavLink key={label} to={`/case/${caseId}/${to}`} end={end}
                       style={({ isActive }) => ({
                         display: 'flex', alignItems: 'center', gap: 10,
                         padding: '7px 10px', borderRadius: 'var(--radius-sm)',
                         textDecoration: 'none', fontSize: 13, fontWeight: 500,
                         color: isActive ? 'var(--rail-text-on)' : 'var(--rail-text)',
                         background: isActive ? 'var(--rail-active)' : 'transparent',
                       })}>
                <Icon size={16} strokeWidth={2} />{label}
              </NavLink>
            ))}
          </nav>
        )}

        <div style={{ marginTop: 'auto', padding: 12 }}>
          <NavLink to="/" style={({ isActive }) => ({
            display: 'flex', alignItems: 'center', gap: 9, padding: '7px 10px',
            borderRadius: 'var(--radius-sm)', textDecoration: 'none', fontSize: 12.5,
            color: isActive ? 'var(--rail-text-on)' : 'var(--rail-text)',
            background: isActive ? 'var(--rail-hover)' : 'transparent',
          })}>
            <FolderOpen size={15} /> All cases
          </NavLink>
          <ThemeToggle />
        </div>
      </aside>

      <main style={{ overflowY: 'auto', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {children}
      </main>
      {toast}
    </div>
  );
}

function CasePicker({ cases, kase, onPick, onAll }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const close = () => setOpen(false);
    if (open) document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [open]);

  return (
    <div style={{ padding: '4px 12px 12px', position: 'relative' }}>
      <button onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }} style={{
        width: '100%', display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left',
        background: 'var(--rail-hover)', color: 'var(--rail-text-on)', border: 'none',
        borderRadius: 'var(--radius-sm)', padding: '8px 10px', cursor: 'pointer', fontSize: 12.5,
      }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 10, opacity: 0.6, textTransform: 'uppercase',
                        letterSpacing: '.06em' }}>Case</div>
          <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        fontWeight: 500 }}>
            {kase ? kase.name : 'None selected'}
          </div>
        </div>
        <ChevronDown size={14} style={{ opacity: 0.7, flex: 'none' }} />
      </button>

      {open && (
        <div className="fade-in" onClick={(e) => e.stopPropagation()} style={{
          position: 'absolute', left: 12, right: 12, top: '100%', zIndex: 50,
          background: 'var(--surface-1)', color: 'var(--text-primary)',
          border: '1px solid var(--border)', borderRadius: 'var(--radius)',
          boxShadow: 'var(--shadow-lg)', maxHeight: 320, overflowY: 'auto', padding: 5,
        }}>
          {(cases ?? []).map((c) => (
            <button key={c.id} onClick={() => { onPick(c.id); setOpen(false); }} style={{
              width: '100%', textAlign: 'left', background: 'transparent', border: 'none',
              padding: '7px 9px', borderRadius: 6, cursor: 'pointer', fontSize: 12.5,
              color: 'inherit',
            }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'var(--surface-2)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}>
              <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap' }}>{c.name}</div>
              <div className="tnum" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {Number(c.records).toLocaleString('en-IN')} records · {c.files} file{c.files === 1 ? '' : 's'}
              </div>
            </button>
          ))}
          <button onClick={() => { onAll(); setOpen(false); }} style={{
            width: '100%', textAlign: 'left', background: 'transparent',
            border: 'none', borderTop: '1px solid var(--grid)', marginTop: 4,
            padding: '8px 9px', cursor: 'pointer', fontSize: 12.5, color: 'var(--series-1)',
            fontWeight: 500,
          }}>Manage all cases…</button>
        </div>
      )}
    </div>
  );
}

function ThemeToggle() {
  const [theme, setTheme] = useState(
    () => new URLSearchParams(location.search).get('theme')
       || localStorage.getItem('theme') || 'system');
  useEffect(() => {
    if (theme === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  const opts = [
    { v: 'light', Icon: Sun }, { v: 'dark', Icon: Moon }, { v: 'system', Icon: MonitorSmartphone },
  ];
  return (
    <div style={{ display: 'flex', gap: 2, marginTop: 8, padding: 3,
                  background: 'var(--rail-hover)', borderRadius: 'var(--radius-sm)' }}>
      {opts.map(({ v, Icon }) => (
        <button key={v} onClick={() => setTheme(v)} aria-label={v} title={v} style={{
          flex: 1, display: 'grid', placeItems: 'center', padding: '5px 0', border: 'none',
          borderRadius: 5, cursor: 'pointer',
          background: theme === v ? 'rgba(255,255,255,0.13)' : 'transparent',
          color: theme === v ? 'var(--rail-text-on)' : 'var(--rail-text)',
        }}>
          <Icon size={14} />
        </button>
      ))}
    </div>
  );
}

/** Page header used by every workspace view. */
export function PageHeader({ title, subtitle, actions, children }) {
  return (
    <header style={{ padding: '18px 22px 0' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <h1 style={{ fontSize: 19 }}>{title}</h1>
          {subtitle && <div style={{ fontSize: 12.5, color: 'var(--text-secondary)',
                                     marginTop: 3 }}>{subtitle}</div>}
        </div>
        {actions && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{actions}</div>}
      </div>
      {children}
    </header>
  );
}

export const Page = ({ children }) => (
  <div style={{ padding: '16px 22px 40px', display: 'grid', gap: 16, minWidth: 0 }}>{children}</div>
);
