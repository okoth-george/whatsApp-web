const RoomService = require('../services/RoomService');

class RoomController {
  async getRooms(req, res, next) {
    try {
      const rooms = await RoomService.getRoomsForUser(req.user.id);
      res.json(rooms);
    } catch (err) {
      next(err);
    }
  }

  async createDM(req, res, next) {
    try {
      const room = await RoomService.getOrCreateDM(
        req.user.id,
        req.body.targetUsername
      );
      res.status(201).json(room);
    } catch (err) {
      next(err);
    }
  }

  async createGroup(req, res, next) {
    try {
      const room = await RoomService.createGroup(
        req.body.name,
        req.user.id,
        req.body.memberUsernames
      );
      res.status(201).json(room);
    } catch (err) {
      next(err);
    }
  }

  async getMessages(req, res, next) {
    try {
      const messages = await RoomService.getMessages(
        req.params.id,
        req.user.id,
        { before: req.query.before }
      );
      res.json(messages);
    } catch (err) {
      next(err);
    }
  }
}

module.exports = new RoomController();