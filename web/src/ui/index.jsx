import { useEffect, useRef, useState } from 'react';
import { X, Loader2, Inbox, AlertTriangle } from 'lucide-react';

/* ── Panel ───────────────────────────────────────────────────────── */
export function Panel({ title, hint, actions, children, pad = true, className = '', style }) {
  return (
    <section className={className} style={{
      background: 'var(--surface-1)', border: '1px solid var(--border)',
      borderRadius: 'var(--radius)', boxShadow: 'var(--shadow)',
      display: 'flex', flexDirection: 'column', minWidth: 0, ...style,
    }}>
      {(title || actions) && (
        <header style={{
          display: 'flex', alignItems: 'flex-start', gap: 12,
          padding: '13px 16px', borderBottom: '1px solid var(--grid)',
        }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            {title && <h2 style={{ fontSize: 13.5 }}>{title}</h2>}
            {hint && <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--text-muted)',
                                 maxWidth: 640 }}>{hint}</p>}
          </div>
          {actions}
        </header>
      )}
      <div style={{ padding: pad ? 16 : 0, flex: 1, minWidth: 0 }}>{children}</div>
    </section>
  );
}

/* ── Button ──────────────────────────────────────────────────────── */
const VARIANTS = {
  primary: { bg: 'var(--series-1)', fg: '#fff', bd: 'transparent' },
  default: { bg: 'var(--surface-1)', fg: 'var(--text-primary)', bd: 'var(--border-strong)' },
  subtle:  { bg: 'transparent', fg: 'var(--text-secondary)', bd: 'transparent' },
  danger:  { bg: 'transparent', fg: 'var(--status-critical)', bd: 'var(--border-strong)' },
};
export function Button({ variant = 'default', size = 'md', icon: Icon, children,
                         active, style, as: As = 'button', ...rest }) {
  const v = VARIANTS[active ? 'primary' : variant] ?? VARIANTS.default;
  const pad = size === 'sm' ? '4px 9px' : size === 'lg' ? '9px 16px' : '6px 12px';
  return (
    <As {...rest} style={{
      textDecoration: 'none',
      display: 'inline-flex', alignItems: 'center', gap: 6, justifyContent: 'center',
      background: v.bg, color: v.fg, border: `1px solid ${v.bd}`,
      borderRadius: 'var(--radius-sm)', padding: pad,
      fontSize: size === 'sm' ? 12 : 13, fontWeight: 500,
      cursor: rest.disabled ? 'not-allowed' : 'pointer',
      opacity: rest.disabled ? 0.5 : 1, whiteSpace: 'nowrap', ...style,
    }}>
      {Icon && <Icon size={size === 'sm' ? 13 : 15} strokeWidth={2} />}
      {children}
    </As>
  );
}

/* ── Stat tile ───────────────────────────────────────────────────── */
export function Stat({ label, value, sub, icon: Icon, accent, tone }) {
  const colour = tone ? `var(--status-${tone})` : accent ? 'var(--conf-answered)' : 'var(--text-primary)';
  return (
    <div style={{
      background: 'var(--surface-1)', border: '1px solid var(--border)',
      borderRadius: 'var(--radius)', boxShadow: 'var(--shadow)', padding: '13px 15px',
      display: 'flex', gap: 12, alignItems: 'flex-start', minWidth: 0,
    }}>
      {Icon && (
        <span style={{ width: 30, height: 30, borderRadius: 8, flex: 'none',
                       background: 'var(--surface-sunken)', display: 'grid', placeItems: 'center',
                       color: 'var(--text-muted)' }}>
          <Icon size={15} strokeWidth={2} />
        </span>
      )}
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 10.5, color: 'var(--text-muted)', textTransform: 'uppercase',
                      letterSpacing: '.06em', fontWeight: 600 }}>{label}</div>
        <div className="tnum" style={{ fontSize: 23, fontWeight: 600, lineHeight: 1.15,
                                       marginTop: 3, color: colour }}>{value}</div>
        {sub && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2,
                              overflow: 'hidden', textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap' }}>{sub}</div>}
      </div>
    </div>
  );
}

/* ── Badge ───────────────────────────────────────────────────────── */
export function Badge({ children, tone, dot }) {
  const c = tone ? `var(--status-${tone})` : 'var(--text-secondary)';
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5,
      padding: '2px 8px', borderRadius: 20, color: c,
      background: 'var(--surface-sunken)', border: '1px solid var(--border)',
      whiteSpace: 'nowrap', fontWeight: 500,
    }}>
      {dot && <span style={{ width: 6, height: 6, borderRadius: '50%', background: c }} />}
      {children}
    </span>
  );
}

/* ── Segmented control ───────────────────────────────────────────── */
export function Segmented({ value, onChange, options, size = 'md' }) {
  return (
    <div style={{ display: 'inline-flex', gap: 2, padding: 2, borderRadius: 'var(--radius-sm)',
                  background: 'var(--surface-sunken)', border: '1px solid var(--border)' }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} onClick={() => onChange(o.value)} style={{
            background: on ? 'var(--surface-1)' : 'transparent',
            color: on ? 'var(--text-primary)' : 'var(--text-muted)',
            border: 'none', borderRadius: 5,
            padding: size === 'sm' ? '3px 9px' : '4px 11px',
            fontSize: size === 'sm' ? 11.5 : 12.5, cursor: 'pointer',
            fontWeight: on ? 600 : 500, boxShadow: on ? 'var(--shadow)' : 'none',
            display: 'inline-flex', alignItems: 'center', gap: 5,
          }}>
            {o.icon && <o.icon size={13} />}{o.label}
            {o.count != null && (
              <span className="tnum" style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ── Field ───────────────────────────────────────────────────────── */
export const inputStyle = {
  background: 'var(--surface-1)', color: 'var(--text-primary)',
  border: '1px solid var(--border-strong)', borderRadius: 'var(--radius-sm)',
  padding: '7px 10px', fontSize: 13, width: '100%',
};
export function Field({ label, hint, children }) {
  return (
    <label style={{ display: 'block' }}>
      <span style={{ display: 'block', fontSize: 12, fontWeight: 500,
                     color: 'var(--text-secondary)', marginBottom: 5 }}>{label}</span>
      {children}
      {hint && <span style={{ display: 'block', fontSize: 11, color: 'var(--text-muted)',
                              marginTop: 4 }}>{hint}</span>}
    </label>
  );
}

/* ── Table ───────────────────────────────────────────────────────── */
export function Table({ columns, rows, rowKey, onRowClick, empty = 'Nothing to show.', maxHeight }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <div style={{ overflow: 'auto', maxHeight, borderRadius: 'var(--radius-sm)' }}>
      <table style={{ borderCollapse: 'separate', borderSpacing: 0, width: '100%',
                      minWidth: columns.reduce((a, c) => a + (c.min ?? 100), 0) }}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} style={{
                position: 'sticky', top: 0, zIndex: 1, textAlign: c.align ?? 'left',
                background: 'var(--surface-1)', borderBottom: '1px solid var(--grid)',
                padding: '0 12px 8px 0', fontSize: 10.5, fontWeight: 600,
                color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.05em',
                whiteSpace: 'nowrap',
              }}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={rowKey ? rowKey(r) : i}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                style={{ cursor: onRowClick ? 'pointer' : 'default' }}
                onMouseEnter={(e) => { if (onRowClick) e.currentTarget.style.background = 'var(--surface-2)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
              {columns.map((c) => (
                <td key={c.key} style={{
                  padding: '8px 12px 8px 0', borderBottom: '1px solid var(--grid)',
                  fontSize: 12.5, textAlign: c.align ?? 'left',
                  verticalAlign: 'top', ...(c.style ?? {}),
                }}>{c.render ? c.render(r) : r[c.key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ── States ──────────────────────────────────────────────────────── */
export function Empty({ children, icon: Icon = Inbox, action }) {
  return (
    <div style={{ display: 'grid', placeItems: 'center', gap: 10, padding: '40px 20px',
                  textAlign: 'center', color: 'var(--text-muted)' }}>
      <Icon size={26} strokeWidth={1.5} />
      <div style={{ fontSize: 13 }}>{children}</div>
      {action}
    </div>
  );
}
export function Spinner({ label = 'Loading…' }) {
  return (
    <div style={{ display: 'grid', placeItems: 'center', gap: 10, padding: '48px 20px',
                  color: 'var(--text-muted)', fontSize: 13 }}>
      <Loader2 size={20} style={{ animation: 'spin 1s linear infinite' }} />
      {label}
    </div>
  );
}
export function ErrorState({ children }) {
  return (
    <div style={{ display: 'grid', placeItems: 'center', gap: 10, padding: '40px 20px',
                  textAlign: 'center', color: 'var(--status-critical)', fontSize: 13 }}>
      <AlertTriangle size={24} strokeWidth={1.7} />
      {children}
    </div>
  );
}

/* ── Modal ───────────────────────────────────────────────────────── */
export function Modal({ title, onClose, children, width = 460 }) {
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    ref.current?.querySelector('input,textarea,button')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div onMouseDown={onClose} style={{
      position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.42)',
      display: 'grid', placeItems: 'center', padding: 20,
    }}>
      <div ref={ref} className="fade-in" onMouseDown={(e) => e.stopPropagation()}
           role="dialog" aria-modal="true" aria-label={title}
           style={{ width, maxWidth: '100%', maxHeight: '86vh', overflowY: 'auto',
                    background: 'var(--surface-1)', border: '1px solid var(--border)',
                    borderRadius: 'var(--radius)', boxShadow: 'var(--shadow-lg)' }}>
        <header style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px',
                         borderBottom: '1px solid var(--grid)' }}>
          <h3 style={{ fontSize: 14, flex: 1 }}>{title}</h3>
          <button onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none',
                   cursor: 'pointer', color: 'var(--text-muted)', display: 'grid' }}>
            <X size={17} />
          </button>
        </header>
        <div style={{ padding: 16 }}>{children}</div>
      </div>
    </div>
  );
}

/* ── Toast ───────────────────────────────────────────────────────── */
export function useToast() {
  const [toasts, setToasts] = useState([]);
  const push = (msg, tone = 'good') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  };
  const view = (
    <div style={{ position: 'fixed', right: 18, bottom: 18, zIndex: 3000,
                  display: 'grid', gap: 8, justifyItems: 'end' }}>
      {toasts.map((t) => (
        <div key={t.id} className="fade-in" style={{
          background: 'var(--surface-1)', border: '1px solid var(--border)',
          borderLeft: `3px solid var(--status-${t.tone})`, borderRadius: 'var(--radius-sm)',
          boxShadow: 'var(--shadow-lg)', padding: '9px 14px', fontSize: 13, maxWidth: 380,
        }}>{t.msg}</div>
      ))}
    </div>
  );
  return { push, view };
}
