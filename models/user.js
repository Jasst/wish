const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const pool = require('../db'); // создадим отдельный файл для пула

class User {
  static async findByUsername(username) {
    const result = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
    return result.rows[0];
  }

  static async findByEmail(email) {
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    return result.rows[0];
  }

  static async create(username, email, password) {
    const hashed = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO users (username, email, password_hash) VALUES ($1, $2, $3) RETURNING id, username, email',
      [username, email, hashed]
    );
    return result.rows[0];
  }

  static async verifyPassword(plain, hash) {
    return bcrypt.compare(plain, hash);
  }
}

module.exports = User;