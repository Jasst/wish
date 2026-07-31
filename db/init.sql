CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS wishes (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    probability INTEGER CHECK (probability BETWEEN 1 AND 100),
    estimated_date TIMESTAMP NOT NULL,
    status VARCHAR(20) DEFAULT 'active',
    llm_comment TEXT,
    llm_detailed TEXT,          -- НОВОЕ ПОЛЕ
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);