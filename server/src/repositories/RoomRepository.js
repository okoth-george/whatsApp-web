const BaseRepository = require('./BaseRepository');

class RoomRepository extends BaseRepository {
  /**
   * All rooms a user belongs to, ordered by most recent message.
   * Includes the last message preview and other members for display.
   */
  async findByUserId(userId) {
    return this.query(
      `SELECT
        r.id, r.name, r.is_group, r.created_at,
        (
          SELECT json_build_object(
            'id', m.id, 'content', m.content,
            'created_at', m.created_at, 'sender_id', m.sender_id
          )
          FROM messages m WHERE m.room_id = r.id ORDER BY m.created_at DESC LIMIT 1
        ) AS last_message,
        (
          SELECT json_agg(json_build_object(
            'id', u.id, 'username', u.username, 'last_seen', u.last_seen
          ))
          FROM room_members rm2
          JOIN users u ON u.id = rm2.user_id
          WHERE rm2.room_id = r.id AND rm2.user_id != $1
        ) AS other_members
      FROM rooms r
      JOIN room_members rm ON rm.room_id = r.id
      WHERE rm.user_id = $1
      ORDER BY (
        SELECT created_at FROM messages WHERE room_id = r.id ORDER BY created_at DESC LIMIT 1
      ) DESC NULLS LAST`,
      [userId]
    );
  }

  /**
   * Find an existing DM room between two users.
   * Returns the room row or null if none exists.
   */
  async findDMBetween(userIdA, userIdB) {
    return this.queryOne(
      `SELECT r.id FROM rooms r
       JOIN room_members rm1 ON rm1.room_id = r.id AND rm1.user_id = $1
       JOIN room_members rm2 ON rm2.room_id = r.id AND rm2.user_id = $2
       WHERE r.is_group = FALSE
       LIMIT 1`,
      [userIdA, userIdB]
    );
  }

  /**
   * Create a new DM room and add both users as members.
   * Runs inside a transaction — either both inserts succeed or neither does.
   */
  async createDM(creatorId, targetId) {
    return this.transaction(async (client) => {
      const { rows: rooms } = await client.query(
        'INSERT INTO rooms (is_group, created_by) VALUES (FALSE, $1) RETURNING id',
        [creatorId]
      );
      const roomId = rooms[0].id;
      await client.query(
        'INSERT INTO room_members (room_id, user_id) VALUES ($1, $2), ($1, $3)',
        [roomId, creatorId, targetId]
      );
      return roomId;
    });
  }

  /**
   * Create a group room and add the creator + listed member IDs.
   * memberIds should NOT include creatorId — it's added separately.
   */
  async createGroup(name, creatorId, memberIds = []) {
    return this.transaction(async (client) => {
      const { rows } = await client.query(
        'INSERT INTO rooms (name, is_group, created_by) VALUES ($1, TRUE, $2) RETURNING id',
        [name, creatorId]
      );
      const roomId = rows[0].id;

      // Add creator first
      await client.query(
        'INSERT INTO room_members (room_id, user_id) VALUES ($1, $2)',
        [roomId, creatorId]
      );

      // Add remaining members, ignore duplicates
      for (const memberId of memberIds) {
        await client.query(
          'INSERT INTO room_members (room_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [roomId, memberId]
        );
      }

      return roomId;
    });
  }

  /**
   * Check if a user is a member of a room.
   * Returns true/false — used for auth checks before any room operation.
   */
  async isMember(roomId, userId) {
    const row = await this.queryOne(
      'SELECT 1 FROM room_members WHERE room_id = $1 AND user_id = $2',
      [roomId, userId]
    );
    return !!row;
  }

  /**
   * All room IDs a user belongs to.
   * Used by socket handler to join Socket.IO rooms on connect.
   */
  async getRoomIds(userId) {
    const rows = await this.query(
      'SELECT room_id FROM room_members WHERE user_id = $1',
      [userId]
    );
    return rows.map(r => r.room_id);
  }
}

module.exports = new RoomRepository();