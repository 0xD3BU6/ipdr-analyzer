import { useEffect, useMemo, useRef, useState } from 'react';
import { istParts, num } from '../lib/format';

function useWidth(initial = 900) {
  const ref = useRef(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Hourly IPDR event volume. One series -> one colour, no legend; the title names it. */
export function ActivityChart({ data }) {
  const [ref, w] = useWidth();
  const [hover, setHover] = useState(null);
  const PAD = { l: 46, r: 14, t: 8, b: 30 };
  const H = 150;
  const plotW = Math.max(280, w - PAD.l - PAD.r);
  const plotH = H - PAD.t - PAD.b;
  const max = Math.max(1, ...data.map((d) => d.events));
  const bw = Math.max(2, plotW / Math.max(data.length, 1) - 2);

  const ticks = useMemo(() => {
    const step = Math.pow(10, Math.floor(Math.log10(max))) * (max / Math.pow(10, Math.floor(Math.log10(max))) > 5 ? 2 : 1);
    return Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step);
  }, [max]);

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <svg width="100%" height={H} viewBox={`0 0 ${Math.max(w, 320)} ${H}`} role="img"
           aria-label="IPDR events per hour">
        {ticks.map((t) => {
          const y = PAD.t + plotH - (t / max) * plotH;
          return (
            <g key={t}>
              <line x1={PAD.l} x2={PAD.l + plotW} y1={y} y2={y} stroke="var(--grid)" strokeWidth="1" />
              <text x={PAD.l - 8} y={y + 4} textAnchor="end" fontSize="10" fill="var(--text-muted)"
                    style={{ fontVariantNumeric: 'tabular-nums' }}>{num(t)}</text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = Math.max(1, (d.events / max) * plotH);
          const x = PAD.l + (i / Math.max(data.length, 1)) * plotW;
          const on = hover?.i === i;
          return (
            <rect key={d.bucket} x={x} y={PAD.t + plotH - h} width={bw} height={h} rx="3"
                  fill="var(--series-1)" opacity={hover && !on ? 0.4 : 1}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHover({ i, d, x: x + bw / 2, y: PAD.t + plotH - h })}
                  onMouseLeave={() => setHover(null)} />
          );
        })}
        {data.filter((_, i) => i % 6 === 0).map((d) => {
          const i = data.indexOf(d);
          const p = istParts(d.bucket);
          return (
            <text key={d.bucket} x={PAD.l + (i / Math.max(data.length, 1)) * plotW + bw / 2}
                  y={H - 10} textAnchor="middle" fontSize="10" fill="var(--text-muted)"
                  style={{ fontVariantNumeric: 'tabular-nums' }}>{p.day}/{p.hour}h</text>
          );
        })}
      </svg>
      {hover && (
        <div style={{ position: 'absolute', left: Math.min(Math.max(hover.x - 70, 0), Math.max(w - 150, 0)),
                      top: Math.max(hover.y - 62, 0), width: 142, pointerEvents: 'none', zIndex: 5,
                      background: 'var(--surface-1)', border: '1px solid var(--border)',
                      borderRadius: 'var(--radius)', boxShadow: 'var(--shadow)', padding: '8px 10px', fontSize: 12 }}>
          <div style={{ color: 'var(--text-secondary)' }}>
            {istParts(hover.d.bucket).day} {istParts(hover.d.bucket).month} {istParts(hover.d.bucket).hour}:00 IST
          </div>
          <div style={{ fontSize: 17, fontWeight: 600, marginTop: 2 }}>{num(hover.d.events)}</div>
          <div style={{ color: 'var(--text-muted)' }}>events · {num(hover.d.dns)} DNS · {num(hover.d.voip)} VoIP</div>
        </div>
      )}
    </div>
  );
}

/** Nominal categories, one measure -> a single colour for every bar. */
export function CategoryBars({ rows, total }) {
  const max = Math.max(1, ...rows.map((r) => r.events));
  return (
    <div style={{ display: 'grid', gap: 9 }}>
      {rows.map((r) => (
        <div key={r.category} style={{ display: 'grid', gridTemplateColumns: '132px 1fr 84px', gap: 10, alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: 'var(--text-secondary)', overflow: 'hidden',
                         textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.category}>{r.category}</span>
          <div style={{ height: 15, background: 'var(--grid)', borderRadius: 4, overflow: 'hidden' }}>
            <div style={{ width: `${(r.events / max) * 100}%`, height: '100%',
                          background: 'var(--series-1)', borderRadius: 4 }} />
          </div>
          <span style={{ fontSize: 12, textAlign: 'right', color: 'var(--text-secondary)',
                         fontVariantNumeric: 'tabular-nums' }}>
            {num(r.events)}
            <span style={{ color: 'var(--text-muted)' }}> · {Math.round((r.events / total) * 100)}%</span>
          </span>
        </div>
      ))}
    </div>
  );
}
