import express from 'express';
import { protectPlatform } from '../middleware/authMiddleware.js';
import { createLimiter } from '../middleware/rateLimiter.js';
import {
  getSummary, listTenants, getTenant, setTenantStatus, setTenantSubscription,
  listPlans, updatePlan, grantSupportAccess, revokeSupportAccess,
} from '../controllers/platformController.js';

const router = express.Router();
router.use(protectPlatform, createLimiter(300));

router.get('/summary', getSummary);
router.get('/tenants', listTenants);
router.get('/tenants/:id', getTenant);
router.put('/tenants/:id/status', setTenantStatus);
router.put('/tenants/:id/subscription', setTenantSubscription);
router.post('/tenants/:id/support-access', grantSupportAccess);
router.delete('/support-access/:grantId', revokeSupportAccess);
router.get('/plans', listPlans);
router.put('/plans/:key', updatePlan);

export default router;
