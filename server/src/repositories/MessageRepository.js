const BaseRepository = require('./BaseRepository');

class MessageRepository extends BaseRepository {
  /**
   * Persist a new message. Returns the full row plus sender info
   * so the socket handler can broadcast it immediately without a
   * second query.
   */
  async create({ roomId, senderId, content, type = 'text' }) {
    return this.queryOne(
      `INSERT INTO messages (room_id, sender_id, content, type)
       VALUES ($1, $2, $3, $4)
       RETURNING id, room_id, sender_id, content, type, status, created_at`,
      [roomId, senderId, content, type]
    );
  }

  /**
   * Paginated message history for a room, newest-first then reversed
   * so the UI receives them in chronological order.
   *
   * Cursor-based pagination: pass `before` (ISO timestamp) to load
   * older messages. Omit for the initial load (gets the 50 most recent).
   */
  async findByRoom(roomId, { before } = {}) {
    const rows = await this.query(
      `SELECT
        m.id, m.content, m.type, m.status, m.created_at,
        json_build_object('id', u.id, 'username', u.username) AS sender
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.room_id = $1
       ${before ? 'AND m.created_at < $2' : ''}
       ORDER BY m.created_at DESC
       LIMIT 50`,
      before ? [roomId, before] : [roomId]
    );
    // Reverse so client gets chronological order (oldest at top)
    return rows.reverse();
  }

  /**
   * Find a single message by ID.
   * Used by the receipt handler to look up the sender.
   */
  async findById(id) {
    return this.queryOne(
      'SELECT * FROM messages WHERE id = $1',
      [id]
    );
  }

  /**
   * Upsert a read receipt. If the user has already seen this message,
   * just update the timestamp — don't create a duplicate.
   */
  async upsertReceipt({ messageId, userId, status = 'read' }) {
    return this.queryOne(
      `INSERT INTO message_receipts (message_id, user_id, status)
       VALUES ($1, $2, $3)
       ON CONFLICT (message_id, user_id)
       DO UPDATE SET status = $3, updated_at = NOW()
       RETURNING *`,
      [messageId, userId, status]
    );
  }
}

module.exports = new MessageRepository();