import pg from 'pg';
import { databaseConfig } from './runtime.js';
import { paymentsTransaction } from './provider-integration.js';
export const paymentsPool = new pg.Pool(databaseConfig('growth_payments', { password: process.env.GROWTH_PAYMENTS_PASSWORD, max: 3 }));
export const assertPaymentsRole = () => paymentsTransaction(paymentsPool, async () => {});
