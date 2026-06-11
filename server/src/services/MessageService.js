const MessageRepository = require('../repositories/MessageRepository');
const RoomRepository    = require('../repositories/RoomRepository');

class MessageService {
  /**
   * Persist and return a new message.
   * Enforces membership before writing — the socket handler shouldn't
   * be able to write to rooms the user doesn't belong to.
   */
  async send({ roomId, senderId, senderUsername, content, type = 'text' }) {
    if (!content?.trim()) {
      const err = new Error('Empty message');
      err.status = 400;
      throw err;
    }

    const member = await RoomRepository.isMember(roomId, senderId);
    if (!member) {
      const err = new Error('Not a member');
      err.status = 403;
      throw err;
    }

    const message = await MessageRepository.create({
      roomId,
      senderId,
      content: content.trim(),
      type,
    });

    // Attach sender info so the socket can broadcast without a second query
    return {
      ...message,
      sender: { id: senderId, username: senderUsername },
    };
  }

  /**
   * Record that a user has read a message.
   * Returns the sender_id of the original message so the socket handler
   * can notify the right person.
   */
  async markRead({ messageId, userId }) {
    await MessageRepository.upsertReceipt({ messageId, userId, status: 'read' });
    const message = await MessageRepository.findById(messageId);
    return message?.sender_id ?? null;
  }
}

module.exports = new MessageService();