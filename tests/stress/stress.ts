/**
 * Stress test: simulates N concurrent users all hitting POST /sale/purchase at once.
 * Run with: npm run test:stress
 * The server must already be running (npm run dev or npm start).
 */
import axios, { AxiosError } from 'axios';

const SERVER_URL = process.env.SERVER_URL ?? 'http://localhost:3000';
const CONCURRENT_USERS = parseInt(process.env.STRESS_USERS ?? '500', 10);
const EXPECTED_STOCK = parseInt(process.env.INITIAL_STOCK ?? '100', 10);

interface Tally {
  success: number;
  already_purchased: number;
  sold_out: number;
  sale_not_active: number;
  error: number;
}

async function purchaseAs(userId: string): Promise<string> {
  try {
    const res = await axios.post<{ success: boolean; reason?: string }>(
      `${SERVER_URL}/sale/purchase`,
      { userId },
      { timeout: 10_000 },
    );
    return res.data.success ? 'success' : (res.data.reason ?? 'unknown');
  } catch (err) {
    const axiosErr = err as AxiosError<{ reason?: string }>;
    return axiosErr.response?.data?.reason ?? 'error';
  }
}

async function run(): Promise<void> {
  console.log(`\nFlash Sale Stress Test`);
  console.log(`  Server:   ${SERVER_URL}`);
  console.log(`  Users:    ${CONCURRENT_USERS}`);
  console.log(`  Stock:    ${EXPECTED_STOCK}`);
  console.log('');

  // Verify the server is up
  try {
    await axios.get(`${SERVER_URL}/health`);
  } catch {
    console.error('Server is not reachable. Start it with: npm run dev');
    process.exit(1);
  }

  const users = Array.from({ length: CONCURRENT_USERS }, (_, i) => `stress_user_${i}`);

  const start = Date.now();
  const outcomes = await Promise.all(users.map(purchaseAs));
  const duration = Date.now() - start;

  const tally: Tally = {
    success: 0,
    already_purchased: 0,
    sold_out: 0,
    sale_not_active: 0,
    error: 0,
  };

  for (const o of outcomes) {
    if (o in tally) tally[o as keyof Tally]++;
    else tally.error++;
  }

  console.log('Results:');
  console.log(`  ✓ Successful purchases : ${tally.success}`);
  console.log(`  - Sold out             : ${tally.sold_out}`);
  console.log(`  - Already purchased    : ${tally.already_purchased}`);
  console.log(`  - Sale not active      : ${tally.sale_not_active}`);
  console.log(`  ✗ Errors               : ${tally.error}`);
  console.log(`  Duration               : ${duration}ms`);
  console.log(`  Throughput             : ${Math.round(CONCURRENT_USERS / (duration / 1000))} req/s`);
  console.log('');

  if (tally.success > EXPECTED_STOCK) {
    console.error(`OVERSELL DETECTED: ${tally.success} purchases exceeded stock of ${EXPECTED_STOCK}`);
    process.exit(1);
  }

  if (tally.error > 0) {
    console.warn(`WARNING: ${tally.error} requests failed with unexpected errors`);
  }

  console.log(`PASS: No overselling. ${tally.success}/${EXPECTED_STOCK} units sold.`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
