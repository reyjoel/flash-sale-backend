import { getSaleStatus, attemptPurchase, getPurchaseStatus } from '../../src/services/saleService';
import { setStore, resetStore } from '../../src/store';
import { MemoryStore } from '../../src/store/memoryStore';
import { resetConfig } from '../../src/config';

const STOCK = 3;

function setActiveSale(): void {
  process.env.SALE_START_TIME = new Date(Date.now() - 60_000).toISOString();
  process.env.SALE_END_TIME = new Date(Date.now() + 3_600_000).toISOString();
  process.env.INITIAL_STOCK = String(STOCK);
  resetConfig();
}

beforeEach(async () => {
  setActiveSale();
  setStore(new MemoryStore(STOCK));
});

afterEach(async () => {
  await resetStore();
  resetConfig();
});

describe('getSaleStatus', () => {
  it('returns upcoming when before start', () => {
    expect(getSaleStatus(Date.now() - 7_200_000)).toBe('upcoming');
  });

  it('returns active when within window', () => {
    expect(getSaleStatus()).toBe('active');
  });

  it('returns ended when after end', () => {
    expect(getSaleStatus(Date.now() + 7_200_000)).toBe('ended');
  });
});

describe('attemptPurchase', () => {
  it('succeeds for a new user when sale is active', async () => {
    const result = await attemptPurchase('alice');
    expect(result).toEqual({ success: true });
  });

  it('rejects duplicate purchase for the same user', async () => {
    await attemptPurchase('alice');
    const result = await attemptPurchase('alice');
    expect(result).toEqual({ success: false, reason: 'already_purchased' });
  });

  it('rejects purchase when stock is exhausted', async () => {
    await attemptPurchase('user1');
    await attemptPurchase('user2');
    await attemptPurchase('user3');
    const result = await attemptPurchase('user4');
    expect(result).toEqual({ success: false, reason: 'sold_out' });
  });

  it('rejects purchase when sale has not started', async () => {
    process.env.SALE_START_TIME = new Date(Date.now() + 3_600_000).toISOString();
    resetConfig();
    const result = await attemptPurchase('alice');
    expect(result).toEqual({ success: false, reason: 'sale_not_active' });
  });

  it('rejects purchase when sale has ended', async () => {
    process.env.SALE_END_TIME = new Date(Date.now() - 1000).toISOString();
    resetConfig();
    const result = await attemptPurchase('alice');
    expect(result).toEqual({ success: false, reason: 'sale_not_active' });
  });

  it('never oversells under sequential concurrent simulation', async () => {
    const users = Array.from({ length: 20 }, (_, i) => `user_${i}`);
    const results = await Promise.all(users.map((u) => attemptPurchase(u)));
    const successes = results.filter((r) => r.success).length;
    expect(successes).toBe(STOCK);
  });
});

describe('getPurchaseStatus', () => {
  it('returns false before purchase', async () => {
    expect(await getPurchaseStatus('alice')).toBe(false);
  });

  it('returns true after successful purchase', async () => {
    await attemptPurchase('alice');
    expect(await getPurchaseStatus('alice')).toBe(true);
  });
});
