import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { istFull, istTime, istDayLabel, dur, num } from '../lib/format';

// Keyless OSM tiles. There is no dark OSM basemap, so dark mode filters the
// same tiles rather than pulling a second (key-gated) provider.
// NOTE for production: OSM's tile policy forbids heavy commercial use - swap in
// a paid provider or a self-hosted tile server before this ships to an agency.
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTR = '&copy; OpenStreetMap contributors';
const DARK_FILTER = 'invert(1) hue-rotate(180deg) brightness(0.92) contrast(0.88) saturate(0.75)';

const isDark = () => {
  const t = document.documentElement.getAttribute('data-theme');
  if (t) return t === 'dark';
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
};

const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

export default function CaseMap({ data, caseId }) {
  const elRef = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef({});
  const [show, setShow] = useState({ towers: true, path: true, calls: true });
  const [fence, setFence] = useState(null);       // {lat, lon, radiusM}
  const [radiusKm, setRadiusKm] = useState(2);
  const [placing, setPlacing] = useState(false);
  const [result, setResult] = useState(null);
  const [sel, setSel] = useState(null);
  const [dark, setDark] = useState(isDark);

  const { towers, legs, calls } = data;

  const maxEvents = useMemo(
    () => Math.max(1, ...towers.map((t) => t.events)), [towers]);

  // ---- map init ------------------------------------------------------------
  useEffect(() => {
    if (mapRef.current || !elRef.current) return;
    const map = L.map(elRef.current, { zoomControl: true, attributionControl: true });
    mapRef.current = map;
    layersRef.current = {
      tile: L.tileLayer(TILE_URL, { attribution: ATTR, maxZoom: 19 }).addTo(map),
      towers: L.layerGroup().addTo(map),
      path: L.layerGroup().addTo(map),
      calls: L.layerGroup().addTo(map),
      fence: L.layerGroup().addTo(map),
    };
    const pts = towers.filter((t) => t.lat != null).map((t) => [+t.lat, +t.lon]);
    if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(0.18));
    else map.setView([20.6, 78.9], 5);

    const mo = new MutationObserver(() => setDark(isDark()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMq = () => setDark(isDark());
    mq.addEventListener?.('change', onMq);
    return () => { mo.disconnect(); mq.removeEventListener?.('change', onMq); };
  }, [towers]);

  // Dark mode inverts the tile pane only - markers and overlays sit in other
  // panes and keep their true colours.
  useEffect(() => {
    const pane = mapRef.current?.getPane('tilePane');
    if (pane) pane.style.filter = dark ? DARK_FILTER : '';
  }, [dark]);

  // ---- towers --------------------------------------------------------------
  useEffect(() => {
    const g = layersRef.current.towers;
    if (!g) return;
    g.clearLayers();
    if (!show.towers) return;
    const colour = css('--fam-place') || '#1baf7a';
    for (const t of towers) {
      if (t.lat == null) continue;
      const r = 6 + Math.sqrt(t.events / maxEvents) * 20;
      L.circleMarker([+t.lat, +t.lon], {
        radius: r, color: css('--surface-1') || '#fff', weight: 2,
        fillColor: colour, fillOpacity: 0.82,
      }).addTo(g).on('click', () => setSel({ kind: 'tower', ...t }));
    }
  }, [towers, show.towers, maxEvents, dark]);

  // ---- trajectory ----------------------------------------------------------
  useEffect(() => {
    const g = layersRef.current.path;
    if (!g) return;
    g.clearLayers();
    if (!show.path) return;
    const base = css('--fam-subject') || '#2a78d6';
    const warn = css('--status-critical') || '#d03b3b';
    for (const leg of legs) {
      const from = towers.find((t) => t.cgi === leg.from_cgi);
      if (!from || from.lat == null || leg.lat == null) continue;
      L.polyline([[+from.lat, +from.lon], [leg.lat, leg.lon]], {
        color: leg.implausible ? warn : base,
        weight: leg.implausible ? 3 : 1.6,
        opacity: leg.implausible ? 0.95 : 0.45,
      }).addTo(g).on('click', () => setSel({ kind: 'leg', ...leg }));
    }
  }, [legs, towers, show.path, dark]);

  // ---- call locations ------------------------------------------------------
  useEffect(() => {
    const g = layersRef.current.calls;
    if (!g) return;
    g.clearLayers();
    if (!show.calls) return;
    const colour = css('--fam-endpoint') || '#eb6834';
    for (const c of calls) {
      if (c.lat == null) continue;
      const answered = c.confidence === 'answered';
      L.circleMarker([+c.lat, +c.lon], {
        radius: answered ? 7 : 4.5,
        color: css('--surface-1') || '#fff', weight: 2,
        fillColor: colour, fillOpacity: answered ? 0.95 : 0.5,
      }).addTo(g).on('click', () => setSel({ kind: 'call', ...c }));
    }
  }, [calls, show.calls, dark]);

  // ---- geofence ------------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const onClick = (e) => {
      if (!placing) return;
      setFence({ lat: e.latlng.lat, lon: e.latlng.lng, radiusM: radiusKm * 1000 });
      setPlacing(false);
    };
    map.on('click', onClick);
    return () => map.off('click', onClick);
  }, [placing, radiusKm]);

  useEffect(() => {
    const g = layersRef.current.fence;
    if (!g) return;
    g.clearLayers();
    if (!fence) { setResult(null); return; }
    L.circle([fence.lat, fence.lon], {
      radius: fence.radiusM,
      color: css('--status-warning') || '#fab219', weight: 2,
      fillColor: css('--status-warning') || '#fab219', fillOpacity: 0.1,
    }).addTo(g);

    let cancelled = false;
    fetch(`/api/cases/${caseId}/map/geofence`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(fence),
    }).then((r) => r.json()).then((d) => { if (!cancelled) setResult(d); });
    return () => { cancelled = true; };
  }, [fence, caseId]);

  useEffect(() => {
    if (fence) setFence((f) => ({ ...f, radiusM: radiusKm * 1000 }));
  }, [radiusKm]);

  const chip = (on) => ({
    background: on ? 'var(--surface-1)' : 'transparent',
    color: on ? 'var(--text-primary)' : 'var(--text-muted)',
    border: '1px solid ' + (on ? 'var(--border)' : 'transparent'),
    borderRadius: 7, padding: '4px 10px', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit',
    display: 'inline-flex', alignItems: 'center', gap: 6,
  });

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
        <button style={chip(show.towers)} onClick={() => setShow((s) => ({ ...s, towers: !s.towers }))}>
          <Dot c="var(--fam-place)" /> Towers {towers.length}
        </button>
        <button style={chip(show.path)} onClick={() => setShow((s) => ({ ...s, path: !s.path }))}>
          <Dot c="var(--fam-subject)" /> Movement {legs.length}
        </button>
        <button style={chip(show.calls)} onClick={() => setShow((s) => ({ ...s, calls: !s.calls }))}>
          <Dot c="var(--fam-endpoint)" /> Calls {calls.length}
        </button>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 9 }}>
          <label style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex',
                          alignItems: 'center', gap: 7 }}>
            radius
            <input type="range" min="0.25" max="25" step="0.25" value={radiusKm}
                   onChange={(e) => setRadiusKm(+e.target.value)}
                   style={{ width: 96, accentColor: 'var(--status-warning)' }} />
            <b style={{ fontVariantNumeric: 'tabular-nums', minWidth: 46 }}>{radiusKm} km</b>
          </label>
          <button style={{ ...chip(true), color: placing ? 'var(--status-warning)' : undefined }}
                  onClick={() => setPlacing((p) => !p)}>
            {placing ? 'click the map…' : 'Draw geofence'}
          </button>
          {fence && <button style={chip(true)} onClick={() => setFence(null)}>clear</button>}
        </div>
      </div>

      <div style={{ position: 'relative' }}>
        <div ref={elRef}
             style={{ height: 520, borderRadius: 'var(--radius)', border: '1px solid var(--border)',
                      zIndex: 0, cursor: placing ? 'crosshair' : '' }} />
        {sel && <Detail sel={sel} onClose={() => setSel(null)} />}
        {result && <FenceResult r={result} onClose={() => setFence(null)} />}
      </div>

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 10, fontSize: 12,
                    color: 'var(--text-secondary)' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Dot c="var(--fam-place)" /> Cell tower — size = event volume</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Dot c="var(--fam-subject)" /> Movement leg</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Dot c="var(--fam-endpoint)" /> Call location — filled = answered</span>
        <span style={{ color: 'var(--text-muted)', marginLeft: 'auto' }}>
          click any element for detail
        </span>
      </div>
    </div>
  );
}

const Dot = ({ c }) => (
  <span style={{ width: 9, height: 9, borderRadius: '50%', background: c, flex: 'none' }} />
);

function Panel({ children, onClose, right = 10 }) {
  return (
    <div style={{ position: 'absolute', top: 10, right, width: 250, zIndex: 500,
                  background: 'var(--surface-1)', border: '1px solid var(--border)',
                  borderRadius: 'var(--radius)', boxShadow: 'var(--shadow)', padding: '11px 13px',
                  maxHeight: 460, overflowY: 'auto' }}>
      <button onClick={onClose} style={{ float: 'right', background: 'none', border: 'none',
               cursor: 'pointer', color: 'var(--text-muted)', fontSize: 15, lineHeight: 1 }}>×</button>
      {children}
    </div>
  );
}

const Row = ({ k, v }) => (
  <>
    <dt style={{ color: 'var(--text-muted)' }}>{k}</dt>
    <dd style={{ margin: 0, wordBreak: 'break-word' }}>{v}</dd>
  </>
);
const DL = ({ children }) => (
  <dl style={{ margin: '9px 0 0', fontSize: 12, display: 'grid',
               gridTemplateColumns: 'auto 1fr', gap: '4px 10px' }}>{children}</dl>
);

function Detail({ sel, onClose }) {
  if (sel.kind === 'tower') {
    return (
      <Panel onClose={onClose}>
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Cell tower</div>
        <div style={{ fontWeight: 600, fontSize: 13, wordBreak: 'break-all' }}>{sel.cgi}</div>
        <DL>
          <Row k="Events" v={num(sel.events)} />
          <Row k="Days seen" v={sel.days} />
          <Row k="Circle" v={sel.circle ?? '—'} />
          <Row k="Position" v={`${(+sel.lat).toFixed(5)}, ${(+sel.lon).toFixed(5)}`} />
          <Row k="First" v={istFull(sel.first_seen)} />
          <Row k="Last" v={istFull(sel.last_seen)} />
        </DL>
      </Panel>
    );
  }
  if (sel.kind === 'call') {
    return (
      <Panel onClose={onClose}>
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>VoIP call · {sel.confidence}</div>
        <div style={{ fontWeight: 600, fontSize: 13 }}>{sel.app}</div>
        <DL>
          <Row k="Started" v={istFull(sel.started_at)} />
          <Row k="Duration" v={dur(sel.duration_s)} />
          <Row k="Tower" v={sel.cgi ?? '—'} />
        </DL>
      </Panel>
    );
  }
  return (
    <Panel onClose={onClose}>
      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Movement leg</div>
      <div style={{ fontWeight: 600, fontSize: 13 }}>{sel.km} km in {sel.minutes} min</div>
      <DL>
        <Row k="At" v={istFull(sel.at)} />
        <Row k="Implied speed" v={`${num(sel.kmph)} km/h`} />
        <Row k="From" v={sel.from_cgi} />
        <Row k="To" v={sel.to_cgi} />
      </DL>
      {sel.km < 5 && (
        <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 9, marginBottom: 0 }}>
          Short hops at high implied speed are usually cell reselection between
          overlapping towers, not real movement.
        </p>
      )}
    </Panel>
  );
}

function FenceResult({ r, onClose }) {
  const hit = r.hits?.[0];
  return (
    <Panel onClose={onClose} right={10}>
      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Geofence</div>
      <div style={{ fontWeight: 600, fontSize: 13 }}>
        {(r.radiusM / 1000).toFixed(2)} km radius
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
        {r.centre.lat.toFixed(5)}, {r.centre.lon.toFixed(5)}
      </div>
      {r.hits.length === 0 ? (
        <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 10, marginBottom: 0 }}>
          No target activity inside this area.
        </p>
      ) : (
        <>
          <DL>
            <Row k="Numbers" v={r.hits.length} />
            <Row k="Events" v={num(hit.events)} />
            <Row k="Towers" v={r.towers.length} />
            <Row k="Calls" v={num(r.calls.length)} />
            <Row k="First" v={istFull(hit.first_seen)} />
            <Row k="Last" v={istFull(hit.last_seen)} />
          </DL>
          {r.calls.length > 0 && (
            <>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 11,
                            paddingTop: 9, borderTop: '1px solid var(--grid)' }}>
                Calls inside the fence
              </div>
              {r.calls.slice(0, 8).map((c) => (
                <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between',
                                         fontSize: 12, marginTop: 5 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    {istDayLabel(c.started_at)} {istTime(c.started_at)}
                  </span>
                  <b style={{ fontVariantNumeric: 'tabular-nums' }}>{dur(c.duration_s)}</b>
                </div>
              ))}
              {r.calls.length > 8 && (
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                  +{r.calls.length - 8} more
                </div>
              )}
            </>
          )}
        </>
      )}
    </Panel>
  );
}
