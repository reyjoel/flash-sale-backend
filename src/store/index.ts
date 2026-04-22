import type { Store } from './types';
import { MemoryStore } from './memoryStore';
import { RedisStore } from './redisStore';
import { getConfig } from '../config';

let _store: Store | null = null;

export async function getStore(): Promise<Store> {
  if (_store) return _store;

  const config = getConfig();

  if (config.redisUrl) {
    const redis = new RedisStore(config.redisUrl, config.initialStock);
    await redis.init(config.resetOnStart);
    _store = redis;
  } else {
    _store = new MemoryStore(config.initialStock);
  }

  return _store;
}

export function setStore(store: Store): void {
  _store = store;
}

export async function resetStore(): Promise<void> {
  if (_store?.disconnect) await _store.disconnect();
  _store = null;
}

export type { Store, PurchaseResult } from './types';
