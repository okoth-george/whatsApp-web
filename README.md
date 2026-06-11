# ChatApp — Real-World Messaging System

A production-grade WhatsApp-style chat app built to teach how real messaging infrastructure works, from a single machine to a horizontally scaled cluster.

---

## What you'll learn

- **Socket.IO** — WebSocket connections, rooms, events, acknowledgements
- **Redis pub/sub** — Fan-out messages across multiple servers
- **Redis as cache** — Presence (online/offline) without hitting Postgres
- **PostgreSQL** — Schema design for chat: users, rooms, messages, receipts
- **Nginx** — Reverse proxy, WebSocket upgrade headers, sticky sessions
- **Docker Compose** — Multi-service orchestration, health checks, volumes
- **JWT auth** — Stateless auth that works across multiple servers
- **Horizontal scaling** — Why it's hard, and how Redis makes it possible

---

## Stack

| Layer | Technology | Why |
|---|---|---|
| Runtime | Node.js | Single-threaded event loop handles 10k+ WS connections cheaply |
| WebSocket | Socket.IO | Handles reconnection, fallback to polling, rooms, namespaces |
| HTTP API | Express | REST endpoints for auth, history, room management |
| Database | PostgreSQL | Durable message storage, user accounts, relational queries |
| Cache/Broker | Redis | Presence tracking (TTL keys) + pub/sub for cross-node fan-out |
| Proxy | Nginx | SSL termination, WS upgrade, load balancing, static files |
| Container | Docker Compose | Reproducible environment, service discovery, health checks |

---

## Architecture: 3 stages

### Stage 1 — Single server (development)

```
Browser → Vite dev server :5173
                ↓ (proxy)
         Node.js :3000 ←→ PostgreSQL
                          ←→ Redis
```

The simplest setup. Everything on one machine. No load balancing needed because there's only one server to route to.

**Run it:**
```bash
docker-compose -f docker-compose.dev.yml up --build
# App: http://localhost:5173
```

**What to observe:** Open browser devtools → Network → WS. You'll see the WebSocket handshake, then a stream of Socket.IO packets. The first frame is always `0` (connect), then `40` (namespace connect).

---

### Stage 2 — Production: Nginx in front

```
Browser → Nginx :80
            ├── /socket.io/*  → Node.js :3000 (WS upgrade)
            ├── /api/*        → Node.js :3000 (HTTP)
            └── /*            → Static React files
```

Now Nginx sits between the client and server. It handles:
- **WebSocket upgrade** — HTTP → WS requires `Upgrade: websocket` + `Connection: Upgrade` headers. Without these, Nginx drops the connection silently. Look at `nginx/nginx.prod.conf` to see exactly where these are set.
- **Static file serving** — The React build is served directly from Nginx (no Node.js involved), which is 10× faster.

**Build and run:**
```bash
cd client && npm run build && cd ..
docker-compose -f docker-compose.prod.yml up --build
# App: http://localhost
```

**Key Nginx headers to understand:**
```nginx
proxy_set_header Upgrade $http_upgrade;
proxy_set_header Connection $connection_upgrade;
proxy_read_timeout 86400s;   # WebSocket stays open — don't time it out!
```

---

### Stage 3 — Multi-server: horizontal scaling

```
Browser → Nginx :80 (ip_hash sticky sessions)
            ├── ws-node-1 :3000 ──┐
            ├── ws-node-2 :3000 ──┼── Redis pub/sub (fan-out)
            └── ws-node-3 :3000 ──┘        │
                      │                    │
                   PostgreSQL  ←───────────┘
```

**The problem this solves:** If you just add more Node servers without Redis, Alice (on node-1) sends a message to a room where Bob is connected to node-2. Node-1 has no idea node-2 exists — Bob never gets the message.

**The solution — Redis adapter:**

When node-1 calls `io.to(roomId).emit('new_message', msg)`, the Redis adapter:
1. Publishes the event to Redis channel `socket.io#room:roomId`
2. Node-2 and node-3 are subscribed to that channel
3. They deliver the message to any of their local sockets in that room

This is why there are two Redis connections in `server/src/db/redis.js` — a connection that's subscribed can't also publish (Redis protocol constraint).

**Sticky sessions — why they matter:**

Socket.IO can fall back from WebSocket to HTTP long-polling if the WS upgrade fails. Long-polling is stateful — each poll request must go to the same server that holds the session. `ip_hash` in Nginx ensures this.

```bash
docker-compose -f docker-compose.scale.yml up --build --scale ws=3
# App: http://localhost
# Check /health on each node to confirm 3 are running
```

**Verify fan-out is working:**
1. Open two browser windows, register two users
2. Start a DM between them
3. Check Docker logs: `docker-compose logs -f ws`
4. Send a message — you'll see it published on one node and received on another

---

## Key concepts explained

### Why Redis pub/sub and not just a database?

Polling Postgres for new messages would require each client to fire a query every second. At 50k users that's 50,000 queries/second — Postgres will die. Redis pub/sub pushes to subscribers instantly with near-zero latency and can handle millions of events per second.

### Presence without hammering the database

When a user connects, `setOnline(userId)` writes `presence:{userId} = 1` to Redis with a 35-second TTL. The client sends a `heartbeat` event every 30 seconds. If the server crashes or the client disconnects without a clean event, the key expires naturally and the user appears offline. No database writes involved.

### Message acknowledgements

The `send_message` event uses Socket.IO's acknowledgement pattern:
```js
socket.emit('send_message', { roomId, content }, (response) => {
  // Server confirmed receipt — message is in Postgres
  // Now it's safe to show the green check
});
```
Without this, you'd show the message as "sent" before it's persisted, and a server crash would silently drop it.

### JWT across multiple servers

JWTs are stateless — the token is verified by checking the signature with `JWT_SECRET`. Every node has the same secret, so any node can verify any token. No shared session store needed. This is why JWT works naturally in a scaled architecture.

---

## Project structure

```
chatapp/
├── server/
│   └── src/
│       ├── index.js              # Express + HTTP server entry
│       ├── db/
│       │   ├── pool.js           # Postgres connection pool
│       │   ├── redis.js          # pub, sub, cache clients
│       │   └── migrate.js        # Schema creation
│       ├── middleware/
│       │   └── auth.js           # JWT sign + verify
│       ├── routes/
│       │   ├── auth.js           # POST /register, /login
│       │   └── rooms.js          # GET /rooms, POST /dm, GET /:id/messages
│       ├── services/
│       │   └── presence.js       # Redis-based online/offline
│       └── socket/
│           └── index.js          # Socket.IO events + Redis adapter
├── client/
│   └── src/
│       ├── App.jsx               # Root: auth gate + state
│       ├── hooks/
│       │   └── useSocket.js      # Connection lifecycle + event handlers
│       ├── components/
│       │   ├── Auth.jsx          # Login/register form
│       │   ├── Sidebar.jsx       # Room list + new DM
│       │   └── ChatWindow.jsx    # Message thread + input
│       └── utils/api.js          # Axios with auth header
├── nginx/
│   ├── nginx.prod.conf           # Single server (WS headers, static)
│   └── nginx.scale.conf          # Multi-server (ip_hash, upstream)
├── docker-compose.dev.yml        # Stage 1: local dev
├── docker-compose.prod.yml       # Stage 2: production single node
└── docker-compose.scale.yml      # Stage 3: multi-node cluster
```

---

## Socket events reference

| Event | Direction | Payload | Purpose |
|---|---|---|---|
| `send_message` | client → server | `{ roomId, content }` | Send a message (with ack) |
| `new_message` | server → client | `Message` object | Deliver message to room |
| `typing_start` | client → server | `{ roomId }` | Broadcast typing indicator |
| `typing_stop` | client → server | `{ roomId }` | Stop typing indicator |
| `typing` | server → client | `{ roomId, username, typing }` | Show/hide typing bubble |
| `mark_read` | client → server | `{ roomId, messageId }` | Record read receipt |
| `receipt` | server → client | `{ messageId, userId, status }` | Update message tick |
| `presence` | server → client | `{ userId, online }` | Online/offline status |
| `heartbeat` | client → server | — | Keep presence key alive |

---

## What to build next

These are the natural next steps used by real systems:

1. **Message search** — Add a `tsvector` column to Postgres + GIN index. Query with `to_tsquery`.
2. **File uploads** — Multer on the server, store in S3, send the URL as a message.
3. **Push notifications** — Workers consume Kafka events and call Firebase Cloud Messaging for offline users.
4. **Read receipts UI** — Show ✓ (sent), ✓✓ (delivered), blue ✓✓ (read) per message.
5. **End-to-end encryption** — Signal Protocol. Keys never leave the client. Server stores ciphertext.
6. **Redis Cluster** — When a single Redis becomes the bottleneck, shard pub/sub across multiple Redis nodes.
7. **Kubernetes** — Replace Docker Compose with Deployments + Services. HPA scales WS nodes automatically.
