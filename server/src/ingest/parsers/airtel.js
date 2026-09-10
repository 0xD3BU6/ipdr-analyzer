import { parse as parseDate } from '../../lib/dates.js';

/**
 * Bharti Airtel "Dynamic IPDR" CSV.
 *
 * Layout quirks this handles:
 *   - 6 preamble lines (operator, circle, "Dynamic IPDR OF Mobile No : X from A to B")
 *   - header row starts with MSISDN_userID
 *   - trailing "This is System generated report / and needs no signature." rows
 *   - header names carry stray leading spaces ("  CGI Latitude")
 *   - dual-stack: v4 and v6 columns are mutually exclusive per row
 *   - "0" is used as a null sentinel for ports
 */
export const id = 'airtel-dynamic-ipdr';
export const operator = 'BHARTI AIRTEL LTD';

const HEADER_TOKEN = 'MSISDN_userID';

export function detect(text) {
  const head = text.slice(0, 4000);
  return head.includes(HEADER_TOKEN) && /AIRTEL/i.test(head);
}

const norm = (s) => (s ?? '').replace(/﻿/g, '').trim();
const nz = (v) => { const s = norm(v); return s === '' ? null : s; };
const num = (v) => { const s = norm(v); if (s === '') return null; const n = Number(s); return Number.isFinite(n) ? n : null; };
// Ports: TSPs write 0 to mean "not captured", not port zero.
const port = (v) => { const n = num(v); return n && n > 0 && n <= 65535 ? n : null; };
const ip = (v) => { const s = norm(v); return s === '' || s === '0' ? null : s; };

export function parseHeader(text) {
  const lines = text.split(/\r?\n/);
  const headerIdx = lines.findIndex((l) => l.startsWith(HEADER_TOKEN));
  if (headerIdx < 0) throw new Error('Airtel IPDR header row not found');
  const preamble = lines.slice(0, headerIdx).filter((l) => norm(l)).join('\n');

  const m = preamble.match(
    /Mobile No\s*:\s*(\d+)\s*from\s*(.+?)\s+to\s+(.+?)\s*$/im
  );
  return {
    headerIdx,
    preamble,
    target_msisdn: m?.[1] ?? null,
    period_start: m ? parseDate(m[2]) : null,
    period_end: m ? parseDate(m[3]) : null,
  };
}

/** Map a CSV record (already keyed by trimmed header) to our canonical event. */
export function mapRow(r) {
  const msisdn = norm(r.MSISDN_userID);
  // Drop the trailer rows: "This is System generated report", a bare date, etc.
  if (!/^\d{6,15}$/.test(msisdn)) return null;

  const eventStart = parseDate(r.Event_Start_Time);
  if (!eventStart) return null;

  const v4Dest = ip(r.Destination_IP4);
  const v6Dest = ip(r.Destination_IP6);
  const v4Src  = ip(r.Source_Public_IPv4);
  const v6Src  = ip(r.Source_Public_IPv6);

  const destIp = v4Dest ?? v6Dest;
  const srcPub = v4Src ?? v6Src;

  const home = nz(r.Home_Circle);
  const roam = nz(r.Roaming_Circle);

  return {
    msisdn,
    imei: nz(r.IMEI),
    imsi: nz(r.IMSI),

    event_start:   eventStart,
    session_start: parseDate(r.Session_Start_Time),
    session_end:   parseDate(r.Session_End_Time),
    duration_s:    num(r.Duration),

    uplink_bytes:   num(r.Uplink_Vol),
    downlink_bytes: num(r.Downlink_Vol),

    src_private_ip:   ip(r.Source_Private_IPV4),
    src_handset_port: port(r.Source_Handset_Port),
    src_public_ip:    srcPub,
    src_public_port:  port(r.Source_Public_Port),
    dest_ip:          destIp,
    dest_port:        port(r.Destination_Port),
    ip_version:       destIp ? (destIp.includes(':') ? 6 : 4) : null,

    apn:            nz(r.Access_Point_Name),
    gw_ip:          ip(r.PACO_GW_IP),
    access_type:    nz(r['2g/4g/5g']),
    charging_id:    nz(r.Charging_ID),
    pre_post:       nz(r.Pre_Post),
    home_circle:    home,
    roaming_circle: roam,
    is_roaming:     home && roam ? home !== roam : null,

    cgi: nz(r.CGI),
    lat: num(r['CGI Latitude']),
    lon: num(r['CGI Longitude']),
  };
}
