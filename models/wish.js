const pool = require('../db');

function calculateEstimatedDate(probability) {
  const now = new Date();
  // Экспоненциальная зависимость: при 100% → 1 день, при 1% → ~603 года
  const days = Math.floor(Math.exp((100 - probability) / 10));
  // Добавляем случайный разброс ±10%
  const randomFactor = 0.9 + Math.random() * 0.2;
  const adjustedDays = Math.max(1, Math.floor(days * randomFactor));
  const estimated = new Date(now);
  estimated.setDate(estimated.getDate() + adjustedDays);
  return estimated;
}

class Wish {
  static async findByUser(userId) {
    const result = await pool.query(
      'SELECT * FROM wishes WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );
    return result.rows;
  }

  static async countActive(userId) {
    const result = await pool.query(
      'SELECT COUNT(*) FROM wishes WHERE user_id = $1 AND status = $2',
      [userId, 'active']
    );
    return parseInt(result.rows[0].count, 10);
  }

  static async create(userId, text, probability, llmComment, llmDetailed) {
    const estimatedDate = calculateEstimatedDate(probability);
    const result = await pool.query(
      `INSERT INTO wishes (user_id, text, probability, estimated_date, llm_comment, llm_detailed)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [userId, text, probability, estimatedDate, llmComment, llmDetailed]
    );
    return result.rows[0];
  }

  static async delete(id, userId) {
    const result = await pool.query(
      'DELETE FROM wishes WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, userId]
    );
    return result.rowCount > 0;
  }

  static async markCompleted(id, userId) {
    const result = await pool.query(
      'UPDATE wishes SET status = $1 WHERE id = $2 AND user_id = $3 RETURNING *',
      ['completed', id, userId]
    );
    return result.rows[0];
  }
}

module.exports = Wish;