import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sequelize } from '../models/index.js';
import { GLOBAL_MODELS } from '../models/tenantColumn.js';

// Safety net for the transitional Tenant 1 default: a forgotten write path would
// silently land a row in the original business. This scan fails the build when
// application code creates a tenant-owned row on a bare model without stating
// the tenant (or going through tenantDb, which stamps it). Tests, scripts and
// the bootstrap are exempt; they set up data directly.
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const owned = Object.keys(sequelize.models).filter((m) => !GLOBAL_MODELS.includes(m));
const WRITE = new RegExp(`(?<![.\\w])(${owned.join('|')})\\.(create|bulkCreate|upsert)\\(`, 'g');

const files = (dir) => fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith('.js')).map((f) => path.join(dir, f));

describe('every tenant-owned write states its tenant', () => {
  it.each([...files('controllers'), ...files('utils'), ...files('middleware')])('%s', (file) => {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    const offenders = [];
    for (const m of src.matchAll(WRITE)) {
      const window = src.slice(m.index, m.index + 400);
      // stamped explicitly, or derived from a row that already carries it
      if (!/tenantId/.test(window)) offenders.push(`${m[1]}.${m[2]} at offset ${m.index}`);
    }
    expect(offenders).toEqual([]);
  });

  it('actually scans something (the pattern is not vacuous)', () => {
    const src = fs.readFileSync(path.join(root, 'controllers', 'workspaceController.js'), 'utf8');
    expect([...src.matchAll(WRITE)].length).toBeGreaterThan(0);
  });
});
