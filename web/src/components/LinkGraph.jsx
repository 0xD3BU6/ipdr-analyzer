import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  forceSimulation, forceLink, forceManyBody, forceCenter, forceCollide, forceX, forceY,
} from 'd3-force';
import { Search, Crosshair, Maximize2, X } from 'lucide-react';
import { FAMILY, TYPES, TYPE_ORDER, EDGE_LABEL, NodeGlyph } from '../lib/nodeTypes';
import { num, istFull } from '../lib/format';
import { Button, Badge, inputStyle } from '../ui';

export default function LinkGraph({ data, height = 620 }) {
  const wrapRef = useRef(null);
  const simRef = useRef(null);
  const [w, setW] = useState(940);
  const [, setTick] = useState(0);

  const [active, setActive] = useState(() => new Set(TYPE_ORDER));
  const [minWeight, setMinWeight] = useState(1);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [root, setRoot] = useState(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const dragRef = useRef(null);
  const panRef = useRef(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const maxWeight = useMemo(() => Math.max(1, ...data.nodes.map((n) => n.weight)), [data.nodes]);

  const { nodes, edges } = useMemo(() => {
    let ns = data.nodes.filter((n) => active.has(n.type) && n.weight >= minWeight);
    let keep = new Set(ns.map((n) => n.id));
    let es = data.edges.filter((e) => keep.has(e.source) && keep.has(e.target));
    if (root && keep.has(root)) {
      const near = new Set([root]);
      for (const e of es) {
        if (e.source === root) near.add(e.target);
        if (e.target === root) near.add(e.source);
      }
      ns = ns.filter((n) => near.has(n.id));
      keep = new Set(ns.map((n) => n.id));
      es = es.filter((e) => keep.has(e.source) && keep.has(e.target));
    }
    return { nodes: ns, edges: es };
  }, [data, active, minWeight, root]);

  const radius = useCallback((n) => 11 + Math.sqrt(n.weight / maxWeight) * 19, [maxWeight]);

  useEffect(() => {
    const ns = nodes.map((n) => ({ ...n }));
    const es = edges.map((e) => ({ ...e }));
    const sim = forceSimulation(ns)
      .force('link', forceLink(es).id((d) => d.id)
        .distance((d) => (d.type === 'voip-relay' || d.type === 'nat-address') ? 44
                       : d.type === 'moved-to' ? 60 : 96)
        .strength((d) => (d.type === 'voip-relay' || d.type === 'nat-address') ? 0.9 : 0.34))
      .force('charge', forceManyBody()
        .strength((d) => (d.type === 'relay' || d.type === 'public_ip') ? -110 : -520)
        .distanceMax(620))
      .force('center', forceCenter(w / 2, height / 2))
      .force('collide', forceCollide().radius((d) => radius(d) + 11))
      .force('x', forceX(w / 2).strength(0.04))
      .force('y', forceY(height / 2).strength(0.07))
      .alpha(1).alphaDecay(0.028);

    sim.on('tick', () => setTick((t) => t + 1));
    const fit = () => {
      const placed = ns.filter((n) => Number.isFinite(n.x));
      if (!placed.length) return;
      const pad = 34;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const n of placed) {
        const r = radius(n) + 16;
        minX = Math.min(minX, n.x - r); maxX = Math.max(maxX, n.x + r);
        minY = Math.min(minY, n.y - r); maxY = Math.max(maxY, n.y + r);
      }
      const k = Math.min(2, Math.max(0.12, Math.min(
        (w - pad * 2) / Math.max(maxX - minX, 1),
        (height - pad * 2) / Math.max(maxY - minY, 1))));
      setView({ k, x: w / 2 - ((minX + maxX) / 2) * k, y: height / 2 - ((minY + maxY) / 2) * k });
    };
    sim.on('end', fit);
    const t = setTimeout(fit, 1600);
    simRef.current = { sim, ns, es, fit };
    return () => { clearTimeout(t); sim.stop(); };
  }, [nodes, edges, w, height, radius]);

  const sim = simRef.current;
  const matches = useCallback((n) =>
    query.trim() !== '' && n.label.toLowerCase().includes(query.trim().toLowerCase()), [query]);

  const toWorld = (e) => {
    const r = wrapRef.current.getBoundingClientRect();
    return { x: (e.clientX - r.left - view.x) / view.k, y: (e.clientY - r.top - view.y) / view.k };
  };
  const onMove = (e) => {
    if (dragRef.current && sim) {
      const p = toWorld(e);
      const n = sim.ns.find((x) => x.id === dragRef.current);
      if (n) { n.fx = p.x; n.fy = p.y; }
    } else if (panRef.current) {
      setView((v) => ({ ...v, x: v.x + e.clientX - panRef.current.x,
                              y: v.y + e.clientY - panRef.current.y }));
      panRef.current = { x: e.clientX, y: e.clientY };
    }
  };
  const onUp = () => {
    if (dragRef.current && sim) {
      const n = sim.ns.find((x) => x.id === dragRef.current);
      if (n) { n.fx = null; n.fy = null; }
      sim.sim.alphaTarget(0);
    }
    dragRef.current = null; panRef.current = null;
  };
  const onWheel = (e) => {
    const r = wrapRef.current.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    setView((v) => {
      const k = Math.min(3, Math.max(0.25, v.k * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
      return { k, x: mx - ((mx - v.x) / v.k) * k, y: my - ((my - v.y) / v.k) * k };
    });
  };

  const sel = sim?.ns.find((n) => n.id === selected);
  const neighbours = useMemo(() => {
    if (!selected || !sim) return new Set();
    const s = new Set();
    for (const e of sim.es) {
      const a = e.source.id ?? e.source, b = e.target.id ?? e.target;
      if (a === selected) s.add(b);
      if (b === selected) s.add(a);
    }
    return s;
  }, [selected, sim]);

  const toggle = (t) => setActive((s) => {
    const n = new Set(s); n.has(t) ? n.delete(t) : n.add(t); return n.size ? n : s;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* toolbar */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {TYPE_ORDER.map((t) => {
            const on = active.has(t);
            const { Icon } = TYPES[t];
            const count = data.nodes.filter((n) => n.type === t).length;
            if (!count) return null;
            return (
              <button key={t} onClick={() => toggle(t)} title={TYPES[t].label} style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                background: on ? 'var(--surface-1)' : 'transparent',
                color: on ? 'var(--text-primary)' : 'var(--text-muted)',
                border: `1px solid ${on ? 'var(--border-strong)' : 'transparent'}`,
                borderRadius: 'var(--radius-sm)', padding: '4px 9px', fontSize: 12,
                cursor: 'pointer', fontWeight: 500,
              }}>
                <Icon size={14} strokeWidth={2}
                      color={on ? FAMILY[TYPES[t].family].color : 'currentColor'} />
                {TYPES[t].label}
                <span className="tnum" style={{ color: 'var(--text-muted)' }}>{count}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginLeft: 'auto' }}>
          <div style={{ position: 'relative' }}>
            <Search size={13} style={{ position: 'absolute', left: 8, top: 8,
                                       color: 'var(--text-muted)', pointerEvents: 'none' }} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search…"
                   style={{ ...inputStyle, width: 150, padding: '5px 9px 5px 26px', fontSize: 12 }} />
          </div>
          <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex',
                          alignItems: 'center', gap: 7, whiteSpace: 'nowrap' }}>
            min link
            <input type="range" min="1" max={Math.max(2, Math.round(maxWeight / 20))}
                   value={minWeight} onChange={(e) => setMinWeight(+e.target.value)}
                   style={{ width: 88, accentColor: 'var(--series-1)' }} />
            <b className="tnum" style={{ minWidth: 30 }}>{num(minWeight)}</b>
          </label>
          {root && <Button size="sm" icon={X} onClick={() => { setRoot(null); setSelected(null); }}>
            Clear focus</Button>}
          <Button size="sm" icon={Maximize2} onClick={() => simRef.current?.fit?.()}>Fit</Button>
        </div>
      </div>

      {/* canvas */}
      <div ref={wrapRef}
           style={{ position: 'relative', height, borderRadius: 'var(--radius)',
                    border: '1px solid var(--border)', overflow: 'hidden',
                    background: 'var(--surface-sunken)', cursor: 'grab', touchAction: 'none' }}
           onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}
           onPointerDown={(e) => { panRef.current = { x: e.clientX, y: e.clientY }; setSelected(null); }}
           onWheel={onWheel}>
        <svg width="100%" height={height} style={{ display: 'block' }}>
          <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
            {sim?.es.map((e) => {
              const a = e.source, b = e.target;
              if (!a?.x || !b?.x) return null;
              const on = selected && (a.id === selected || b.id === selected);
              return (
                <line key={e.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                      stroke={on ? 'var(--fam-subject)'
                            : e.type === 'moved-to' ? 'var(--fam-place)' : 'var(--axis)'}
                      strokeWidth={on ? 2.2 : e.type === 'moved-to' ? 1.5 : 1}
                      opacity={selected ? (on ? 0.95 : 0.12)
                             : e.type === 'moved-to' ? 0.5 : 0.38} />
              );
            })}
            {sim?.ns.slice().sort((a, b) => a.weight - b.weight).map((n) => {
              if (n.x == null) return null;
              const t = TYPES[n.type];
              const { Icon } = t;
              const r = radius(n);
              const hit = matches(n);
              const dim = (selected && n.id !== selected && !neighbours.has(n.id))
                       || (query.trim() !== '' && !hit);
              const gs = r * 1.06;
              return (
                <g key={n.id} transform={`translate(${n.x},${n.y})`} opacity={dim ? 0.18 : 1}
                   style={{ cursor: 'pointer' }}
                   onPointerDown={(e) => { e.stopPropagation(); dragRef.current = n.id;
                                           setSelected(n.id); sim.sim.alphaTarget(0.24).restart(); }}
                   onDoubleClick={(e) => { e.stopPropagation(); setRoot(root === n.id ? null : n.id); }}>
                  <circle r={r} fill={FAMILY[n.family].color}
                          stroke={hit || n.id === selected ? 'var(--text-primary)' : 'var(--surface-1)'}
                          strokeWidth={hit || n.id === selected ? 3 : 2} />
                  <Icon x={-gs / 2} y={-gs / 2} width={gs} height={gs}
                        color="#fff" strokeWidth={2.1} style={{ pointerEvents: 'none' }} />
                  {(r > 17 || n.id === selected || hit || neighbours.has(n.id)) && (
                    <text y={r + 13} textAnchor="middle" fontSize="10.5"
                          fill="var(--text-secondary)" stroke="var(--surface-sunken)"
                          strokeWidth="3" style={{ pointerEvents: 'none', paintOrder: 'stroke' }}>
                      {n.label.length > 22 ? n.label.slice(0, 21) + '…' : n.label}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        <div style={{ position: 'absolute', left: 10, bottom: 10, fontSize: 11,
                      color: 'var(--text-muted)', background: 'var(--surface-1)',
                      border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)',
                      padding: '5px 9px' }}>
          {num(nodes.length)} nodes · {num(edges.length)} links — drag to pan, scroll to zoom,
          double-click to focus
        </div>

        {sel && (
          <NodeCard node={sel} edges={sim.es} rooted={root === sel.id}
                    onRoot={() => setRoot(root === sel.id ? null : sel.id)}
                    onClose={() => setSelected(null)} />
        )}
      </div>

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12,
                    color: 'var(--text-secondary)', alignItems: 'center' }}>
        {Object.entries(FAMILY).map(([k, f]) => (
          <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: f.color }} />
            {f.label}
          </span>
        ))}
        <span style={{ color: 'var(--text-muted)', marginLeft: 'auto' }}>
          icon = node type · size = event volume
        </span>
      </div>
    </div>
  );
}

function NodeCard({ node, edges, onRoot, rooted, onClose }) {
  const links = edges.filter((e) => (e.source.id ?? e.source) === node.id
                                 || (e.target.id ?? e.target) === node.id);
  const m = node.meta || {};
  const rows = [
    ['Events', num(node.weight)],
    m.category && ['Category', m.category],
    m.org && ['Organisation', m.org],
    m.ips != null && ['Distinct IPs', num(m.ips)],
    m.ports != null && ['Ports seen', num(m.ports)],
    m.imsi && ['IMSI', m.imsi],
    m.circle && ['Circle', m.circle],
    m.lat != null && ['Position', `${(+m.lat).toFixed(4)}, ${(+m.lon).toFixed(4)}`],
    m.first_seen && ['First seen', istFull(m.first_seen)],
    m.last_seen && ['Last seen', istFull(m.last_seen)],
    ['Links', num(links.length)],
  ].filter(Boolean);

  return (
    <div className="fade-in" onPointerDown={(e) => e.stopPropagation()}
         style={{ position: 'absolute', right: 10, top: 10, width: 262, zIndex: 6,
                  background: 'var(--surface-1)', border: '1px solid var(--border)',
                  borderRadius: 'var(--radius)', boxShadow: 'var(--shadow-lg)',
                  padding: 13, maxHeight: 'calc(100% - 20px)', overflowY: 'auto' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}>
        <NodeGlyph type={node.type} size={30} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{TYPES[node.type].label}</div>
          <div style={{ fontWeight: 600, fontSize: 13, wordBreak: 'break-all' }}>{node.label}</div>
        </div>
        <button onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none',
                 cursor: 'pointer', color: 'var(--text-muted)', display: 'grid' }}>
          <X size={15} />
        </button>
      </div>
      <dl style={{ margin: '11px 0 0', fontSize: 12, display: 'grid',
                   gridTemplateColumns: 'auto 1fr', gap: '5px 10px' }}>
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: 'contents' }}>
            <dt style={{ color: 'var(--text-muted)' }}>{k}</dt>
            <dd style={{ margin: 0, wordBreak: 'break-word' }}>{v}</dd>
          </div>
        ))}
      </dl>
      <div style={{ marginTop: 10, display: 'flex', gap: 5, flexWrap: 'wrap' }}>
        {[...new Set(links.map((l) => EDGE_LABEL[l.type] ?? l.type))].map((l) => (
          <Badge key={l}>{l}</Badge>
        ))}
      </div>
      <Button variant={rooted ? 'default' : 'primary'} icon={Crosshair} onClick={onRoot}
              style={{ marginTop: 11, width: '100%' }}>
        {rooted ? 'Clear focus' : 'Focus neighbourhood'}
      </Button>
    </div>
  );
}
