import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// .env lives at the repo root, one level above server/
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
dotenv.config({ path: path.join(root, '.env') });
dotenv.config();
