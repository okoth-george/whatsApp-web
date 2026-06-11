const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const { pub, sub } = require('../db/redis');
const { verifyToken } = require('../middleware/AuthMiddleware');
const RoomRepository = require('../repositories/RoomRepository');
const MessageService = require('../services/MessageService');
const PresenceService = require('../services/PresenceService');

/*
  ARCHITECTURE NOTE
  ─────────────────
  Single server:  Socket.IO works with in-memory state.
  Multi-server:   Socket.IO Redis Adapter routes events across nodes using
                  Redis pub/sub. When node-1 calls io.to(roomId).emit(), the
                  adapter publishes to Redis; every other node subscribed to
                  that channel delivers the message to their local sockets.

  The adapter is attached unconditionally here — in dev with one node it's a
  no-op overhead, but the code path is identical in both topologies.
*/

module.exports = function attachSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: process.env.CLIENT_URL || '*', credentials: true },
    transports: ['websocket', 'polling'],
  });

  // Attach Redis adapter (enables multi-server fan-out)
  io.adapter(createAdapter(pub, sub));

  // ── Auth middleware ──────────────────────────────────────────────────────
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      socket.user = verifyToken(token);
      next();
    } catch {
      next(new Error('Authentication error'));
    }
  });

  // ── Connection ───────────────────────────────────────────────────────────
  io.on('connection', async (socket) => {
    const { id: userId, username } = socket.user;
    console.log(`[socket] ${username} connected (${socket.id})`);

    // Mark online in Redis
    await PresenceService.setOnline(userId);

    // Join all room channels the user belongs to
    const roomIds = await RoomRepository.getRoomIds(userId);

    socket.join(roomIds);
    socket.join(`user:${userId}`); // personal channel for targeted events
    
    // Broadcast online status to contacts
    io.to(roomIds).emit('presence', { userId, online: true });


    // ── send_message ────────────────────────────────────────────────────────
    socket.on('send_message', async (data, ack) => {
      try{
        const message = await MessageService.send({
           roomId: data.roomId,
           senderId: userId,
           senderUsername: username,
           content:data.content,
           type:data.type
           });

        io.to(data.roomId).emit('new_message', message);
        ack?.({ ok: true, message });
      } 

      catch (err) {
        ack?.({ error: err.message });
      }

    });

    // typing indicators
    socket.on('typing_start', ({ roomId }) => {
      socket.to(roomId).emit('typing', { roomId, userId, username, typing: true });
    });
    socket.on('typing_stop', ({ roomId }) => {
      socket.to(roomId).emit('typing', { roomId, userId, username, typing: false });
    });
 
    // message read receipt
    socket.on('mark_read', async ({ roomId, messageId }) => {
      try {
        const senderId = await MessageService.markRead({ messageId, userId });

        if (senderId) {
          io.to(`user:${senderId}`).emit('receipt', { messageId, userId, status: 'read' });
        }
      } catch (err) {
        console.error('[socket] mark_read error:', err.message);
      }
    });

    // ── heartbeat ───────────────────────────────────────────────────────────

    socket.on('heartbeat', () => PresenceService.heartbeat(userId));

    // ── disconnect ───────────────────────────────────────────────────────────
    socket.on('disconnect', async () => {
      console.log(`[socket] ${username} disconnected`);
      await PresenceService.setOffline(userId);
      io.to(roomIds).emit('presence', { userId, online: false });
    });
  });

  return io;
};

// Legacy handlers using raw queries (pre-Service refactor) — can be removed
// once the new MessageService.send() is wired up in the controller and tested.


