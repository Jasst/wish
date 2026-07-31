const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const Wish = require('../models/wish');
const { estimateProbability } = require('../services/llm');

// Middleware аутентификации
const auth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'Нет токена' });
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.userId;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Неверный токен' });
  }
};

// GET /api/wishes
router.get('/', auth, async (req, res) => {
  try {
    const wishes = await Wish.findByUser(req.userId);
    res.json(wishes);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// POST /api/wishes
router.post('/', auth, async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || text.trim().length === 0) {
      return res.status(400).json({ error: 'Текст желания обязателен' });
    }
    // Проверка лимита активных желаний
    const activeCount = await Wish.countActive(req.userId);
    if (activeCount >= 3) {
      return res.status(400).json({ error: 'У вас уже 3 активных желания' });
    }

    // LLM оценка
    const { probability, comment, detailed } = await estimateProbability(text);
    const wish = await Wish.create(req.userId, text.trim(), probability, comment, detailed);
    res.status(201).json(wish);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// PUT /api/wishes/:id/complete  (НОВЫЙ МАРШРУТ)
router.put('/:id/complete', auth, async (req, res) => {
  try {
    const wishId = parseInt(req.params.id);
    const updated = await Wish.markCompleted(wishId, req.userId);
    if (!updated) {
      return res.status(404).json({ error: 'Желание не найдено или уже исполнено' });
    }
    res.json(updated);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// DELETE (опционально, если разрешено)
router.delete('/:id', auth, async (req, res) => {
  try {
    const deleted = await Wish.delete(parseInt(req.params.id), req.userId);
    if (!deleted) {
      return res.status(404).json({ error: 'Желание не найдено' });
    }
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

module.exports = router;