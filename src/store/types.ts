export type PurchaseResult = 'success' | 'already_purchased' | 'sold_out';

export interface Store {
  getStock(): Promise<number>;
  attemptPurchase(userId: string): Promise<PurchaseResult>;
  hasPurchased(userId: string): Promise<boolean>;
  reset(stock: number): Promise<void>;
  disconnect?(): Promise<void>;
}
