const route = require('express').Router();

const RoomController =require('../controllers/RoomController');

const { authMiddleware } = require('../middleware/AuthMiddleware');

route.use(authMiddleware);

route.get('/', (req, res, next) => RoomController.getRooms(req, res, next));
route.post('/dm', (req, res, next) => RoomController.createDM(req, res, next));
route.post('/group', (req, res, next) => RoomController.createGroup(req, res, next));
route.get('/:id/messages', (req, res, next) => RoomController.getMessages(req, res, next));

module.exports = route;