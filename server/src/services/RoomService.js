const RoomRepository  = require('../repositories/RoomRepository');
const UserRepository  = require('../repositories/UserRepository');
const MessageRepository = require('../repositories/MessageRepository');

class RoomService {
  /**
   * All rooms for a user — ordered by most recent message.
   */
  async getRoomsForUser(userId) {
    return RoomRepository.findByUserId(userId);
  }

  /**
   * Start or retrieve an existing DM between the current user and a target.
   * Business rule: you cannot DM yourself.
   * Business rule: if a DM already exists, return it — don't create a duplicate.
   */
  async getOrCreateDM(currentUserId, targetUsername) {
    const target = await UserRepository.findByUsername(
      targetUsername.trim().toLowerCase()
    );
    if (!target) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }
    if (target.id === currentUserId) {
      const err = new Error('Cannot DM yourself');
      err.status = 400;
      throw err;
    }

    const existing = await RoomRepository.findDMBetween(currentUserId, target.id);
    if (existing) {
      return { id: existing.id, is_group: false, target };
    }

    const roomId = await RoomRepository.createDM(currentUserId, target.id);
    return { id: roomId, is_group: false, target };
  }

  /**
   * Create a group room.
   * Resolves usernames to IDs — silently skips unknown usernames
   * (same behaviour as the original).
   */
  async createGroup(name, creatorId, memberUsernames = []) {
    if (!name?.trim()) {
      const err = new Error('name is required');
      err.status = 400;
      throw err;
    }

    // Resolve usernames → IDs (filter out nulls for unknown users)
    const memberIds = (
      await Promise.all(
        memberUsernames.map(u => UserRepository.findByUsername(u.toLowerCase()))
      )
    )
      .filter(Boolean)
      .map(u => u.id)
      .filter(id => id !== creatorId); // creator is added by repo

    const roomId = await RoomRepository.createGroup(name.trim(), creatorId, memberIds);
    return { id: roomId, name: name.trim(), is_group: true };
  }

  /**
   * Paginated message history for a room.
   * Enforces membership — throws 403 if the user doesn't belong.
   */
  async getMessages(roomId, userId, { before } = {}) {
    const member = await RoomRepository.isMember(roomId, userId);
    if (!member) {
      const err = new Error('Not a member');
      err.status = 403;
      throw err;
    }
    return MessageRepository.findByRoom(roomId, { before });
  }
}

module.exports = new RoomService();