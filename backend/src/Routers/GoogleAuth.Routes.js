import { Router } from 'express';
import {
  getAuthUrl,
  handleGoogleOAuthCallback,
  getGoogleStatus,
  disconnectGoogle,
} from '../Controllers/GoogleAuth.js';

const router = Router();

router.get('/auth-url', getAuthUrl);
router.get('/callback', handleGoogleOAuthCallback);
router.get('/status', getGoogleStatus);
router.post('/disconnect', disconnectGoogle);

export default router;
