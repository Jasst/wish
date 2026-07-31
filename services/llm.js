const axios = require('axios');
const crypto = require('crypto');

// Конфигурация из переменных окружения
const LLM_URL = process.env.LLM_URL || 'http://localhost:1234/v1/chat/completions';
const LLM_MODEL = process.env.LLM_MODEL || 'local-model';
const MIN_PROBABILITY = parseInt(process.env.MIN_PROBABILITY) || 1;
const MAX_PROBABILITY = parseInt(process.env.MAX_PROBABILITY) || 100;
const CACHE_TTL = 3600000; // 1 час
const USE_LLM = process.env.USE_LLM !== 'false'; // по умолчанию true
const LLM_TIMEOUT = parseInt(process.env.LLM_TIMEOUT) || 30000;
// Кэш
const cache = new Map();

function getCacheKey(text) {
  return crypto.createHash('md5').update(text.toLowerCase().trim()).digest('hex');
}

// Улучшенная эвристика (с расширенным набором правил)
function heuristicEstimate(text) {
  const lower = text.toLowerCase();
  let base = 45; // стартовая вероятность

  const rules = [
    { regex: /\b(купить|приобрести|получить|достичь)\b/, add: 10 },
    { regex: /\b(машина|квартира|дом|недвижимость)\b/, add: 15 },
    { regex: /\b(образование|университет|вуз|курс|учиться|изучить)\b/, add: 15 },
    { regex: /\b(здоровье|лечение|операция|вылечить|излечить)\b/, add: 10 },
    { regex: /\b(путешествие|поехать|тур|отпуск|поездка)\b/, add: 5 },
    { regex: /\b(работа|карьера|повышение|должность|профессия)\b/, add: 10 },
    { regex: /\b(семья|ребёнок|брак|свадьба|дети)\b/, add: 15 },
    { regex: /\b(космос|луна|марс|астронавт|орбита)\b/, add: -30 },
    { regex: /\b(элит|сверхбогат|миллиард|эксклюзив|частный самолёт|яхта)\b/, add: -20 },
    { regex: /\b(бессмертие|вечный|магия|суперсила|волшебство)\b/, add: -50 },
    { regex: /\b(президент|премьер|министр|депутат|губернатор)\b/, add: -40 },
    { regex: /\b(олимпийский|чемпион|рекорд|золотая медаль)\b/, add: -20 },
    { regex: /\b(инвестиция|бизнес|стартап|открыть компанию)\b/, add: 5 },
  ];

  let adjustment = 0;
  for (const rule of rules) {
    if (rule.regex.test(lower)) {
      adjustment += rule.add;
    }
  }

  let prob = Math.min(MAX_PROBABILITY, Math.max(MIN_PROBABILITY, base + adjustment));
  // Лёгкий случайный шум для естественности
  prob += Math.floor(Math.random() * 7) - 3;
  prob = Math.min(MAX_PROBABILITY, Math.max(MIN_PROBABILITY, prob));
  return prob;
}

// Основная функция оценки
async function estimateProbability(wishText) {
  // Если LLM отключена, сразу используем эвристику
  if (!USE_LLM) {
    const prob = heuristicEstimate(wishText);
    return {
      probability: prob,
      comment: 'Оценка на основе эвристик',
      detailed: `Вероятность (${prob}%) рассчитана по ключевым словам.`
    };
  }

  const key = getCacheKey(wishText);
  if (cache.has(key)) {
    const cached = cache.get(key);
    if (Date.now() - cached.timestamp < CACHE_TTL) {
      console.log(`[LLM] Используем кэш для: "${wishText}"`);
      return cached.data;
    } else {
      cache.delete(key);
    }
  }

  try {
    const prompt = `
      Ты — строгий аналитик, оценивающий реальную достижимость желания для **среднестатистического человека** в ближайшие 5 лет.
      Учитывай экономические, социальные, географические, возрастные и профессиональные ограничения.
      Если желание требует исключительных ресурсов (миллионы долларов, уникальные связи, правительственные программы) — ставь вероятность <5%.
      Если желание доступно большинству при разумных усилиях (например, покупка машины, получение образования) — ставь 40–70%.
      Если желание почти гарантированно (например, улучшить здоровье, найти работу) — ставь 70–90%.

      Ответь строго в формате JSON:
      {
        "probability": число от 1 до 100 (реалистичный процент населения, для которого это достижимо),
        "comment": "краткое обоснование (до 20 слов) с указанием, для кого это доступно",
        "detailed": "развёрнутое пояснение (до 150 слов) с факторами и препятствиями"
      }

      Примеры:
      Желание: "полететь в космос" → {"probability": 2, "comment": "Доступно только сверхбогатым или астронавтам", "detailed": "Орбитальные полёты стоят >$50 млн, медицинские требования жёсткие. Для 99.9% населения недостижимо."}
      Желание: "купить новую машину" → {"probability": 60, "comment": "Доступно при среднем доходе и кредите", "detailed": "Машина — крупная покупка, но при планировании достижима для большинства работающих."}
      Желание: "выучить английский язык" → {"probability": 75, "comment": "Доступно при наличии времени и ресурсов", "detailed": "Существует множество бесплатных и платных курсов, интернет-ресурсов. При регулярных занятиях достижимо для большинства."}
      Желание: "стать президентом" → {"probability": 1, "comment": "Практически недостижимо для 99.99%", "detailed": "Требуются огромные политические ресурсы, связи, финансирование и удача."}

      Теперь оцени: "${wishText}"
    `;


    const response = await axios.post(LLM_URL, {
      model: LLM_MODEL,
      messages: [
        { role: 'system', content: 'Ты — строгий аналитик. Отвечай только JSON.' },
        { role: 'user', content: prompt }
      ],
      temperature: 0.2,
      max_tokens: 400
    }, {
      timeout: LLM_TIMEOUT // увеличенный таймаут
    });

    // === НАДЁЖНАЯ ОБРАБОТКА ОТВЕТА ===
    let content = response.data.choices[0].message.content.trim();

    // 1. Удаляем возможные маркеры кода
    content = content.replace(/```json/g, '').replace(/```/g, '').trim();

    // 2. Ищем первую открывающую фигурную скобку и последнюю закрывающую
    const firstBrace = content.indexOf('{');
    const lastBrace = content.lastIndexOf('}');
    if (firstBrace === -1 || lastBrace === -1 || lastBrace < firstBrace) {
      console.error('[LLM] JSON не найден в ответе:', content);
      throw new Error('LLM не вернул JSON');
    }
    const jsonString = content.substring(firstBrace, lastBrace + 1);

    let parsed;
    try {
      parsed = JSON.parse(jsonString);
    } catch (parseErr) {
      console.error('[LLM] Ошибка парсинга JSON:', parseErr.message);
      console.error('[LLM] Строка для парсинга:', jsonString);
      throw new Error('Некорректный JSON');
    }

    // Валидация полей
    if (typeof parsed.probability !== 'number') {
      throw new Error('Отсутствует поле probability');
    }
    if (!parsed.comment || typeof parsed.comment !== 'string') {
      parsed.comment = 'Оценка выполнена';
    }
    if (!parsed.detailed || typeof parsed.detailed !== 'string') {
      parsed.detailed = 'Подробное пояснение отсутствует.';
    }

    let probability = Math.min(MAX_PROBABILITY, Math.max(MIN_PROBABILITY, Math.round(parsed.probability)));

    // Постобработка (элитные индикаторы)
    const lowerText = wishText.toLowerCase();
    const eliteIndicators = ['элит', 'сверхбогат', 'миллиард', 'космос', 'астронавт', 'госпрограмм', 'уникальн', 'эксклюзив', 'частный самолёт', 'яхта'];
    const hasElite = eliteIndicators.some(w => lowerText.includes(w) || (parsed.comment && parsed.comment.toLowerCase().includes(w)));
    if (hasElite && probability > 10) {
      probability = Math.min(probability, 8);
      const count = eliteIndicators.filter(w => lowerText.includes(w)).length;
      if (count >= 2) probability = Math.min(probability, 3);
    }

    if (probability > 95) probability = 95;

    const unrealistic = ['бессмертие', 'вечный', 'бесконечный', 'суперсила', 'магия', 'волшебство'];
    if (unrealistic.some(w => lowerText.includes(w))) {
      probability = Math.min(probability, 2);
    }

    const result = { probability, comment: parsed.comment, detailed: parsed.detailed };

    // Сохраняем в кэш
    cache.set(key, {
      data: result,
      timestamp: Date.now()
    });

    return result;

  } catch (error) {
    console.error(`[LLM] Ошибка: ${error.message}`);
    // Fallback
    const fallbackProb = heuristicEstimate(wishText);
    return {
      probability: fallbackProb,
      comment: 'Оценка на основе эвристик (LLM недоступен)',
      detailed: `Не удалось получить развёрнутое объяснение от LLM. Вероятность (${fallbackProb}%) рассчитана по ключевым словам.`
    };
  }
}

// Очистка кэша
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of cache.entries()) {
    if (now - entry.timestamp > CACHE_TTL) {
      cache.delete(key);
    }
  }
}, CACHE_TTL);

module.exports = { estimateProbability };