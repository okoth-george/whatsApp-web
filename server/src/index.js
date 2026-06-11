require('dotenv').config();
const express    = require('express');
const http       = require('http');
const cors       = require('cors');
const attachSocket = require('./socket/SocketHandler');
const errorHandler = require('./middleware/errorHandler');
require('dotenv').config();

const app    = express();
const server = http.createServer(app);

// ── Middleware ───────────────────────────────────────────────────────────────
app.use(cors({ origin: process.env.CLIENT_URL || '*', credentials: true }));
app.use(express.json());


// ── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth',  require('./routes/AuthRoute'));
app.use('/api/rooms', require('./routes/RoomsRoute'));


app.get('/health', (_, res) => res.json({
  status: 'ok',
  server: process.env.SERVER_ID || 'node-1',
  uptime: process.uptime(),
}));

// ── WebSocket ────────────────────────────────────────────────────────────────
attachSocket(server);

// must be last middleware to catch errors from routes/sockets
app.use(errorHandler); 




// ── Start ────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 Server ${process.env.SERVER_ID || 'node-1'} listening on :${PORT}`);
});
