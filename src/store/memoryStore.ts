import type { Store, PurchaseResult } from './types';

export class MemoryStore implements Store {
  private stock: number;
  private purchased: Set<string>;

  constructor(initialStock: number) {
    this.stock = initialStock;
    this.purchased = new Set();
  }

  async getStock(): Promise<number> {
    return this.stock;
  }

  // No awaits between check and mutation — atomic in single-threaded Node.js.
  async attemptPurchase(userId: string): Promise<PurchaseResult> {
    if (this.purchased.has(userId)) return 'already_purchased';
    if (this.stock <= 0) return 'sold_out';
    this.stock--;
    this.purchased.add(userId);
    return 'success';
  }

  async hasPurchased(userId: string): Promise<boolean> {
    return this.purchased.has(userId);
  }

  async reset(stock: number): Promise<void> {
    this.stock = stock;
    this.purchased.clear();
  }
}
