-- Airtel repeats the session's Uplink_Vol/Downlink_Vol on EVERY event row of
-- that session. Summing them per-event over-reports by ~400x. Analysts must
-- always aggregate volume from data_sessions, never from ipdr_events.
CREATE OR REPLACE VIEW data_sessions AS
SELECT DISTINCT ON (case_id, msisdn, charging_id, session_start)
       case_id, msisdn, imei, imsi, charging_id,
       session_start, session_end,
       EXTRACT(epoch FROM session_end - session_start)::int AS session_secs,
       uplink_bytes, downlink_bytes,
       uplink_bytes + downlink_bytes AS total_bytes,
       apn, access_type, home_circle, roaming_circle
FROM ipdr_events
WHERE session_start IS NOT NULL
ORDER BY case_id, msisdn, charging_id, session_start, event_start;

-- Every event with its destination resolved to an org/app/category.
-- Officer-curated rows outrank seed rows; longest prefix wins within a source.
CREATE OR REPLACE VIEW enriched_events AS
SELECT e.*,
       i.org  AS dest_org,
       i.app  AS dest_app,
       i.category AS dest_category,
       i.country  AS dest_country,
       p.service  AS port_service,
       p.category AS port_category,
       p.is_voip
FROM ipdr_events e
LEFT JOIN LATERAL (
  SELECT org, app, category, country FROM ip_intel
   WHERE network >>= e.dest_ip
   ORDER BY source = 'officer' DESC, masklen(network) DESC
   LIMIT 1
) i ON true
LEFT JOIN port_intel p ON p.port = e.dest_port;

-- The NAT translation table: what a reverse-IP requisition actually needs.
CREATE OR REPLACE VIEW nat_bindings AS
SELECT case_id, msisdn, src_public_ip, src_public_port, src_private_ip,
       min(event_start) AS first_seen,
       max(event_start) AS last_seen,
       count(*) AS events
FROM ipdr_events
WHERE src_public_ip IS NOT NULL AND src_public_port IS NOT NULL
GROUP BY 1,2,3,4,5;
