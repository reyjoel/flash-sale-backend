import dotenv from 'dotenv';
dotenv.config();

export interface Config {
  port: number;
  saleStartTime: number;
  saleEndTime: number;
  initialStock: number;
  redisUrl: string | undefined;
  resetOnStart: boolean;
}

let _config: Config | null = null;

export function getConfig(): Config {
  if (_config) return _config;

  const startTime = process.env.SALE_START_TIME
    ? new Date(process.env.SALE_START_TIME).getTime()
    : Date.now() - 60_000;

  const endTime = process.env.SALE_END_TIME
    ? new Date(process.env.SALE_END_TIME).getTime()
    : Date.now() + 3_600_000;

  if (isNaN(startTime) || isNaN(endTime)) {
    throw new Error('Invalid SALE_START_TIME or SALE_END_TIME');
  }

  _config = {
    port: parseInt(process.env.PORT ?? '3000', 10),
    saleStartTime: startTime,
    saleEndTime: endTime,
    initialStock: parseInt(process.env.INITIAL_STOCK ?? '100', 10),
    redisUrl: process.env.REDIS_URL,
    resetOnStart: process.env.RESET_ON_START === 'true',
  };

  return _config;
}

export function resetConfig(): void {
  _config = null;
}
