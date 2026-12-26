import { Router } from 'express';
import { listMatches, getMatch, getMatchBalls } from '../controllers/matchController.js';
import {
  createPrediction,
  getMyPredictions,
  getMatchLeaderboard,
} from '../controllers/predictionController.js';
import { getChatMessages, postChatMessage } from '../controllers/chatController.js';
import { askMatch, getInningsSummary } from '../controllers/aiController.js';
import { controlSimulator } from '../controllers/adminController.js';
import { authenticate, optionalAuth, requireRole } from '../middleware/auth.js';
import { chatRateLimiter, askAiRateLimiter } from '../middleware/rateLimit.js';

const router = Router();

// Public match endpoints
router.get('/', listMatches);
router.get('/:id', getMatch);
router.get('/:id/balls', getMatchBalls);
router.get('/:id/leaderboard', optionalAuth, getMatchLeaderboard);
router.get('/:id/chat', getChatMessages);
router.get('/:id/summary', getInningsSummary);

// Authenticated fan endpoints
router.post('/:id/predictions', authenticate, createPrediction);
router.get('/:id/predictions/me', authenticate, getMyPredictions);
router.post('/:id/chat', authenticate, chatRateLimiter, postChatMessage);
router.post('/:id/ask', authenticate, askAiRateLimiter, askMatch);

// Admin-only simulator control endpoint
router.post('/:id/simulate', authenticate, requireRole('admin'), controlSimulator);

export default router;
