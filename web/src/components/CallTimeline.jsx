import { useEffect, useMemo, useRef, useState } from 'react';
import { istDayKey, istDayLabel, istHourFraction, istFull, dur } from '../lib/format';

const CONF = {
  answered:   { label: 'Answered',   fill: 'var(--conf-answered)' },
  attempt:    { label: 'Attempt',    fill: 'var(--conf-attempt)' },
  signalling: { label: 'Signalling', fill: 'var(--conf-signalling)' },
};
const ORDER = ['answered', 'attempt', 'signalling'];

const PAD = { l: 66, r: 18, t: 10, b: 26 };
const LANE_H = 78;
const LANE_GAP = 10;
const BAR_W = 7;
const MIN_H = 5;

/**
 * One lane per day, x = hour of day (IST).
 * Bar height encodes call duration; colour encodes confidence.
 * Real durations (<3 min) are invisible against a 24h axis, so duration is
 * deliberately moved to the height channel rather than drawn to scale in x.
 */
export default function CallTimeline({ calls }) {
  const wrapRef = useRef(null);
  const [w, setW] = useState(900);
  const [hover, setHover] = useState(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const days = useMemo(() => {
    const m = new Map();
    for (const c of calls) {
      const k = istDayKey(c.started_at);
      if (!m.has(k)) m.set(k, { key: k, label: istDayLabel(c.started_at), calls: [] });
      m.get(k).calls.push(c);
    }
    return [...m.values()].sort((a, b) => a.key.localeCompare(b.key));
  }, [calls]);

  const maxDur = Math.max(30, ...calls.map((c) => c.duration_s));
  const plotW = Math.max(320, w - PAD.l - PAD.r);
  const height = PAD.t + days.length * (LANE_H + LANE_GAP) - LANE_GAP + PAD.b;
  const x = (h) => PAD.l + (h / 24) * plotW;
  const barH = (d) => MIN_H + (Math.sqrt(d / maxDur) || 0) * (LANE_H - MIN_H - 8);

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <svg width="100%" height={height} viewBox={`0 0 ${Math.max(w, 360)} ${height}`} role="img"
           aria-label="Reconstructed VoIP calls by hour of day">
        {/* hour gridlines - solid hairlines, recessive */}
        {Array.from({ length: 25 }, (_, h) => h).filter((h) => h % 3 === 0).map((h) => (
          <g key={h}>
            <line x1={x(h)} x2={x(h)} y1={PAD.t} y2={height - PAD.b}
                  stroke="var(--grid)" strokeWidth="1" />
            <text x={x(h)} y={height - PAD.b + 16} textAnchor="middle"
                  fill="var(--text-muted)" fontSize="11" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {String(h).padStart(2, '0')}
            </text>
          </g>
        ))}

        {days.map((d, i) => {
          const top = PAD.t + i * (LANE_H + LANE_GAP);
          const base = top + LANE_H;
          return (
            <g key={d.key}>
              <text x={PAD.l - 12} y={base - 4} textAnchor="end" fill="var(--text-secondary)"
                    fontSize="12" fontWeight="600">{d.label}</text>
              <text x={PAD.l - 12} y={base + 11} textAnchor="end" fill="var(--text-muted)" fontSize="10">
                {d.calls.length} calls
              </text>
              <line x1={PAD.l} x2={PAD.l + plotW} y1={base} y2={base}
                    stroke="var(--axis)" strokeWidth="1" />
              {d.calls.map((c) => {
                const cx = x(istHourFraction(c.started_at));
                const h = barH(c.duration_s);
                const on = hover?.id === c.id;
                return (
                  <rect key={c.id} x={cx - BAR_W / 2} y={base - h} width={BAR_W} height={h}
                        rx="3.5" fill={CONF[c.confidence].fill}
                        stroke="var(--surface-1)" strokeWidth="2"
                        opacity={hover && !on ? 0.45 : 1}
                        style={{ cursor: 'pointer', transition: 'opacity .12s' }}
                        onMouseEnter={() => setHover({ ...c, cx, cy: base - h })}
                        onMouseLeave={() => setHover(null)} />
                );
              })}
            </g>
          );
        })}
      </svg>

      {hover && (
        <div role="tooltip" style={{
          position: 'absolute', left: Math.min(Math.max(hover.cx - 110, 4), Math.max(w - 236, 4)),
          top: Math.max(hover.cy - 96, 0), width: 232, pointerEvents: 'none',
          background: 'var(--surface-1)', border: '1px solid var(--border)',
          borderRadius: 'var(--radius)', boxShadow: 'var(--shadow)', padding: '10px 12px', zIndex: 5,
        }}>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>{hover.app}</div>
          <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>{istFull(hover.started_at)}</div>
          <div style={{ display: 'flex', gap: 14, marginTop: 8, fontSize: 12 }}>
            <span><b style={{ fontSize: 15 }}>{dur(hover.duration_s)}</b><br />
              <span style={{ color: 'var(--text-muted)' }}>duration</span></span>
            <span><b style={{ fontSize: 15 }}>{hover.relay_count ?? 0}</b><br />
              <span style={{ color: 'var(--text-muted)' }}>relays</span></span>
            <span><b style={{ fontSize: 15 }}>{hover.packet_count}</b><br />
              <span style={{ color: 'var(--text-muted)' }}>flows</span></span>
          </div>
          <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <span style={{ width: 9, height: 9, borderRadius: 2, background: CONF[hover.confidence].fill }} />
            {CONF[hover.confidence].label}
          </div>
          {hover.lat != null && (
            <div style={{ marginTop: 6, fontSize: 11, color: 'var(--text-muted)' }}>
              {(+hover.lat).toFixed(4)}, {(+hover.lon).toFixed(4)}
            </div>
          )}
        </div>
      )}

      <Legend calls={calls} />
    </div>
  );
}

function Legend({ calls }) {
  return (
    <div style={{ display: 'flex', gap: 18, marginTop: 8, paddingLeft: PAD.l, flexWrap: 'wrap' }}>
      {ORDER.map((k) => (
        <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12,
                               color: 'var(--text-secondary)' }}>
          <span style={{ width: 10, height: 10, borderRadius: 2.5, background: CONF[k].fill }} />
          {CONF[k].label}
          <span style={{ color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
            {calls.filter((c) => c.confidence === k).length}
          </span>
        </span>
      ))}
      <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 'auto', paddingRight: 18 }}>
        bar height = call duration
      </span>
    </div>
  );
}
