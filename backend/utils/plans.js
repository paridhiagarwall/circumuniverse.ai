import { Plan } from '../models/index.js';

// Starting plans. Sizes are placeholders the owner is expected to tune (they are
// ordinary rows in the Plan table, editable by a platform admin) and prices are
// deliberately unset: nobody is charged until the owner decides plans and
// connects a billing provider. `internal` is the unlimited plan Tenant 1 runs on.
export const DEFAULT_PLANS = [
  { key: 'internal', name: 'Internal', trialDays: 0, active: false, priceMonthly: null,
    limits: { maxUsers: null, maxProducts: null, maxCustomers: null, maxOrdersPerMonth: null, aiRequestsPerMonth: null, storageMb: null, bulkImport: true } },
  { key: 'trial', name: 'Free trial', trialDays: 14, active: true, priceMonthly: null,
    limits: { maxUsers: 3, maxProducts: 100, maxCustomers: 100, maxOrdersPerMonth: 100, aiRequestsPerMonth: 50, storageMb: 200, bulkImport: true } },
  { key: 'starter', name: 'Starter', trialDays: 0, active: true, priceMonthly: null,
    limits: { maxUsers: 5, maxProducts: 500, maxCustomers: 500, maxOrdersPerMonth: 500, aiRequestsPerMonth: 300, storageMb: 1000, bulkImport: true } },
  { key: 'growth', name: 'Growth', trialDays: 0, active: true, priceMonthly: null,
    limits: { maxUsers: 20, maxProducts: 5000, maxCustomers: 5000, maxOrdersPerMonth: 5000, aiRequestsPerMonth: 3000, storageMb: 10000, bulkImport: true } },
];

// Creates any missing default plan. Never overwrites an existing row, so edits
// made by a platform admin survive restarts and deploys.
export const ensureDefaultPlans = async () => {
  for (const plan of DEFAULT_PLANS) {
    // eslint-disable-next-line no-await-in-loop
    await Plan.findOrCreate({ where: { key: plan.key }, defaults: plan });
  }
};
