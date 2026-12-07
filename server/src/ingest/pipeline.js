import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { parse as parseCsv } from 'csv-parse/sync';
import copyFrom from 'pg-copy-streams';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import * as airtel from './parsers/airtel.js';

const PARSERS = [airtel];

const COLUMNS = [
  'case_id','file_id','msisdn','imei','imsi',
  'event_start','session_start','session_end','duration_s',
  'uplink_bytes','downlink_bytes',
  'src_private_ip','src_handset_port','src_public_ip','src_public_port',
  'dest_ip','dest_port','ip_version',
  'apn','gw_ip','access_type','charging_id','pre_post',
  'home_circle','roaming_circle','is_roaming','cgi','lat','lon',
];

const tsv = (v) => {
  if (v === null || v === undefined) return '\\N';
  if (v instanceof Date) return v.toISOString();
  return String(v).replace(/\\/g, '\\\\').replace(/\t/g, ' ').replace(/\n/g, ' ').replace(/\r/g, '');
};

export function pickParser(text) {
  const p = PARSERS.find((p) => p.detect(text));
  if (!p) throw new Error('No parser matched this file format.');
  return p;
}

export async function ingestFile(db, { caseId, filePath, actor = 'cli' }) {
  const buf = fs.readFileSync(filePath);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const text = buf.toString('utf8');

  const parser = pickParser(text);
  const head = parser.parseHeader(text);

  const { rows: [file] } = await db.query(
    `INSERT INTO source_files
       (case_id, filename, sha256, byte_size, operator, parser,
        target_msisdn, period_start, period_end, preamble, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'importing')
     ON CONFLICT (case_id, sha256) DO NOTHING
     RETURNING *`,
    [caseId, path.basename(filePath).replace(/^[0-9a-f]{16,}__/, ''), sha256, buf.length, parser.operator, parser.id,
     head.target_msisdn, head.period_start, head.period_end, head.preamble]
  );
  if (!file) {
    return { duplicate: true, sha256, message: 'This exact file is already imported in this case.' };
  }

  // Header row onward; trim stray spaces in column names.
  const body = text.split(/\r?\n/).slice(head.headerIdx).join('\n');
  const records = parseCsv(body, {
    columns: (hdr) => hdr.map((h) => h.replace(/﻿/g, '').trim()),
    skip_empty_lines: true,
    relax_column_count: true,
    relax_quotes: true,
    bom: true,
  });

  const mapped = [];
  let rejected = 0;
  for (const r of records) {
    let row;
    try { row = parser.mapRow(r); } catch { row = null; }
    if (row) mapped.push(row); else rejected++;
  }

  if (mapped.length) {
    const stream = db.query(copyFrom.from(
      `COPY ipdr_events (${COLUMNS.join(',')}) FROM STDIN WITH (FORMAT text, NULL '\\N')`
    ));
    const lines = mapped.map((m) =>
      COLUMNS.map((c) => tsv(c === 'case_id' ? caseId : c === 'file_id' ? file.id : m[c])).join('\t')
    );
    await pipeline(Readable.from(lines.map((l) => l + '\n')), stream);
  }

  await upsertCells(db, mapped);

  await db.query(
    `UPDATE source_files SET row_count=$1, rejected_count=$2, status='done' WHERE id=$3`,
    [mapped.length, rejected, file.id]
  );
  await db.query(
    `INSERT INTO audit_log (actor, action, case_id, detail)
     VALUES ($1,'import.file',$2,$3)`,
    [actor, caseId, { file: path.basename(filePath), sha256, rows: mapped.length, rejected }]
  );

  return { fileId: file.id, sha256, imported: mapped.length, rejected, parser: parser.id, header: head };
}

/** Build the tower directory from whatever geo the file carried. */
async function upsertCells(db, rows) {
  const cells = new Map();
  for (const r of rows) {
    if (!r.cgi) continue;
    const c = cells.get(r.cgi) ?? { cgi: r.cgi, lat: r.lat, lon: r.lon, circle: r.roaming_circle, first: r.event_start, last: r.event_start };
    if (r.event_start < c.first) c.first = r.event_start;
    if (r.event_start > c.last) c.last = r.event_start;
    if (c.lat == null) { c.lat = r.lat; c.lon = r.lon; }
    cells.set(r.cgi, c);
  }
  for (const c of cells.values()) {
    // CGI is MCC-MNC-LAC-CellID
    const [mcc, mnc, lac, cid] = c.cgi.split('-');
    await db.query(
      `INSERT INTO cells (cgi, mcc, mnc, lac, cell_id, lat, lon, geom, circle, first_seen, last_seen)
       VALUES ($1,$2,$3,$4,$5,$6,$7,
               CASE WHEN $6::float8 IS NULL THEN NULL
                    ELSE ST_SetSRID(ST_MakePoint($7::float8,$6::float8),4326)::geography END,
               $8,$9,$10)
       ON CONFLICT (cgi) DO UPDATE SET
         first_seen = LEAST(cells.first_seen, EXCLUDED.first_seen),
         last_seen  = GREATEST(cells.last_seen, EXCLUDED.last_seen),
         lat  = COALESCE(cells.lat, EXCLUDED.lat),
         lon  = COALESCE(cells.lon, EXCLUDED.lon),
         geom = COALESCE(cells.geom, EXCLUDED.geom)`,
      [c.cgi, +mcc || null, +mnc || null, +lac || null, +cid || null,
       c.lat, c.lon, c.circle, c.first, c.last]
    );
  }
}
