import '../lib/env.js';
import { pool } from '../db/index.js';
import { ingestFile } from '../ingest/pipeline.js';
import { rebuildVoipSessions } from '../analysis/voip.js';

const [caseName, ...files] = process.argv.slice(2);
if (!caseName || !files.length) {
  console.error('usage: npm run ingest -- "<case name>" <file.csv> [more.csv...]');
  process.exit(1);
}

const db = await pool.connect();
try {
  const { rows: [kase] } = await db.query(
    `INSERT INTO cases (name, created_by) VALUES ($1,'cli')
     RETURNING *`, [caseName]);
  console.log(`Case #${kase.id}  "${kase.name}"`);

  for (const f of files) {
    const r = await ingestFile(db, { caseId: kase.id, filePath: f });
    if (r.duplicate) { console.log(`  ${f}: ${r.message}`); continue; }
    console.log(`  ${f}`);
    console.log(`    parser   ${r.parser}`);
    console.log(`    target   ${r.header.target_msisdn}  ${r.header.period_start?.toISOString()} -> ${r.header.period_end?.toISOString()}`);
    console.log(`    imported ${r.imported}  rejected ${r.rejected}`);
    console.log(`    sha256   ${r.sha256}`);
  }

  const v = await rebuildVoipSessions(db, kase.id);
  console.log(`  VoIP sessions reconstructed: ${v.calls}`);
  console.log(`\nCase id = ${kase.id}`);
} finally {
  db.release();
  await pool.end();
}
