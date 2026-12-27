import pg from 'pg';
import { paymentsTransaction } from './provider-integration.js';
if (!['development','test'].includes(process.env.NODE_ENV) || process.env.PGDATABASE !== 'growth' || !process.env.PGHOST || process.env.DATABASE_URL || process.env.PGSERVICE)
  throw Error('Isolated payment database settings required');
export const paymentsPool = new pg.Pool({ user: 'growth_payments', password: process.env.GROWTH_PAYMENTS_PASSWORD || '', options: '-c search_path=growth', max: 3, connectionTimeoutMillis: 4000, statement_timeout: 15000 });
export const assertPaymentsRole = () => paymentsTransaction(paymentsPool, async () => {});
