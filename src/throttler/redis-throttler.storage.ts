// src/throttler/redis-throttler.storage.ts

import { ThrottlerStorage } from '@nestjs/throttler';
import { Redis } from 'ioredis';

type StorageRecord = {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
};

const INCREMENT_LUA = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
return { hits, redis.call('PTTL', KEYS[1]) }
`;

export class RedisThrottlerStorage implements ThrottlerStorage {
  constructor(private readonly redis: Redis) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<StorageRecord> {
    const blockKey = `${key}:block`;

    const blockTtl = await this.redis.pttl(blockKey);
    if (blockTtl > 0) {
      return {
        totalHits: limit + 1,
        timeToExpire: blockTtl,
        isBlocked: true,
        timeToBlockExpire: blockTtl,
      };
    }

    const [hits, timeToExpire] = (await this.redis.eval(
      INCREMENT_LUA,
      1,
      key,
      ttl,
    )) as [number, number];

    let isBlocked = false;
    let timeToBlockExpire = 0;

    if (hits > limit) {
      isBlocked = true;
      timeToBlockExpire = blockDuration > 0 ? blockDuration : timeToExpire;
      await this.redis.set(blockKey, '1', 'PX', timeToBlockExpire);
    }

    return { totalHits: hits, timeToExpire, isBlocked, timeToBlockExpire };
  }
}
