import { getConfig } from '../config';
import { getStore } from '../store';

export type SaleStatus = 'upcoming' | 'active' | 'ended';

export interface PurchaseOutcome {
  success: boolean;
  reason?: 'sale_not_active' | 'already_purchased' | 'sold_out';
}

export function getSaleStatus(now = Date.now()): SaleStatus {
  const { saleStartTime, saleEndTime } = getConfig();
  if (now < saleStartTime) return 'upcoming';
  if (now > saleEndTime) return 'ended';
  return 'active';
}

export async function attemptPurchase(userId: string): Promise<PurchaseOutcome> {
  if (getSaleStatus() !== 'active') {
    return { success: false, reason: 'sale_not_active' };
  }
  const store = await getStore();
  const result = await store.attemptPurchase(userId);
  if (result === 'success') return { success: true };
  return { success: false, reason: result };
}

export async function getPurchaseStatus(userId: string): Promise<boolean> {
  const store = await getStore();
  return store.hasPurchased(userId);
}

export async function getStock(): Promise<number> {
  const store = await getStore();
  return store.getStock();
}
