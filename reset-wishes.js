// reset-user-wishes.js
require('dotenv').config();
const pool = require('./db');

const username = process.argv[2] || 'admin'; // передайте имя пользователя аргументом

async function resetUserWishes(username) {
  try {
    // Находим пользователя
    const userRes = await pool.query('SELECT id FROM users WHERE username = $1', [username]);
    if (userRes.rows.length === 0) {
      console.error(`❌ Пользователь "${username}" не найден`);
      return;
    }
    const userId = userRes.rows[0].id;
    await pool.query('DELETE FROM wishes WHERE user_id = $1', [userId]);
    console.log(`✅ Желания пользователя "${username}" удалены.`);
  } catch (err) {
    console.error('❌ Ошибка:', err.message);
  } finally {
    await pool.end();
  }
}

resetUserWishes(username);