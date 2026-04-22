import { Router } from 'express';
import {
  statusHandler,
  purchaseHandler,
  purchaseStatusHandler,
} from '../controllers/saleController';

const router = Router();

router.get('/status', statusHandler);
router.post('/purchase', purchaseHandler);
router.get('/purchase/:userId', purchaseStatusHandler);

export default router;
