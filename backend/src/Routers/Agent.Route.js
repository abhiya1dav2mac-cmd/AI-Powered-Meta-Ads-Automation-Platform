import { Router } from 'express';
import {
  resolveBusinessUnitContext,
  executeWorkflow,
} from '../Controllers/Agent.js';

const router = Router();

router.post('/resolve-context', resolveBusinessUnitContext);
router.get('/resolve-context', resolveBusinessUnitContext);
router.post('/execute-workflow', executeWorkflow);

export default router;
