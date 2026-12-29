import {
  CLIENT_DIST_DIR,
  DB_PATH,
  PORT,
  UPLOAD_DIR,
  ensureDataDirs,
  getSessionSecret,
} from './config.js';
import { createDatabase } from './db.js';
import { createApp } from './app.js';

ensureDataDirs();
const db = createDatabase(DB_PATH);
const sessionSecret = getSessionSecret();

const app = createApp({
  db,
  uploadDir: UPLOAD_DIR,
  sessionSecret,
  clientDistDir: CLIENT_DIST_DIR,
});

app.listen(PORT, () => {
  console.log(`Ajaia Docs server listening on http://localhost:${PORT}`);
  console.log(`SQLite DB: ${DB_PATH}`);
});
