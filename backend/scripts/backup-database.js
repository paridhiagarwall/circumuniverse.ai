// Dumps the database (DATABASE_URL) via pg_dump and uploads it to a private
// Supabase Storage bucket. Run manually (`node scripts/backup-database.js`
// from backend/, with DATABASE_URL pointed at whichever DB you mean to back
// up) or on a schedule via .github/workflows/backup.yml.
//
// Restore: download the dump from the bucket (Supabase dashboard -> Storage,
// or the JS client), then:
//   pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" the-file.dump
//
// Requires the `postgresql-client` package (for pg_dump/pg_restore) — already
// installed by the backup workflow; install locally via your OS package
// manager if running this by hand.
import { createClient } from '@supabase/supabase-js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { selectBackupsToDelete } from './backupRetention.js';

const execFileAsync = promisify(execFile);

const { DATABASE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_BACKUP_BUCKET } = process.env;

if (!DATABASE_URL) {
  console.error('DATABASE_URL is required (the database to back up).');
  process.exit(1);
}
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required (where the dump gets uploaded).');
  process.exit(1);
}

const bucket = SUPABASE_BACKUP_BUCKET || 'database-backups';
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const run = async () => {
  const timestamp = new Date().toISOString().replace(/:/g, '-');
  const dumpPath = path.join(os.tmpdir(), `sne-platform-${timestamp}.dump`);

  console.log(`Running pg_dump -> ${dumpPath}`);
  // -Fc: pg_dump's own compressed "custom" format — smaller than plain SQL,
  // and pg_restore can select individual tables from it if a full restore
  // is ever more than what's needed.
  try {
    await execFileAsync('pg_dump', ['-Fc', '-f', dumpPath, DATABASE_URL]);
  } catch (err) {
    // execFile's own error message embeds the whole command line, which
    // includes DATABASE_URL and therefore the DB password. Report stderr only.
    throw new Error(`pg_dump failed: ${(err.stderr || 'unknown error').trim()}`);
  }

  const buffer = await fs.readFile(dumpPath);
  const key = `backups/${timestamp}.dump`;

  console.log(`Uploading ${buffer.length} bytes to ${bucket}/${key}`);
  const { error } = await supabase.storage.from(bucket).upload(key, buffer, {
    contentType: 'application/octet-stream',
    upsert: false,
  });
  if (error) throw error;

  await fs.unlink(dumpPath);
  console.log('Backup complete.');

  // Keep the newest BACKUP_KEEP dumps (default 30, about a month of nightlies).
  // Runs only after a successful upload, and a failure here never fails the
  // backup itself.
  try {
    const keep = Number(process.env.BACKUP_KEEP || 30);
    const { data: files, error: listError } = await supabase.storage.from(bucket).list('backups', { limit: 1000 });
    if (listError) throw listError;
    const stale = selectBackupsToDelete(files.map((f) => f.name), keep);
    if (stale.length) {
      const { error: removeError } = await supabase.storage.from(bucket).remove(stale.map((name) => `backups/${name}`));
      if (removeError) throw removeError;
    }
    console.log(`Retention: keeping the newest ${keep}, deleted ${stale.length}.`);
  } catch (err) {
    console.warn('Retention cleanup failed (the backup itself succeeded):', err.message || err);
  }
};

run().catch((err) => {
  console.error('Backup failed:', err.message || err);
  process.exit(1);
});
