import { Router } from 'express';
import { register, login, refresh, logout } from '../controllers/auth.controller.js';
import { registerRateLimiter, loginRateLimiter, refreshRateLimiter } from '../middlewares/rateLimiter.js';
import { authenticateJWT } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validation.js';
import { registerSchema, loginSchema } from '@novaflow/shared';

const router = Router();

router.post('/register', registerRateLimiter, validateBody(registerSchema), register);
router.post('/login', loginRateLimiter, validateBody(loginSchema), login);
router.post('/refresh', refreshRateLimiter, refresh);
router.post('/logout', authenticateJWT, logout);

export default router;
