import type { Request, Response, NextFunction } from 'express';
import { getConfig } from '../config';
import {
  getSaleStatus,
  attemptPurchase,
  getPurchaseStatus,
  getStock,
} from '../services/saleService';

export async function statusHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { saleStartTime, saleEndTime } = getConfig();
    const status = getSaleStatus();
    const stock = await getStock();
    res.json({ status, startTime: new Date(saleStartTime), endTime: new Date(saleEndTime), stock });
  } catch (err) {
    next(err);
  }
}

export async function purchaseHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { userId } = req.body as { userId?: unknown };
    if (!userId || typeof userId !== 'string' || !userId.trim()) {
      res.status(400).json({ error: 'userId is required and must be a non-empty string' });
      return;
    }

    const outcome = await attemptPurchase(userId.trim());

    if (outcome.success) {
      res.status(200).json({ success: true, message: 'Purchase successful' });
      return;
    }

    const statusCode = outcome.reason === 'sale_not_active' ? 403 : 409;
    res.status(statusCode).json({ success: false, reason: outcome.reason });
  } catch (err) {
    next(err);
  }
}

export async function purchaseStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { userId } = req.params;
    const purchased = await getPurchaseStatus(userId);
    res.json({ userId, purchased });
  } catch (err) {
    next(err);
  }
}
