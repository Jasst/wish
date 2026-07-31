-- Очистка таблицы желаний (удаляются все желания всех пользователей)
-- Сбрасываем счётчик id (если нужно)
TRUNCATE TABLE wishes RESTART IDENTITY CASCADE;