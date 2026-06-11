const BaseRepository = require('./BaseRepository');

class UserRepository extends BaseRepository {
  /**
   * Create a new user. Returns the created user without the password field.
   * Throws a pg error with code 23505 if username is taken — let the
   * service layer decide how to handle that.
   */
  async create({ username, hashedPassword }) {
    return this.queryOne(
      `INSERT INTO users (username, password)
       VALUES ($1, $2)
       RETURNING id, username, status, created_at`,
      [username, hashedPassword]
    );
  }

  /**
   * Find a user by username. Returns full row including password hash
   * so AuthService can run bcrypt.compare. Callers must strip the
   * password before sending anything to the client.
   */
  async findByUsername(username) {
    return this.queryOne(
      'SELECT * FROM users WHERE username = $1',
      [username]
    );
  }

  /**
   * Find a user by ID. Returns row without password.
   */
  async findById(id) {
    return this.queryOne(
      'SELECT id, username, status, avatar, last_seen, created_at FROM users WHERE id = $1',
      [id]
    );
  }

  /**
   * Update last_seen to NOW() for the given user.
   * Called on socket disconnect.
   */
  async touchLastSeen(id) {
    return this.queryOne(
      'UPDATE users SET last_seen = NOW() WHERE id = $1 RETURNING last_seen',
      [id]
    );
  }

  /**
   * Update a user's status string.
   */
  async updateStatus(id, status) {
    return this.queryOne(
      'UPDATE users SET status = $1 WHERE id = $2 RETURNING id, username, status',
      [status, id]
    );
  }
}

module.exports = new UserRepository();