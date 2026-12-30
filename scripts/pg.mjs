// Local Postgres without Docker: embedded-postgres binaries. Dev/demo only.
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import EmbeddedPostgres from 'embedded-postgres';

dotenv.config();

const port = 54329;
const dataDir = path.resolve('.pgdata');
const fresh = !fs.existsSync(dataDir);

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'postgres',
  password: 'postgres',
  port,
  persistent: true,
});

if (fresh) {
  console.log('Initialising embedded Postgres…');
  await pg.initialise();
}
await pg.start();
for (const db of ['auction_demo_dev', 'auction_demo_test']) {
  try {
    await pg.createDatabase(db);
    console.log('Created database', db);
  } catch {
    /* already exists */
  }
}
console.log(`Postgres ready on 127.0.0.1:${port}`);

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  try {
    await pg.stop();
  } catch {
    /* ignore */
  }
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setInterval(() => {}, 1 << 30);
