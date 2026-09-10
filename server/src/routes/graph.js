import { Router } from 'express';
import { pool } from '../db/index.js';

export const router = Router({ mergeParams: true });
const q = (sql, p) => pool.query(sql, p).then((r) => r.rows);

/**
 * Multi-modal link graph for a case.
 *
 * Nodes are heterogeneous - a subscriber, the handset it runs on, the services
 * it talks to, the towers it was seen at, the NAT addresses it was given, and
 * the VoIP relays that carried its calls. Edges are typed and weighted by event
 * count, so an analyst can raise the threshold until only strong links survive.
 *
 * Destination IPs are folded into one node per org+app: 996 raw IPs is an
 * unreadable hairball, ~15 services is a picture. VoIP relays are the exception
 * and stay per-IP, because those individual addresses are what a TSP
 * requisition needs to name the B-party.
 */
router.get('/', async (req, res) => {
  const caseId = +req.params.id;
  const minWeight = Math.max(1, +req.query.minWeight || 1);
  const topTowers = Math.min(+req.query.topTowers || 40, 300);
  const topIps = Math.min(+req.query.topIps || 25, 300);

  const [subjects, devices, services, towers, relays, natIps, moves] = await Promise.all([
    q(`SELECT msisdn, count(*)::int AS events,
              min(event_start) AS first_seen, max(event_start) AS last_seen
       FROM ipdr_events WHERE case_id=$1 GROUP BY msisdn`, [caseId]),

    q(`SELECT msisdn, imei, imsi, count(*)::int AS events
       FROM ipdr_events WHERE case_id=$1 AND imei IS NOT NULL
       GROUP BY msisdn, imei, imsi`, [caseId]),

    q(`SELECT msisdn,
              COALESCE(dest_org,'Unresolved') AS org,
              COALESCE(dest_app,'Other')      AS app,
              COALESCE(dest_category,'Unresolved') AS category,
              count(*)::int AS events,
              count(DISTINCT dest_ip)::int AS ips
       FROM enriched_events
       WHERE case_id=$1 AND dest_ip IS NOT NULL AND NOT COALESCE(is_voip,false)
       GROUP BY 1,2,3,4`, [caseId]),

    q(`SELECT e.msisdn, e.cgi, c.lat, c.lon, c.circle, count(*)::int AS events
       FROM ipdr_events e LEFT JOIN cells c ON c.cgi=e.cgi
       WHERE e.case_id=$1 AND e.cgi IS NOT NULL
       GROUP BY 1,2,3,4,5 ORDER BY events DESC LIMIT $2`, [caseId, topTowers]),

    q(`SELECT e.msisdn, host(e.dest_ip) AS ip,
              COALESCE(i.org,'Unknown') AS org, count(*)::int AS events
       FROM ipdr_events e
       JOIN port_intel p ON p.port=e.dest_port AND p.is_voip
       LEFT JOIN LATERAL (SELECT org FROM ip_intel WHERE network >>= e.dest_ip
                          ORDER BY source='officer' DESC, masklen(network) DESC LIMIT 1) i ON true
       WHERE e.case_id=$1 GROUP BY 1,2,3 ORDER BY events DESC`, [caseId]),

    q(`SELECT msisdn, host(src_public_ip) AS ip, count(*)::int AS events,
              count(DISTINCT src_public_port)::int AS ports
       FROM ipdr_events WHERE case_id=$1 AND src_public_ip IS NOT NULL
       GROUP BY 1,2 ORDER BY events DESC LIMIT $2`, [caseId, topIps]),

    // Consecutive cell changes -> a movement chain, so towers form a path
    // rather than 37 unrelated spokes.
    q(`SELECT msisdn, prev_cgi, cgi, count(*)::int AS moves
       FROM (
         SELECT msisdn, cgi,
                lag(cgi) OVER (PARTITION BY msisdn ORDER BY event_start) AS prev_cgi
         FROM ipdr_events WHERE case_id=$1 AND cgi IS NOT NULL
       ) t
       WHERE prev_cgi IS NOT NULL AND prev_cgi <> cgi
       GROUP BY 1,2,3`, [caseId]),
  ]);

  const nodes = new Map();
  const edges = [];
  const add = (id, type, family, label, weight, meta = {}) => {
    const n = nodes.get(id);
    if (n) { n.weight += weight; Object.assign(n.meta, meta); return n; }
    const node = { id, type, family, label, weight, meta };
    nodes.set(id, node);
    return node;
  };
  const link = (source, target, type, weight, meta = {}) =>
    edges.push({ id: `${source}|${target}|${type}`, source, target, type, weight, meta });

  for (const s of subjects) {
    add(`msisdn:${s.msisdn}`, 'msisdn', 'subject', s.msisdn, s.events,
        { events: s.events, first_seen: s.first_seen, last_seen: s.last_seen });
  }
  for (const d of devices) {
    const dev = `imei:${d.imei}`;
    add(dev, 'imei', 'subject', d.imei, d.events, { imsi: d.imsi, events: d.events });
    link(`msisdn:${d.msisdn}`, dev, 'uses-device', d.events);
    if (d.imsi) {
      add(`imsi:${d.imsi}`, 'imsi', 'subject', d.imsi, d.events, { events: d.events });
      link(dev, `imsi:${d.imsi}`, 'sim', d.events);
    }
  }
  for (const s of services) {
    if (s.events < minWeight) continue;
    const id = `svc:${s.org}|${s.app}`;
    add(id, 'service', 'endpoint', s.org === s.app ? s.org : `${s.org} · ${s.app}`,
        s.events, { org: s.org, app: s.app, category: s.category, ips: s.ips, events: s.events });
    link(`msisdn:${s.msisdn}`, id, 'connects-to', s.events, { category: s.category });
  }
  for (const t of towers) {
    if (t.events < minWeight) continue;
    const id = `cell:${t.cgi}`;
    add(id, 'tower', 'place', t.cgi, t.events,
        { lat: t.lat, lon: t.lon, circle: t.circle, events: t.events });
    link(`msisdn:${t.msisdn}`, id, 'seen-at', t.events);
  }
  // A relay is infrastructure belonging to an org, so hang it off that org's
  // service node where we have one. That turns 57 spokes into a hierarchy and
  // makes "which provider carried these calls" readable at a glance.
  const svcByOrg = new Map();
  for (const n of nodes.values()) {
    if (n.type === 'service' && n.meta.org && !svcByOrg.has(n.meta.org)) svcByOrg.set(n.meta.org, n.id);
  }
  for (const r of relays) {
    const id = `relay:${r.ip}`;
    add(id, 'relay', 'endpoint', r.ip, r.events, { org: r.org, events: r.events });
    const parent = svcByOrg.get(r.org);
    if (parent) link(parent, id, 'voip-relay', r.events, { org: r.org });
    else link(`msisdn:${r.msisdn}`, id, 'voip-relay', r.events, { org: r.org });
  }
  for (const n of natIps) {
    if (n.events < minWeight) continue;
    const id = `pubip:${n.ip}`;
    add(id, 'public_ip', 'endpoint', n.ip, n.events, { ports: n.ports, events: n.events });
    link(`msisdn:${n.msisdn}`, id, 'nat-address', n.events, { ports: n.ports });
  }

  for (const mv of moves) {
    const a = `cell:${mv.prev_cgi}`, b = `cell:${mv.cgi}`;
    if (nodes.has(a) && nodes.has(b)) link(a, b, 'moved-to', mv.moves);
  }

  const present = new Set(nodes.keys());
  res.json({
    nodes: [...nodes.values()],
    edges: edges.filter((e) => present.has(e.source) && present.has(e.target)),
  });
});
