import Redis from 'ioredis';
import type { Store, PurchaseResult } from './types';

const STOCK_KEY = 'flash_sale:stock';
const USER_KEY = (userId: string): string => `flash_sale:purchased:${userId}`;

// Atomically checks user + stock, then decrements and marks the user.
// Returns: 1 = success, -1 = already purchased, -2 = sold out
const PURCHASE_SCRIPT = `
local userKey = KEYS[1]
local stockKey = KEYS[2]
if redis.call('EXISTS', userKey) == 1 then
  return -1
end
local stock = tonumber(redis.call('GET', stockKey))
if stock == nil or stock <= 0 then
  return -2
end
redis.call('DECR', stockKey)
redis.call('SET', userKey, '1')
return 1
`;

export class RedisStore implements Store {
  private client: Redis;
  private initialStock: number;

  constructor(redisUrl: string, initialStock: number) {
    this.client = new Redis(redisUrl, { lazyConnect: true });
    this.initialStock = initialStock;
  }

  async init(reset: boolean): Promise<void> {
    await this.client.connect();
    if (reset) {
      await this.reset(this.initialStock);
    } else {
      // Only set stock if it has never been initialized
      await this.client.setnx(STOCK_KEY, String(this.initialStock));
    }
  }

  async getStock(): Promise<number> {
    const val = await this.client.get(STOCK_KEY);
    return val ? Math.max(0, parseInt(val, 10)) : 0;
  }

  async attemptPurchase(userId: string): Promise<PurchaseResult> {
    const result = await this.client.eval(
      PURCHASE_SCRIPT,
      2,
      USER_KEY(userId),
      STOCK_KEY,
    ) as number;

    if (result === 1) return 'success';
    if (result === -1) return 'already_purchased';
    return 'sold_out';
  }

  async hasPurchased(userId: string): Promise<boolean> {
    return (await this.client.exists(USER_KEY(userId))) === 1;
  }

  async reset(stock: number): Promise<void> {
    const pattern = 'flash_sale:purchased:*';
    const keys = await this.client.keys(pattern);
    const pipeline = this.client.pipeline();
    pipeline.set(STOCK_KEY, String(stock));
    for (const key of keys) pipeline.del(key);
    await pipeline.exec();
  }

  async disconnect(): Promise<void> {
    await this.client.quit();
  }
}
