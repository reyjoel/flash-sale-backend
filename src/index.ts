import app from './app';
import { getConfig } from './config';
import { getStore } from './store';

async function main(): Promise<void> {
  await getStore(); // initialize store (and Redis connection if configured)

  const { port } = getConfig();
  app.listen(port, () => {
    console.log(`Flash sale server running on http://localhost:${port}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
