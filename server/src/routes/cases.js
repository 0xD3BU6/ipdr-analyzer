import { Router } from 'express';
import { pool } from '../db/index.js';

export const router = Router();
const q = (sql, p) => pool.query(sql, p).then((r) => r.rows);

router.get('/', async (_req, res) => {
  res.json(await q(`
    SELECT c.id, c.name, c.crime_no, c.created_at,
           count(DISTINCT f.id)::int AS files,
           COALESCE(sum(f.row_count),0)::int AS records,
           min(f.period_start) AS period_start,
           max(f.period_end)   AS period_end
    FROM cases c LEFT JOIN source_files f ON f.case_id = c.id
    GROUP BY c.id ORDER BY c.created_at DESC`));
});

router.get('/:id/summary', async (req, res) => {
  const id = +req.params.id;
  const [[kase], [ev], [sess], [calls], [towers], files] = await Promise.all([
    q('SELECT * FROM cases WHERE id=$1', [id]),
    q(`SELECT count(*)::int AS events,
              count(DISTINCT msisdn)::int AS msisdns,
              count(DISTINCT imei)::int   AS imeis,
              count(DISTINCT dest_ip)::int AS dest_ips,
              min(event_start) AS first_event, max(event_start) AS last_event
       FROM ipdr_events WHERE case_id=$1`, [id]),
    // Volume MUST come from data_sessions - see 003_views.sql
    q(`SELECT count(*)::int AS sessions,
              COALESCE(sum(total_bytes),0)::bigint AS total_bytes,
              COALESCE(sum(uplink_bytes),0)::bigint AS up_bytes,
              COALESCE(sum(downlink_bytes),0)::bigint AS down_bytes
       FROM data_sessions WHERE case_id=$1`, [id]),
    q(`SELECT count(*)::int AS total,
              count(*) FILTER (WHERE confidence='answered')::int AS answered,
              COALESCE(sum(duration_s) FILTER (WHERE confidence='answered'),0)::int AS answered_secs
       FROM voip_sessions WHERE case_id=$1`, [id]),
    q(`SELECT count(DISTINCT cgi)::int AS towers,
              count(DISTINCT roaming_circle)::int AS circles
       FROM ipdr_events WHERE case_id=$1 AND cgi IS NOT NULL`, [id]),
    q(`SELECT id, filename, operator, target_msisdn, row_count, rejected_count,
              sha256, period_start, period_end, imported_at
       FROM source_files WHERE case_id=$1 ORDER BY imported_at`, [id]),
  ]);
  if (!kase) return res.status(404).json({ error: 'case not found' });
  res.json({ ...kase, ...ev, ...sess, calls, ...towers, files });
});

router.get('/:id/calls', async (req, res) => {
  res.json(await q(`
    SELECT id, msisdn, app, started_at, ended_at, duration_s, packet_count,
           confidence, cgi, lat, lon,
           array_length(relay_ips,1)::int AS relay_count,
           (SELECT array_agg(host(ip)) FROM unnest(relay_ips) ip) AS relay_ips
    FROM voip_sessions WHERE case_id=$1 ORDER BY started_at`, [+req.params.id]));
});

/** Hourly activity histogram, split into the streams an analyst cares about. */
router.get('/:id/activity', async (req, res) => {
  res.json(await q(`
    SELECT date_trunc('hour', event_start) AS bucket,
           count(*)::int AS events,
           count(*) FILTER (WHERE dest_port = 53)::int   AS dns,
           count(*) FILTER (WHERE is_voip)::int          AS voip,
           count(*) FILTER (WHERE dest_port <> 53 AND NOT COALESCE(is_voip,false))::int AS other
    FROM enriched_events WHERE case_id=$1
    GROUP BY 1 ORDER BY 1`, [+req.params.id]));
});

router.get('/:id/apps', async (req, res) => {
  res.json(await q(`
    SELECT COALESCE(dest_org,'Unresolved') AS org,
           COALESCE(dest_app,'-')          AS app,
           COALESCE(dest_category,'Unresolved') AS category,
           count(*)::int AS events
    FROM enriched_events WHERE case_id=$1 AND dest_ip IS NOT NULL
    GROUP BY 1,2,3 ORDER BY events DESC`, [+req.params.id]));
});

router.get('/:id/towers', async (req, res) => {
  res.json(await q(`
    SELECT e.cgi, c.lat, c.lon, c.circle,
           count(*)::int AS events,
           min(e.event_start) AS first_seen, max(e.event_start) AS last_seen
    FROM ipdr_events e JOIN cells c ON c.cgi = e.cgi
    WHERE e.case_id=$1 AND c.lat IS NOT NULL
    GROUP BY e.cgi, c.lat, c.lon, c.circle ORDER BY events DESC`, [+req.params.id]));
});

router.get('/:id/events', async (req, res) => {
  const limit = Math.min(+req.query.limit || 100, 1000);
  const offset = +req.query.offset || 0;
  const noDns = req.query.noDns === '1';
  res.json(await q(`
    SELECT event_start, host(dest_ip) AS dest_ip, dest_port, dest_org, dest_app, dest_category,
           port_service, is_voip, host(src_public_ip) AS src_public_ip, src_public_port,
           host(src_private_ip) AS src_private_ip, cgi, access_type, roaming_circle
    FROM enriched_events
    WHERE case_id=$1 ${noDns ? 'AND dest_port IS DISTINCT FROM 53' : ''}
    ORDER BY event_start LIMIT $2 OFFSET $3`, [+req.params.id, limit, offset]));
});
