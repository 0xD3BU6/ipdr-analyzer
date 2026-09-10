import { Router } from 'express';
import { pool } from '../db/index.js';

export const router = Router({ mergeParams: true });
const q = (sql, p) => pool.query(sql, p).then((r) => r.rows);

/**
 * "Impossible travel" - the subject appearing in two places no vehicle could
 * connect - is a real signal (cloned SIM, shared handset, bad TSP geo), but it
 * is easy to fake with a bad threshold.
 *
 * A handset idling between two overlapping towers produces hops of a few km in
 * seconds, i.e. apparent speeds in the hundreds of km/h. That is cell
 * reselection, not motion. Measured on real data: 31 of 92 hops exceed
 * 150 km/h, and every one is under 23 km.
 *
 * So a flag needs BOTH a speed no vehicle sustains AND a distance too large to
 * be tower breathing. Anything less produces alerts an investigator will learn
 * to ignore, which is worse than no detector at all.
 */
const IMPLAUSIBLE_KMPH = 150;
const IMPLAUSIBLE_MIN_KM = 25;

router.get('/', async (req, res) => {
  const caseId = +req.params.id;

  const [towers, trajectory, calls] = await Promise.all([
    // Dwell: how long the subject sat on each tower, not just how many events.
    q(`SELECT e.cgi, c.lat, c.lon, c.circle,
              count(*)::int AS events,
              count(DISTINCT date_trunc('day', e.event_start))::int AS days,
              min(e.event_start) AS first_seen,
              max(e.event_start) AS last_seen,
              EXTRACT(epoch FROM max(e.event_start) - min(e.event_start))::int AS span_s
       FROM ipdr_events e JOIN cells c ON c.cgi = e.cgi
       WHERE e.case_id=$1 AND c.lat IS NOT NULL
       GROUP BY 1,2,3,4 ORDER BY events DESC`, [caseId]),

    // One row per tower change, with the implied speed of that hop.
    q(`WITH hits AS (
         SELECT e.msisdn, e.event_start, e.cgi, c.lat, c.lon,
                lag(e.cgi)         OVER w AS prev_cgi,
                lag(c.lat)         OVER w AS prev_lat,
                lag(c.lon)         OVER w AS prev_lon,
                lag(e.event_start) OVER w AS prev_time
         FROM ipdr_events e JOIN cells c ON c.cgi = e.cgi
         WHERE e.case_id=$1 AND c.lat IS NOT NULL
         WINDOW w AS (PARTITION BY e.msisdn ORDER BY e.event_start)
       )
       SELECT msisdn, event_start, cgi, lat, lon, prev_cgi, prev_time,
              ST_Distance(ST_MakePoint(lon,lat)::geography,
                          ST_MakePoint(prev_lon,prev_lat)::geography)/1000.0 AS km,
              EXTRACT(epoch FROM event_start - prev_time)/3600.0 AS hours
       FROM hits
       WHERE prev_cgi IS NOT NULL AND prev_cgi <> cgi
       ORDER BY event_start`, [caseId]),

    q(`SELECT id, started_at, duration_s, app, confidence, lat, lon, cgi
       FROM voip_sessions
       WHERE case_id=$1 AND lat IS NOT NULL ORDER BY started_at`, [caseId]),
  ]);

  const legs = trajectory.map((t) => {
    const kmph = t.hours > 0 ? t.km / t.hours : null;
    return {
      at: t.event_start, from_cgi: t.prev_cgi, to_cgi: t.cgi,
      lat: +t.lat, lon: +t.lon,
      km: t.km == null ? null : +(+t.km).toFixed(2),
      minutes: t.hours == null ? null : Math.round(t.hours * 60),
      kmph: kmph == null ? null : Math.round(kmph),
      implausible: kmph != null && kmph > IMPLAUSIBLE_KMPH && t.km > IMPLAUSIBLE_MIN_KM,
    };
  });

  res.json({
    towers, legs, calls,
    implausible: { kmph: IMPLAUSIBLE_KMPH, minKm: IMPLAUSIBLE_MIN_KM },
  });
});

/**
 * Geofence: which events fall inside a circle during a window.
 * This is the "was the target at the crime scene" question, answered with a
 * spatial index rather than by eyeballing a tower list.
 */
router.post('/geofence', async (req, res) => {
  const caseId = +req.params.id;
  const { lat, lon, radiusM = 2000, from, to } = req.body ?? {};
  if (typeof lat !== 'number' || typeof lon !== 'number') {
    return res.status(400).json({ error: 'lat and lon are required numbers' });
  }
  const r = Math.min(Math.max(+radiusM || 2000, 50), 200000);

  const params = [caseId, lon, lat, r];
  let timeClause = '';
  if (from) { params.push(from); timeClause += ` AND e.event_start >= $${params.length}`; }
  if (to)   { params.push(to);   timeClause += ` AND e.event_start <= $${params.length}`; }

  const [hits, towersInside, callsInside] = await Promise.all([
    q(`SELECT e.msisdn, count(*)::int AS events,
              count(DISTINCT e.cgi)::int AS towers,
              min(e.event_start) AS first_seen, max(e.event_start) AS last_seen
       FROM ipdr_events e JOIN cells c ON c.cgi=e.cgi
       WHERE e.case_id=$1 AND c.geom IS NOT NULL
         AND ST_DWithin(c.geom, ST_SetSRID(ST_MakePoint($2,$3),4326)::geography, $4)
         ${timeClause}
       GROUP BY e.msisdn ORDER BY events DESC`, params),

    q(`SELECT DISTINCT c.cgi, c.lat, c.lon,
              round((ST_Distance(c.geom, ST_SetSRID(ST_MakePoint($2,$3),4326)::geography))::numeric) AS metres
       FROM ipdr_events e JOIN cells c ON c.cgi=e.cgi
       WHERE e.case_id=$1 AND c.geom IS NOT NULL
         AND ST_DWithin(c.geom, ST_SetSRID(ST_MakePoint($2,$3),4326)::geography, $4)
         ${timeClause}
       ORDER BY metres`, params),

    q(`SELECT v.id, v.started_at, v.duration_s, v.app, v.confidence, v.lat, v.lon
       FROM voip_sessions v
       WHERE v.case_id=$1 AND v.lat IS NOT NULL
         AND ST_DWithin(ST_SetSRID(ST_MakePoint(v.lon,v.lat),4326)::geography,
                        ST_SetSRID(ST_MakePoint($2,$3),4326)::geography, $4)
       ORDER BY v.started_at`, [caseId, lon, lat, r]),
  ]);

  res.json({ centre: { lat, lon }, radiusM: r, hits, towers: towersInside, calls: callsInside });
});
