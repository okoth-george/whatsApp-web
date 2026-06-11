const { cache }         = require('../db/redis');
const UserRepository    = require('../repositories/UserRepository');

const PRESENCE_TTL = 35; // seconds — client heartbeats every 30s

class PresenceService {
  async setOnline(userId) {
    await cache.set(`presence:${userId}`, '1', 'EX', PRESENCE_TTL);
  }

  async setOffline(userId) {
    await cache.del(`presence:${userId}`);
    await UserRepository.touchLastSeen(userId);
  }

  async isOnline(userId) {
    return !!(await cache.exists(`presence:${userId}`));
  }

  /**
   * Bulk presence check — returns { [userId]: boolean }
   * Uses a Redis pipeline so it's one round-trip regardless of list size.
   */
  async getOnlineMap(userIds) {
    if (!userIds.length) return {};
    const pipeline = cache.pipeline();
    userIds.forEach(id => pipeline.exists(`presence:${id}`));
    const results = await pipeline.exec();
    return Object.fromEntries(userIds.map((id, i) => [id, !!results[i][1]]));
  }

  async heartbeat(userId) {
    await cache.set(`presence:${userId}`, '1', 'EX', PRESENCE_TTL);
  }
}

module.exports = new PresenceService();