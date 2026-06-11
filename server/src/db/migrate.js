const pool = require('./pool');

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
      CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

      CREATE TABLE IF NOT EXISTS users (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        username    TEXT UNIQUE NOT NULL,
        password    TEXT NOT NULL,
        avatar      TEXT DEFAULT NULL,
        status      TEXT DEFAULT 'Hey there! I am using ChatApp',
        last_seen   TIMESTAMPTZ DEFAULT NOW(),
        created_at  TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS rooms (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name        TEXT,
        is_group    BOOLEAN DEFAULT FALSE,
        created_by  UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at  TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS room_members (
        room_id     UUID REFERENCES rooms(id) ON DELETE CASCADE,
        user_id     UUID REFERENCES users(id) ON DELETE CASCADE,
        joined_at   TIMESTAMPTZ DEFAULT NOW(),
        PRIMARY KEY (room_id, user_id)
      );

      CREATE TABLE IF NOT EXISTS messages (
        id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        room_id     UUID REFERENCES rooms(id) ON DELETE CASCADE,
        sender_id   UUID REFERENCES users(id) ON DELETE SET NULL,
        content     TEXT NOT NULL,
        type        TEXT DEFAULT 'text',
        status      TEXT DEFAULT 'sent',
        created_at  TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS message_receipts (
        message_id  UUID REFERENCES messages(id) ON DELETE CASCADE,
        user_id     UUID REFERENCES users(id) ON DELETE CASCADE,
        status      TEXT DEFAULT 'delivered',
        updated_at  TIMESTAMPTZ DEFAULT NOW(),
        PRIMARY KEY (message_id, user_id)
      );

      CREATE INDEX IF NOT EXISTS idx_messages_room    ON messages(room_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_messages_sender  ON messages(sender_id);
      CREATE INDEX IF NOT EXISTS idx_room_members_user ON room_members(user_id);
    `);

    await client.query('COMMIT');
    console.log('✅ Migration complete');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Migration failed:', err);
    process.exit(1);
  } finally {
    client.release();
    pool.end();
  }
}

migrate();
