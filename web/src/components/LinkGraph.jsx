import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  forceSimulation, forceLink, forceManyBody, forceCenter, forceCollide, forceX, forceY,
} from 'd3-force';
import { FAMILY, TYPES, TYPE_ORDER, shapePath, EDGE_LABEL } from '../lib/nodeTypes';
import { num, istFull } from '../lib/format';

const H = 560;

export default function LinkGraph({ data }) {
  const wrapRef = useRef(null);
  const simRef = useRef(null);
  const [w, setW] = useState(940);
  const [tick, setTick] = useState(0);

  const [active, setActive] = useState(() => new Set(TYPE_ORDER));
  const [minWeight, setMinWeight] = useState(1);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [root, setRoot] = useState(null);        // focus node id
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

  const maxWeight = useMemo(
    () => Math.max(1, ...data.nodes.map((n) => n.weight)), [data.nodes]);

  /** Filter -> optional 1-hop focus around the root. */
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

  const radius = useCallback(
    (n) => 6 + Math.sqrt(n.weight / maxWeight) * 22, [maxWeight]);

  // (Re)build the simulation whenever the visible subgraph changes.
  useEffect(() => {
    const ns = nodes.map((n) => ({ ...n }));
    const es = edges.map((e) => ({ ...e }));
    const sim = forceSimulation(ns)
      .force('link', forceLink(es).id((d) => d.id)
        // Satellites (relays, NAT addresses) sit close to their parent so each
        // fan reads as one cluster instead of sprawling across the canvas.
        .distance((d) => (d.type === 'voip-relay' || d.type === 'nat-address') ? 34
                       : d.type === 'moved-to' ? 52 : 78)
        .strength((d) => (d.type === 'voip-relay' || d.type === 'nat-address') ? 0.9 : 0.35))
      .force('charge', forceManyBody()
        .strength((d) => (d.type === 'relay' || d.type === 'public_ip') ? -70 : -420)
        .distanceMax(520))
      .force('center', forceCenter(w / 2, H / 2))
      .force('collide', forceCollide().radius((d) => radius(d) + 9))
      .force('x', forceX(w / 2).strength(0.045))
      .force('y', forceY(H / 2).strength(0.075))
      .alpha(1).alphaDecay(0.028);

    sim.on('tick', () => setTick((t) => t + 1));
    // Frame the whole graph once the layout settles, so nothing sits off-canvas.
    const fit = () => {
      const placed = ns.filter((n) => Number.isFinite(n.x) && Number.isFinite(n.y));
      if (!placed.length) return;
      const pad = 30;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const n of placed) {
        const r = radius(n) + 14;            // keep labels inside the frame too
        minX = Math.min(minX, n.x - r); maxX = Math.max(maxX, n.x + r);
        minY = Math.min(minY, n.y - r); maxY = Math.max(maxY, n.y + r);
      }
      const k = Math.min(2, Math.max(0.12, Math.min(
        (w - pad * 2) / Math.max(maxX - minX, 1),
        (H - pad * 2) / Math.max(maxY - minY, 1))));
      setView({ k, x: w / 2 - ((minX + maxX) / 2) * k, y: H / 2 - ((minY + maxY) / 2) * k });
    };
    sim.on('end', fit);
    const t = setTimeout(fit, 1600);         // fallback if 'end' is slow to arrive
    simRef.current = { sim, ns, es, fit };
    return () => { clearTimeout(t); sim.stop(); };
  }, [nodes, edges, w, radius]);

  const sim = simRef.current;
  const matches = useCallback((n) =>
    query.trim() !== '' && n.label.toLowerCase().includes(query.trim().toLowerCase()), [query]);

  // ---- pointer interaction -------------------------------------------------
  const toWorld = (e) => {
    const r = wrapRef.current.getBoundingClientRect();
    return { x: (e.clientX - r.left - view.x) / view.k, y: (e.clientY - r.top - view.y) / view.k };
  };
  const onNodeDown = (e, n) => {
    e.stopPropagation();
    dragRef.current = n.id;
    setSelected(n.id);
    simRef.current?.sim.alphaTarget(0.24).restart();
  };
  const onMove = (e) => {
    if (dragRef.current && sim) {
      const p = toWorld(e);
      const n = sim.ns.find((x) => x.id === dragRef.current);
      if (n) { n.fx = p.x; n.fy = p.y; }
    } else if (panRef.current) {
      setView((v) => ({ ...v, x: v.x + e.clientX - panRef.current.x, y: v.y + e.clientY - panRef.current.y }));
      panRef.current = { x: e.clientX, y: e.clientY };
    }
  };
  const onUp = () => {
    if (dragRef.current && sim) {
      const n = sim.ns.find((x) => x.id === dragRef.current);
      if (n) { n.fx = null; n.fy = null; }
      sim.sim.alphaTarget(0);
    }
    dragRef.current = null;
    panRef.current = null;
  };
  const onWheel = (e) => {
    const r = wrapRef.current.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    setView((v) => {
      const k = Math.min(3, Math.max(0.3, v.k * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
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
  }, [selected, sim, tick === 0]);

  return (
    <div>
      <Controls {...{ active, setActive, minWeight, setMinWeight, maxWeight, query, setQuery,
                      root, setRoot, data, nodes, edges, setSelected,
                      onFit: () => simRef.current?.fit?.() }} />

      <div ref={wrapRef}
           style={{ position: 'relative', height: H, marginTop: 12, borderRadius: 'var(--radius)',
                    border: '1px solid var(--border)', overflow: 'hidden', background: 'var(--page)',
                    cursor: panRef.current ? 'grabbing' : 'grab', touchAction: 'none' }}
           onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp}
           onPointerDown={(e) => { panRef.current = { x: e.clientX, y: e.clientY }; setSelected(null); }}
           onWheel={onWheel}>
        <svg width="100%" height={H} style={{ display: 'block' }}>
          <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
            {sim?.es.map((e) => {
              const a = e.source, b = e.target;
              if (!a?.x || !b?.x) return null;
              const on = selected && (a.id === selected || b.id === selected);
              return (
                <line key={e.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                      stroke={on ? 'var(--fam-subject)'
                            : e.type === 'moved-to' ? 'var(--fam-place)' : 'var(--axis)'}
                      strokeWidth={on ? 2 : e.type === 'moved-to' ? 1.5 : 1}
                      opacity={selected ? (on ? 0.95 : 0.14)
                             : e.type === 'moved-to' ? 0.5 : 0.4} />
              );
            })}
            {/* smallest first so the big, important nodes draw on top */}
            {sim?.ns.slice().sort((a, b) => a.weight - b.weight).map((n) => {
              if (n.x == null) return null;
              const t = TYPES[n.type];
              const r = radius(n);
              const path = shapePath(t.shape, r);
              const dim = (selected && n.id !== selected && !neighbours.has(n.id))
                       || (query.trim() !== '' && !matches(n));
              const hit = matches(n);
              return (
                <g key={n.id} transform={`translate(${n.x},${n.y})`}
                   opacity={dim ? 0.2 : 1}
                   style={{ cursor: 'pointer' }}
                   onPointerDown={(e) => onNodeDown(e, n)}
                   onDoubleClick={(e) => { e.stopPropagation(); setRoot(root === n.id ? null : n.id); }}>
                  {path
                    ? <path d={path} fill={FAMILY[n.family].color}
                            stroke={hit ? 'var(--text-primary)' : 'var(--surface-1)'}
                            strokeWidth={hit ? 3 : 2} />
                    : <circle r={r} fill={FAMILY[n.family].color}
                              stroke={hit ? 'var(--text-primary)' : 'var(--surface-1)'}
                              strokeWidth={hit ? 3 : 2} />}
                  {(r > 16 || n.id === selected || hit || neighbours.has(n.id)) && (
                    // paint-order:stroke gives the label a surface-coloured halo so
                    // it stays readable where the graph is dense
                    <text y={r + 13} textAnchor="middle" fontSize="10.5"
                          fill="var(--text-secondary)" stroke="var(--page)" strokeWidth="3"
                          style={{ pointerEvents: 'none', paintOrder: 'stroke' }}>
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
                      border: '1px solid var(--border)', borderRadius: 7, padding: '5px 9px' }}>
          drag to pan · scroll to zoom · double-click a node to focus its neighbourhood
        </div>

        {sel && <Details node={sel} edges={sim.es} onRoot={() => setRoot(root === sel.id ? null : sel.id)}
                         rooted={root === sel.id} onClose={() => setSelected(null)} />}
      </div>

      <Legend nodes={nodes} />
    </div>
  );
}

function Controls({ active, setActive, minWeight, setMinWeight, maxWeight, query, setQuery,
                    root, setRoot, nodes, edges, setSelected, onFit }) {
  const toggle = (t) => setActive((s) => {
    const n = new Set(s);
    n.has(t) ? n.delete(t) : n.add(t);
    return n.size ? n : s;
  });
  const btn = (on) => ({
    background: on ? 'var(--surface-1)' : 'transparent',
    color: on ? 'var(--text-primary)' : 'var(--text-muted)',
    border: '1px solid ' + (on ? 'var(--border)' : 'transparent'),
    borderRadius: 7, padding: '4px 9px', fontSize: 12, cursor: 'pointer',
    fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 6,
  });
  return (
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {TYPE_ORDER.map((t) => (
          <button key={t} onClick={() => toggle(t)} style={btn(active.has(t))} title={TYPES[t].label}>
            <ShapeChip type={t} />{TYPES[t].label}
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search nodes…"
               style={{ background: 'var(--surface-1)', color: 'var(--text-primary)',
                        border: '1px solid var(--border)', borderRadius: 7, padding: '5px 9px',
                        fontSize: 12, fontFamily: 'inherit', width: 150 }} />
        <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex',
                        alignItems: 'center', gap: 7 }}>
          min link
          <input type="range" min="1" max={Math.max(2, Math.round(maxWeight / 20))}
                 value={minWeight} onChange={(e) => setMinWeight(+e.target.value)}
                 style={{ width: 96, accentColor: 'var(--fam-subject)' }} />
          <b style={{ fontVariantNumeric: 'tabular-nums', minWidth: 34 }}>{num(minWeight)}</b>
        </label>
        {root && (
          <button onClick={() => { setRoot(null); setSelected(null); }}
                  style={{ ...btn(true), color: 'var(--fam-endpoint)' }}>clear focus</button>
        )}
        <button onClick={onFit} style={btn(true)}>fit view</button>
      </div>
      <div style={{ width: '100%', fontSize: 11, color: 'var(--text-muted)' }}>
        {num(nodes.length)} nodes · {num(edges.length)} links shown
      </div>
    </div>
  );
}

function ShapeChip({ type }) {
  const t = TYPES[type];
  const p = shapePath(t.shape, 5);
  return (
    <svg width="13" height="13" viewBox="-7 -7 14 14" aria-hidden="true">
      {p ? <path d={p} fill={FAMILY[t.family].color} />
         : <circle r="5.4" fill={FAMILY[t.family].color} />}
    </svg>
  );
}

function Details({ node, edges, onRoot, rooted, onClose }) {
  const links = edges.filter((e) => (e.source.id ?? e.source) === node.id
                                 || (e.target.id ?? e.target) === node.id);
  const m = node.meta || {};
  return (
    <div style={{ position: 'absolute', right: 10, top: 10, width: 252, zIndex: 6,
                  background: 'var(--surface-1)', border: '1px solid var(--border)',
                  borderRadius: 'var(--radius)', boxShadow: 'var(--shadow)', padding: '12px 13px' }}
         onPointerDown={(e) => e.stopPropagation()}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <ShapeChip type={node.type} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{TYPES[node.type].label}</div>
          <div style={{ fontWeight: 600, wordBreak: 'break-all', fontSize: 13 }}>{node.label}</div>
        </div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer',
                 color: 'var(--text-muted)', fontSize: 15, lineHeight: 1, padding: 0 }}>×</button>
      </div>
      <dl style={{ margin: '10px 0 0', fontSize: 12, display: 'grid',
                   gridTemplateColumns: 'auto 1fr', gap: '4px 10px' }}>
        <Row k="Events" v={num(node.weight)} />
        {m.category && <Row k="Category" v={m.category} />}
        {m.org && <Row k="Org" v={m.org} />}
        {m.ips != null && <Row k="Distinct IPs" v={num(m.ips)} />}
        {m.ports != null && <Row k="Ports seen" v={num(m.ports)} />}
        {m.imsi && <Row k="IMSI" v={m.imsi} />}
        {m.circle && <Row k="Circle" v={m.circle} />}
        {m.lat != null && <Row k="Location" v={`${(+m.lat).toFixed(4)}, ${(+m.lon).toFixed(4)}`} />}
        {m.first_seen && <Row k="First seen" v={istFull(m.first_seen)} />}
        {m.last_seen && <Row k="Last seen" v={istFull(m.last_seen)} />}
        <Row k="Links" v={num(links.length)} />
      </dl>
      <div style={{ marginTop: 9, fontSize: 11, color: 'var(--text-muted)' }}>
        {[...new Set(links.map((l) => EDGE_LABEL[l.type] ?? l.type))].join(' · ')}
      </div>
      <button onClick={onRoot} style={{ marginTop: 10, width: '100%', cursor: 'pointer',
               background: rooted ? 'var(--fam-endpoint)' : 'var(--fam-subject)', color: '#fff',
               border: 'none', borderRadius: 7, padding: '6px 0', fontSize: 12, fontFamily: 'inherit' }}>
        {rooted ? 'Clear focus' : 'Focus neighbourhood'}
      </button>
    </div>
  );
}

const Row = ({ k, v }) => (
  <>
    <dt style={{ color: 'var(--text-muted)' }}>{k}</dt>
    <dd style={{ margin: 0, wordBreak: 'break-all' }}>{v}</dd>
  </>
);

function Legend({ nodes }) {
  const counts = nodes.reduce((a, n) => ((a[n.type] = (a[n.type] || 0) + 1), a), {});
  return (
    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 10, fontSize: 12 }}>
      {Object.entries(FAMILY).map(([k, f]) => (
        <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6,
                               color: 'var(--text-secondary)' }}>
          <span style={{ width: 10, height: 10, borderRadius: 2.5, background: f.color }} />
          {f.label}
        </span>
      ))}
      <span style={{ color: 'var(--text-muted)', marginLeft: 'auto' }}>
        shape = node type · size = event volume
      </span>
      <span style={{ width: '100%', color: 'var(--text-muted)', fontSize: 11 }}>
        {TYPE_ORDER.filter((t) => counts[t]).map((t) => `${TYPES[t].label} ${counts[t]}`).join(' · ')}
      </span>
    </div>
  );
}
