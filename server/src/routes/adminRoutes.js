import { Router } from 'express';
import { getAdminOverview } from '../controllers/adminController.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/overview', authenticate, requireRole('admin'), getAdminOverview);

export default router;
