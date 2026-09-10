/**
 * TSP timestamps are local (IST) wall-clock with no zone marker.
 * Getting this wrong by an hour identifies the wrong subscriber, so the
 * offset is explicit and recorded, never inferred from the server's TZ.
 */
export const SOURCE_TZ_OFFSET_MIN = 330; // IST = UTC+05:30

const MONTHS = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11 };

// 09-Jul-2026 00:08:24  |  09/07/2026 00:08:24  |  2026-07-09 00:08:24
const PATTERNS = [
  /^(\d{1,2})-([A-Za-z]{3})-(\d{4})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/,
  /^(\d{1,2})\/(\d{1,2})\/(\d{4})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/,
  /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/,
];

export function parse(input, offsetMin = SOURCE_TZ_OFFSET_MIN) {
  const s = (input ?? '').toString().trim();
  if (!s) return null;

  let y, mo, d, h, mi, sec;
  let m = s.match(PATTERNS[0]);
  if (m) {
    d = +m[1]; mo = MONTHS[m[2].toLowerCase()]; y = +m[3];
    h = +m[4]; mi = +m[5]; sec = +(m[6] ?? 0);
    if (mo === undefined) return null;
  } else if ((m = s.match(PATTERNS[1]))) {
    d = +m[1]; mo = +m[2] - 1; y = +m[3]; h = +m[4]; mi = +m[5]; sec = +(m[6] ?? 0);
  } else if ((m = s.match(PATTERNS[2]))) {
    y = +m[1]; mo = +m[2] - 1; d = +m[3]; h = +m[4]; mi = +m[5]; sec = +(m[6] ?? 0);
  } else {
    return null;
  }
  const utcMs = Date.UTC(y, mo, d, h, mi, sec) - offsetMin * 60_000;
  const dt = new Date(utcMs);
  return Number.isNaN(dt.getTime()) ? null : dt;
}
