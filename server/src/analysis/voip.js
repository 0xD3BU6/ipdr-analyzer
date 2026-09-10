/**
 * Reconstruct VoIP calls from IPDR.
 *
 * When a WhatsApp / Messenger / Signal call is placed, the handset talks to the
 * app's STUN/TURN relays (port 3478) to punch through NAT. Those relay flows are
 * the only trace an end-to-end encrypted call leaves in IPDR — the content is
 * unreadable, but the *call itself*, its start, its duration and the relay IPs
 * are all recoverable. Those relay IPs + timestamps are exactly what goes into a
 * TSP requisition to unmask the B-party.
 *
 * Method: bucket a target's STUN events into bursts separated by more than
 * GAP_S of silence; each burst is one call attempt.
 */
const GAP_S = 120;          // silence that ends a call
const ANSWERED_MIN_S = 30;  // sustained relay traffic => call was picked up
const ATTEMPT_MIN_PKTS = 2;

export async function rebuildVoipSessions(db, caseId) {
  const { rows } = await db.query(
    `SELECT e.msisdn, e.event_start, e.dest_ip, e.cgi, e.lat, e.lon,
            e.uplink_bytes, e.downlink_bytes,
            i.org, i.app
       FROM ipdr_events e
       JOIN port_intel p ON p.port = e.dest_port AND p.is_voip
       LEFT JOIN LATERAL (
         SELECT org, app FROM ip_intel
          WHERE network >>= e.dest_ip
          ORDER BY source = 'officer' DESC, masklen(network) DESC
          LIMIT 1
       ) i ON true
      WHERE e.case_id = $1
      ORDER BY e.msisdn, e.event_start`,
    [caseId]
  );

  await db.query('DELETE FROM voip_sessions WHERE case_id=$1', [caseId]);
  if (!rows.length) return { calls: 0 };

  const bursts = [];
  let cur = null;
  for (const r of rows) {
    const t = new Date(r.event_start);
    if (cur && r.msisdn === cur.msisdn && (t - cur.last) / 1000 <= GAP_S) {
      cur.last = t;
      cur.events.push(r);
    } else {
      if (cur) bursts.push(cur);
      cur = { msisdn: r.msisdn, first: t, last: t, events: [r] };
    }
  }
  if (cur) bursts.push(cur);

  let n = 0;
  for (const b of bursts) {
    const dur = Math.round((b.last - b.first) / 1000);
    const pkts = b.events.length;
    const confidence =
      dur >= ANSWERED_MIN_S ? 'answered'
      : pkts >= ATTEMPT_MIN_PKTS ? 'attempt'
      : 'signalling';

    const relays = [...new Set(b.events.map((e) => e.dest_ip).filter(Boolean))];
    const app =
      b.events.map((e) => e.app).find(Boolean) ??
      b.events.map((e) => e.org).find(Boolean) ??
      'Unknown';
    const anchor = b.events.find((e) => e.cgi) ?? b.events[0];

    await db.query(
      `INSERT INTO voip_sessions
         (case_id, msisdn, app, started_at, ended_at, duration_s, packet_count,
          relay_ips, uplink_bytes, downlink_bytes, cgi, lat, lon, confidence)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::inet[],$9,$10,$11,$12,$13,$14)`,
      [caseId, b.msisdn, app, b.first, b.last, dur, pkts, relays,
       sum(b.events, 'uplink_bytes'), sum(b.events, 'downlink_bytes'),
       anchor.cgi, anchor.lat, anchor.lon, confidence]
    );
    n++;
  }
  return { calls: n };
}

const sum = (arr, k) => arr.reduce((a, e) => a + (Number(e[k]) || 0), 0);
