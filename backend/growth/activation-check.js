import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

test('provider activation fails before opening any database or listener', () => {
  for (const mode of ['razorpay_test', 'provider_fixture', 'live', 'unknown']) {
    const result = spawnSync(process.execPath, ['backend/growth/server.js'], {
      env: { PATH: process.env.PATH, NODE_ENV: 'test', PGDATABASE: 'growth', PGHOST: '/tmp/growth-nonexistent-fixture', GROWTH_PAYMENT_MODE: mode },
      encoding: 'utf8', timeout: 5000,
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Invalid local payment configuration|Set a random private fixture webhook secret|Razorpay configuration/);
    assert.doesNotMatch(result.stderr, /ECONNREFUSED|ENOENT|password/);
  }
});
