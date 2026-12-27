import { publishPaymentHealth } from './payment-health.js';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { processPaymentJobs } from './provider-worker.js';
import { paymentConfig, providerError, paymentsTransaction } from './provider-integration.js';
import * as razorpay from './razorpay-client.js';
import { createProviderFixture, fixtureEnvironment } from './provider-fixture.js';

function configuration(env) {
  if (!['development', 'test'].includes(env.NODE_ENV)) throw providerError(503, 'provider_disabled');
  if (env.GROWTH_PAYMENT_MODE === 'provider_fixture') return fixtureEnvironment(env);
  if (env.GROWTH_PAYMENT_MODE !== 'razorpay_test') throw providerError(503, 'provider_disabled');
  if (env.GROWTH_PROVIDER_NETWORK !== 'approved_test') throw providerError(503, 'provider_network_not_approved');
  razorpay.razorpayConfig(env);
  paymentConfig(env);
  return { ...env };
}
function adapterRequired(client) {
  if (!client || ['createTestSubscription', 'fetchTestSubscription'].some(k => typeof client[k] !== 'function') ||
      typeof (client.fetchTestPayment || client.fetchPayment) !== 'function' ||
      typeof (client.fetchTestInvoice || client.fetchInvoice) !== 'function')
    throw providerError(503, 'provider_client_required');
}
async function close(pool) {
  let timer;
  try { await Promise.race([Promise.resolve().then(() => pool?.end?.()),
    new Promise(resolve => { timer = setTimeout(resolve, 500); })]); }
  finally { clearTimeout(timer); }
}
function pause(signal) {
  return new Promise(resolve => {
    const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, 500);
    signal?.addEventListener('abort', done, { once: true });
    if (signal?.aborted) done();
  });
}

// Inject worker for offline checks; injected pools are owned and closed by this call.
export async function runProviderWorker({ pool, client, env = process.env, watch = false,
  signal, report = () => {}, progress = async () => {}, worker = processPaymentJobs } = {}) {
  try {
    const localEnv = configuration(env);
    if (typeof pool?.connect !== 'function') throw providerError(503, 'provider_pool_required');
    if (typeof worker !== 'function' || typeof report !== 'function' || typeof watch !== 'boolean')
      throw providerError(503, 'provider_runner_options');
    // Fixture mode must never execute an arbitrary injected network adapter.
    if (env.GROWTH_PAYMENT_MODE === 'provider_fixture') {
      if (client !== undefined) throw providerError(503, 'fixture_client_not_allowed');
      client = createProviderFixture({ pool, env });
    } else {
      client ??= razorpay;
    }
    adapterRequired(client);
    if (!signal?.aborted) await paymentsTransaction(pool, async db => {
      const { rows: [settings] } = await db.query('select mode from billing_settings where singleton');
      if (settings?.mode !== env.GROWTH_PAYMENT_MODE) throw providerError(503, 'provider_database_mode');
    });
    let result;
    while (!signal?.aborted) {
      result = await worker(pool, { client, env: localEnv, signal, progress });
      await report(result);
      if (!watch || signal?.aborted) break;
      await pause(signal);
    }
    return result;
  } finally { await close(pool); }
}

export async function main({ env = process.env, argv = process.argv.slice(2),
  report } = {}) {
  configuration(env); // Reject disabled modes before importing pg or opening any connection.
  if (!['growth_payments'].includes(env.PGUSER) || env.PGDATABASE !== 'growth' ||
      typeof env.PGHOST !== 'string' || !env.PGHOST.trim() ||
      Object.hasOwn(env, 'DATABASE_URL') || Object.hasOwn(env, 'PGSERVICE') || Object.hasOwn(env, 'PGSERVICEFILE'))
    throw providerError(503, 'provider_database_configuration');
  if (argv.some(arg => arg !== '--watch') || argv.length > 1) throw providerError(400, 'provider_runner_arguments');
  const { Pool } = await import('pg');
  const pool = new Pool({ user: 'growth_payments', database: 'growth', host: env.PGHOST,
    password: env.PGPASSWORD, port: env.PGPORT ? Number(env.PGPORT) : 5432,
    connectionTimeoutMillis: 5000, statement_timeout: 20000, max: 2 });
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  try { return await runProviderWorker({ pool, env, watch: argv.includes('--watch'), signal: controller.signal, progress: () => publishPaymentHealth(env.GROWTH_PAYMENT_HEALTH_DIR), report: report || (async counts => {
      await publishPaymentHealth(env.GROWTH_PAYMENT_HEALTH_DIR);
      console.log(JSON.stringify(counts));
    }) }); }
  finally { process.removeListener('SIGINT', stop); process.removeListener('SIGTERM', stop); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(() => { console.error('provider_runner_failed'); process.exitCode = 1; });
}
