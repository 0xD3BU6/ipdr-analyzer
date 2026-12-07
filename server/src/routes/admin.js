import { Router } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../db/index.js';
import { ingestFile } from '../ingest/pipeline.js';
import { rebuildVoipSessions } from '../analysis/voip.js';

export const router = Router();
const q = (sql, p) => pool.query(sql, p).then((r) => r.rows);

const UPLOAD_DIR = path.resolve(process.cwd(), '../data/uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const upload = multer({
  dest: UPLOAD_DIR,
  limits: { fileSize: 2 * 1024 * 1024 * 1024 },   // 2 GB per file
});

const actor = (req) => req.header('x-actor') || 'analyst';

router.post('/', async (req, res) => {
  const { name, crime_no, description } = req.body ?? {};
  if (!name?.trim()) return res.status(400).json({ error: 'name is required' });
  const [c] = await q(
    `INSERT INTO cases (name, crime_no, description, created_by)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [name.trim(), crime_no?.trim() || null, description?.trim() || null, actor(req)]
  );
  await q(`INSERT INTO audit_log (actor, action, case_id, detail) VALUES ($1,'case.create',$2,$3)`,
          [actor(req), c.id, { name: c.name }]);
  res.status(201).json(c);
});

router.patch('/:id', async (req, res) => {
  const { name, crime_no, description } = req.body ?? {};
  const [c] = await q(
    `UPDATE cases SET name=COALESCE($2,name), crime_no=COALESCE($3,crime_no),
                      description=COALESCE($4,description)
     WHERE id=$1 RETURNING *`,
    [+req.params.id, name?.trim() || null, crime_no?.trim() || null, description?.trim() || null]
  );
  if (!c) return res.status(404).json({ error: 'case not found' });
  await q(`INSERT INTO audit_log (actor, action, case_id, detail) VALUES ($1,'case.update',$2,$3)`,
          [actor(req), c.id, { name: c.name }]);
  res.json(c);
});

router.delete('/:id', async (req, res) => {
  const id = +req.params.id;
  const [c] = await q('SELECT * FROM cases WHERE id=$1', [id]);
  if (!c) return res.status(404).json({ error: 'case not found' });
  await q('DELETE FROM cases WHERE id=$1', [id]);
  await q(`INSERT INTO audit_log (actor, action, case_id, detail) VALUES ($1,'case.delete',$2,$3)`,
          [actor(req), id, { name: c.name }]);
  res.json({ deleted: true, id });
});

/** Upload one or more raw IPDR files straight into a case. */
router.post('/:id/files', upload.array('files', 25), async (req, res) => {
  const caseId = +req.params.id;
  const [kase] = await q('SELECT id FROM cases WHERE id=$1', [caseId]);
  if (!kase) return res.status(404).json({ error: 'case not found' });
  if (!req.files?.length) return res.status(400).json({ error: 'no files uploaded' });

  const db = await pool.connect();
  const results = [];
  try {
    for (const f of req.files) {
      // multer writes a random name; ingest wants the original for the record
      const target = path.join(UPLOAD_DIR, `${f.filename}__${f.originalname}`);
      fs.renameSync(f.path, target);
      try {
        const r = await ingestFile(db, { caseId, filePath: target, actor: actor(req) });
        results.push({ file: f.originalname, ...r });
      } catch (e) {
        results.push({ file: f.originalname, error: e.message });
      }
    }
    const anyImported = results.some((r) => r.imported > 0);
    if (anyImported) await rebuildVoipSessions(db, caseId);
    res.json({ results });
  } finally {
    db.release();
  }
});

router.delete('/:id/files/:fileId', async (req, res) => {
  const [f] = await q('SELECT * FROM source_files WHERE id=$1 AND case_id=$2',
                      [+req.params.fileId, +req.params.id]);
  if (!f) return res.status(404).json({ error: 'file not found' });
  await q('DELETE FROM source_files WHERE id=$1', [f.id]);
  const db = await pool.connect();
  try { await rebuildVoipSessions(db, +req.params.id); } finally { db.release(); }
  await q(`INSERT INTO audit_log (actor, action, case_id, detail) VALUES ($1,'file.delete',$2,$3)`,
          [actor(req), +req.params.id, { filename: f.filename, sha256: f.sha256 }]);
  res.json({ deleted: true });
});

router.get('/:id/audit', async (req, res) => {
  res.json(await q(
    `SELECT id, actor, action, detail, at FROM audit_log
     WHERE case_id=$1 ORDER BY at DESC LIMIT 200`, [+req.params.id]));
});
