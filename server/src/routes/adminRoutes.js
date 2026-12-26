import { Router } from 'express';
import { getAdminOverview, testAdminAI } from '../controllers/adminController.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/overview', authenticate, requireRole('admin'), getAdminOverview);
router.get('/ai-test', authenticate, requireRole('admin'), testAdminAI);

export default router;
