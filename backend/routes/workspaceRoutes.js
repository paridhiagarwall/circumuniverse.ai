import express from 'express';
import { protectUser, protect, requirePermission } from '../middleware/authMiddleware.js';
import { createLimiter } from '../middleware/rateLimiter.js';
import { listTemplates, createWorkspace, listWorkspaces, switchWorkspace, getCurrentWorkspace, updateBrand, getChecklist, joinWorkspace } from '../controllers/workspaceController.js';

const router = express.Router();

router.get('/templates', createLimiter(300), listTemplates);
router.post('/', protectUser, createLimiter(10), createWorkspace);
router.get('/', protectUser, listWorkspaces);
router.post('/switch', protectUser, createLimiter(60), switchWorkspace);
router.post('/join', protectUser, createLimiter(30), joinWorkspace);
router.get('/current', protect, getCurrentWorkspace);
router.get('/current/checklist', protect, requirePermission('admin.access'), getChecklist);
router.put('/current/brand', protect, requirePermission('settings.write'), createLimiter(30), updateBrand);

export default router;
