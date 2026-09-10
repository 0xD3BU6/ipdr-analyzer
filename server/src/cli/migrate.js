import '../lib/env.js';
import { migrate, pool } from '../db/index.js';
console.log('Running migrations...');
await migrate();
console.log('Done.');
await pool.end();
