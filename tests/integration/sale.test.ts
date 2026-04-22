import request from 'supertest';
import app from '../../src/app';
import { setStore, resetStore } from '../../src/store';
import { MemoryStore } from '../../src/store/memoryStore';
import { resetConfig } from '../../src/config';

const STOCK = 5;

function setActiveSale(): void {
  process.env.SALE_START_TIME = new Date(Date.now() - 60_000).toISOString();
  process.env.SALE_END_TIME = new Date(Date.now() + 3_600_000).toISOString();
  process.env.INITIAL_STOCK = String(STOCK);
  resetConfig();
}

beforeEach(() => {
  setActiveSale();
  setStore(new MemoryStore(STOCK));
});

afterEach(async () => {
  await resetStore();
  resetConfig();
});

describe('GET /sale/status', () => {
  it('returns active status with stock', async () => {
    const res = await request(app).get('/sale/status');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('active');
    expect(res.body.stock).toBe(STOCK);
  });

  it('returns upcoming status before sale starts', async () => {
    process.env.SALE_START_TIME = new Date(Date.now() + 3_600_000).toISOString();
    resetConfig();
    const res = await request(app).get('/sale/status');
    expect(res.body.status).toBe('upcoming');
  });

  it('returns ended status after sale ends', async () => {
    process.env.SALE_END_TIME = new Date(Date.now() - 1000).toISOString();
    resetConfig();
    const res = await request(app).get('/sale/status');
    expect(res.body.status).toBe('ended');
  });
});

describe('POST /sale/purchase', () => {
  it('returns 400 when userId is missing', async () => {
    const res = await request(app).post('/sale/purchase').send({});
    expect(res.status).toBe(400);
  });

  it('returns 400 when userId is empty string', async () => {
    const res = await request(app).post('/sale/purchase').send({ userId: '   ' });
    expect(res.status).toBe(400);
  });

  it('returns 200 on successful purchase', async () => {
    const res = await request(app).post('/sale/purchase').send({ userId: 'alice' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('returns 409 on duplicate purchase', async () => {
    await request(app).post('/sale/purchase').send({ userId: 'alice' });
    const res = await request(app).post('/sale/purchase').send({ userId: 'alice' });
    expect(res.status).toBe(409);
    expect(res.body.reason).toBe('already_purchased');
  });

  it('returns 409 when sold out', async () => {
    for (let i = 0; i < STOCK; i++) {
      await request(app).post('/sale/purchase').send({ userId: `user_${i}` });
    }
    const res = await request(app).post('/sale/purchase').send({ userId: 'late_user' });
    expect(res.status).toBe(409);
    expect(res.body.reason).toBe('sold_out');
  });

  it('returns 403 when sale is not active', async () => {
    process.env.SALE_END_TIME = new Date(Date.now() - 1000).toISOString();
    resetConfig();
    const res = await request(app).post('/sale/purchase').send({ userId: 'alice' });
    expect(res.status).toBe(403);
    expect(res.body.reason).toBe('sale_not_active');
  });

  it('trims whitespace from userId', async () => {
    const res = await request(app).post('/sale/purchase').send({ userId: '  alice  ' });
    expect(res.status).toBe(200);
    const dup = await request(app).post('/sale/purchase').send({ userId: 'alice' });
    expect(dup.body.reason).toBe('already_purchased');
  });
});

describe('GET /sale/purchase/:userId', () => {
  it('returns purchased: false before purchase', async () => {
    const res = await request(app).get('/sale/purchase/alice');
    expect(res.status).toBe(200);
    expect(res.body.purchased).toBe(false);
  });

  it('returns purchased: true after purchase', async () => {
    await request(app).post('/sale/purchase').send({ userId: 'alice' });
    const res = await request(app).get('/sale/purchase/alice');
    expect(res.body.purchased).toBe(true);
  });
});

describe('GET /health', () => {
  it('returns ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
});
