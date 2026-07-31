require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const pool = require('./db');

const authRoutes = require('./routes/auth');
const wishRoutes = require('./routes/wishes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', authRoutes);
app.use('/api/wishes', wishRoutes);

// Все остальные запросы
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Подключение к БД с ретраями
function connectWithRetry(attempts = 5, delay = 3000) {
  console.log(`Попытка подключения (осталось: ${attempts})...`);
  pool.connect((err, client, release) => {
    if (err) {
      console.error(`❌ ${err.message}`);
      if (attempts > 1) {
        setTimeout(() => connectWithRetry(attempts - 1, delay), delay);
      } else {
        console.error('❌ Не удалось подключиться, завершение.');
        process.exit(1);
      }
    } else {
      console.log('✅ Подключено к PostgreSQL');
      release();
      app.listen(PORT, () => {
        console.log(`🚀 Сервер запущен на http://localhost:${PORT}`);
      });
    }
  });
}

connectWithRetry();