import './lib/env.js';
import express from 'express';
import cors from 'cors';
import { router as cases } from './routes/cases.js';
import { router as graph } from './routes/graph.js';
import { router as map } from './routes/map.js';
import { router as admin } from './routes/admin.js';

const app = express();
app.use(cors());
app.use(express.json());
app.use('/api/cases/:id/graph', graph);
app.use('/api/cases/:id/map', map);
app.use('/api/cases', admin);
app.use('/api/cases', cases);
app.get('/api/health', (_q, r) => r.json({ ok: true }));

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`API on http://localhost:${port}`));
