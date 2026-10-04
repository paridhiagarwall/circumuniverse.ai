import express from 'express';
import { protectUser, protect } from '../middleware/authMiddleware.js';
import { createLimiter } from '../middleware/rateLimiter.js';
import { listTemplates, createWorkspace, listWorkspaces, switchWorkspace, getCurrentWorkspace } from '../controllers/workspaceController.js';

const router = express.Router();

router.get('/templates', createLimiter(300), listTemplates);
router.post('/', protectUser, createLimiter(10), createWorkspace);
router.get('/', protectUser, listWorkspaces);
router.post('/switch', protectUser, createLimiter(60), switchWorkspace);
router.get('/current', protect, getCurrentWorkspace);

export default router;
