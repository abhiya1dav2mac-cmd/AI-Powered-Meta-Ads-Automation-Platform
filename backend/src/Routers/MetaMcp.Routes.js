import { Router } from 'express';
import {
  getStatus,
  getOAuthUrl,
  handleOAuthCallback,
  verifyHandshakeHttp,
  selectAdAccount,
  disconnectMcp,
  executeToolDirect,
  handleMcpRelay,
  handleDirectSheetBatchUpload,
} from '../Controllers/Metamcp.js';

const router = Router();

router.get('/status', getStatus);
router.get('/oauth-url', getOAuthUrl);
router.get('/callback', handleOAuthCallback);
router.post('/verify-handshake', verifyHandshakeHttp);
router.post('/select-account', selectAdAccount);
router.post('/disconnect', disconnectMcp);
router.post('/call-tool', executeToolDirect);
router.post('/relay/:workspaceId', handleMcpRelay);
router.post('/upload-sheet-batch', handleDirectSheetBatchUpload);

export default router;