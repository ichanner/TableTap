import {createClient} from 'redis';
import {config} from './settings.js';

let client = null;
let ready = false
const pendingDeletes = new Set()

const connectRedis = async () => {
  if (client) return client;

  client = createClient({
    url: config.redisUrl,
    // If Redis is down, commands fail fast instead of piling up in memory
    disableOfflineQueue: true,
    /* Keep trying quietly: the app runs without the cache, and if Redis comes
       back the cache starts working again on its own. */
    socket: {
      reconnectStrategy: (attempts) => Math.min(attempts * 500, 5000)
    }
  });

  client.on('ready', () => {
    ready = true
    if (pendingDeletes.size) cacheDel(...pendingDeletes)
    console.log('Redis connected');
  });

  client.on('error', (e) => {
    ready = false;
    console.log(`Redis error: ${e.message}`);
  });

  try {
    await client.connect();
  } catch (e) {
    ready = false;
    console.log(`Redis unavailable: ${e.message} - continuing with MongoDB only`);
  }

  return client;
};

const isRedisReady = () => ready;

/* Cache helpers are the only place that talks to Redis, so every read
   path can fall back to MongoDB when the cache is gone. */
const cacheGet = async (key) => {
  if (!ready || pendingDeletes.has(key)) return null
  try {
    return await client.get(key)
  } catch {
    return null;
  }
};

const cacheSet = async (key, value, ttlSeconds) => {
  if (!ready) return;
  try {
    await client.set(key, value, {EX: ttlSeconds});
  } catch {
    /* cache is best effort */
  }
};

const cacheDel = async (...keys) => {
  for (const key of keys) pendingDeletes.add(key)
  if (!ready || !keys.length) return
  try {
    await client.del(keys)
    for (const key of keys) pendingDeletes.delete(key)
  }
  catch {}
};

const hashSet = async (key, field, value) => {
  if (!ready) return;
  try {
    await client.hSet(key, field, value);
  } catch {
    /* cache is best effort */
  }
};

const hashGetAll = async (key) => {
  if (!ready) return null;
  try {
    const result = await client.hGetAll(key);
    return Object.keys(result).length ? result : null;
  } catch {
    return null;
  }
};

const hashDel = async (key, field) => {
  if (!ready) return;
  try {
    await client.hDel(key, field);
  } catch {
    /* cache is best effort */
  }
};

const listPush = async (key, value) => {
  if (!ready) return;
  try {
    await client.rPush(key, value);
  } catch {
    /* cache is best effort */
  }
};

const listRange = async (key) => {
  if (!ready) return null;
  try {
    const result = await client.lRange(key, 0, -1);
    return result.length ? result : null;
  } catch {
    return null;
  }
};

const listRemove = async (key, value) => {
  if (!ready) return;
  try {
    await client.lRem(key, 0, value);
  } catch {
    /* cache is best effort */
  }
};

const listDel = async (key) => {
  if (!ready) return;
  try {
    await client.del(key);
  } catch {
    /* cache is best effort */
  }
};

const closeRedis = async () => {
  if (client && ready) {
    await client.quit();
  }
  client = null;
  ready = false;
};

export {
  connectRedis,
  isRedisReady,
  cacheGet,
  cacheSet,
  cacheDel,
  hashSet,
  hashGetAll,
  hashDel,
  listPush,
  listRange,
  listRemove,
  listDel,
  closeRedis
};
