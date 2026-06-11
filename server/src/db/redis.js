const Redis = require('ioredis');

const opts = {
  host:     process.env.REDIS_HOST || 'localhost',
  port:     parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD || undefined,
  retryStrategy: (times) => Math.min(times * 100, 3000),
  lazyConnect: false,
};

// Pub/sub requires separate connections — one can only subscribe, not publish
const pub = new Redis(opts);
const sub = new Redis(opts);
const cache = new Redis(opts);

pub.on('error',   (e) => console.error('Redis pub error:', e.message));
sub.on('error',   (e) => console.error('Redis sub error:', e.message));
cache.on('error', (e) => console.error('Redis cache error:', e.message));

module.exports = { pub, sub, cache };
