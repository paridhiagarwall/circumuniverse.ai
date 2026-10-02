import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sequelize from '../config/database.js';
import { getStatus, applyPending, baselineAll } from '../scripts/migrationRunner.js';

let dir;
let table;
let probe;

const write = (name, sql) => fs.writeFile(path.join(dir, name), sql);
const exists = async (t) => {
  const [rows] = await sequelize.query('SELECT to_regclass(:t) AS r', { replacements: { t: `public."${t}"` } });
  return rows[0].r !== null;
};

beforeEach(async () => {
  const tag = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'migrations-'));
  table = `_test_migrations_${tag}`;
  probe = `_test_probe_${tag}`;
});

afterEach(async () => {
  await sequelize.query(`DROP TABLE IF EXISTS "${table}"`);
  await sequelize.query(`DROP TABLE IF EXISTS "${probe}"`);
  await sequelize.query(`DROP TABLE IF EXISTS "${probe}_2"`);
  await fs.rm(dir, { recursive: true, force: true });
});

describe('SNE-TC-1490: migration tracking (#133)', () => {
  it('reports every script as pending on a fresh database, in filename order', async () => {
    await write('b-second.sql', 'SELECT 1;');
    await write('a-first.sql', 'SELECT 1;');
    await write('notes.txt', 'ignored');
    const status = await getStatus({ sequelize, dir, table });
    expect(status.pending).toEqual(['a-first.sql', 'b-second.sql']);
    expect(status.applied).toEqual([]);
  });

  it('applies pending scripts in order, records them, and skips them on the next run', async () => {
    await write('a-first.sql', `CREATE TABLE "${probe}" (id INT);`);
    await write('b-second.sql', `CREATE TABLE "${probe}_2" (id INT);`);

    const ran = await applyPending({ sequelize, dir, table });
    expect(ran).toEqual(['a-first.sql', 'b-second.sql']);
    expect(await exists(probe)).toBe(true);

    // A non-idempotent script would throw if it ran twice — proves the skip.
    const again = await applyPending({ sequelize, dir, table });
    expect(again).toEqual([]);
    const status = await getStatus({ sequelize, dir, table });
    expect(status.applied).toEqual(['a-first.sql', 'b-second.sql']);
  });

  it('a failing script rolls back, is not recorded, and stops everything after it', async () => {
    await write('a-ok.sql', `CREATE TABLE "${probe}" (id INT);`);
    await write('b-bad.sql', `CREATE TABLE "${probe}_2" (id INT); SELECT * FROM "table_that_does_not_exist";`);
    await write('c-never.sql', 'SELECT 1;');

    await expect(applyPending({ sequelize, dir, table })).rejects.toThrow(/b-bad\.sql failed/);
    expect(await exists(`${probe}_2`)).toBe(false);
    const status = await getStatus({ sequelize, dir, table });
    expect(status.applied).toEqual(['a-ok.sql']);
    expect(status.pending).toEqual(['b-bad.sql', 'c-never.sql']);
  });

  it('baseline records scripts as applied without running them', async () => {
    await write('a-first.sql', `CREATE TABLE "${probe}" (id INT);`);
    const marked = await baselineAll({ sequelize, dir, table });
    expect(marked).toEqual(['a-first.sql']);
    expect(await exists(probe)).toBe(false);
    expect((await getStatus({ sequelize, dir, table })).pending).toEqual([]);
  });

  it('flags a recorded script whose file has since been removed', async () => {
    await write('a-first.sql', 'SELECT 1;');
    await applyPending({ sequelize, dir, table });
    await fs.rm(path.join(dir, 'a-first.sql'));
    const status = await getStatus({ sequelize, dir, table });
    expect(status.missingFiles).toEqual(['a-first.sql']);
  });
});
