const bcrypt = require('bcryptjs');
const UserRepository = require('../repositories/UserRepository');
const { signToken } = require('../middleware/AuthMiddleware');

class AuthService {
  /**
   * Register a new user.
   * Hashes the password here — the repository only ever sees the hash.
   * Returns { token, user } ready for the controller to send.
   */
  async register({ username, password }) {
    if (!username?.trim() || !password) {
      const err = new Error('username and password required');
      err.status = 400;
      throw err;
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    try {
      const user = await UserRepository.create({
        username: username.trim().toLowerCase(),
        hashedPassword,
      });
      return { token: signToken({ id: user.id, username: user.username }), user };
    } catch (err) {
      if (err.code === '23505') {
        const conflict = new Error('Username taken');
        conflict.status = 409;
        throw conflict;
      }
      throw err;
    }
  }

  /**
   * Login an existing user.
   * Verifies password with bcrypt, strips hash before returning.
   * Returns { token, user } ready for the controller to send.
   */
  async login({ username, password }) {
    const user = await UserRepository.findByUsername(
      username.trim().toLowerCase()
    );

    if (!user) {
      const err = new Error('Invalid credentials');
      err.status = 401;
      throw err;
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      const err = new Error('Invalid credentials');
      err.status = 401;
      throw err;
    }

    delete user.password;
    return { token: signToken({ id: user.id, username: user.username }), user };
  }
}

module.exports = new AuthService();