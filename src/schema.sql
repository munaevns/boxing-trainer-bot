-- =============================================
-- 🥊 BOXING TRAINER BOT - DATABASE SCHEMA
-- =============================================

-- Пользователи (ученики и тренеры)
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    telegram_id INTEGER UNIQUE,           -- NULL если ещё не привязан
    invite_code TEXT UNIQUE,              -- Код для привязки аккаунта
    role TEXT NOT NULL DEFAULT 'student', -- 'student' | 'trainer' | 'admin'
    
    -- Личные данные
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    patronymic TEXT,                      -- Отчество
    phone TEXT NOT NULL,
    birth_date TEXT NOT NULL,             -- YYYY-MM-DD
    
    -- Прогресс
    rank TEXT NOT NULL DEFAULT 'newbie',  -- Ранг по тренировкам
    reputation_points INTEGER DEFAULT 0,  -- Очки репутации
    total_trainings INTEGER DEFAULT 0,    -- Всего тренировок
    current_streak INTEGER DEFAULT 0,     -- Текущая серия
    best_streak INTEGER DEFAULT 0,        -- Лучшая серия
    fouls INTEGER DEFAULT 0,              -- Текущие фолы (сброс раз в месяц)
    
    -- Мета
    status TEXT DEFAULT 'pending',        -- 'pending' | 'active' | 'inactive'
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Звания (создаёт тренер)
CREATE TABLE IF NOT EXISTS titles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    emoji TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Звания пользователей
CREATE TABLE IF NOT EXISTS user_titles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title_id INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
    assigned_by INTEGER REFERENCES users(id),
    assigned_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, title_id)
);

-- Типы достижений
CREATE TABLE IF NOT EXISTS achievement_types (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,            -- 'first_punch', 'week_fire', etc.
    name TEXT NOT NULL,
    description TEXT,
    emoji TEXT,
    auto_grant INTEGER DEFAULT 1,         -- 1 = автоматом, 0 = вручную
    condition_type TEXT,                  -- 'trainings', 'streak', 'date', 'manual'
    condition_value INTEGER               -- Значение условия
);

-- Достижения пользователей
CREATE TABLE IF NOT EXISTS user_achievements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    achievement_id INTEGER NOT NULL REFERENCES achievement_types(id),
    granted_by INTEGER REFERENCES users(id), -- NULL если автоматом
    granted_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, achievement_id)
);

-- История репутации
CREATE TABLE IF NOT EXISTS reputation_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    points INTEGER NOT NULL,              -- Положительное или отрицательное
    reason TEXT NOT NULL,                 -- Описание за что
    given_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Тренировки
CREATE TABLE IF NOT EXISTS trainings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,                   -- YYYY-MM-DD
    time TEXT NOT NULL DEFAULT '19:30',   -- HH:MM
    location TEXT,                        -- Место проведения
    status TEXT DEFAULT 'scheduled',      -- 'scheduled' | 'completed' | 'cancelled'
    cancel_reason TEXT,                   -- Причина отмены
    
    -- После тренировки (заполняет тренер)
    description TEXT,                     -- Описание что делали
    
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(date)                          -- Одна тренировка в день
);

-- Фото к тренировкам
CREATE TABLE IF NOT EXISTS training_photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    training_id INTEGER NOT NULL REFERENCES trainings(id) ON DELETE CASCADE,
    file_id TEXT NOT NULL,                -- Telegram file_id
    caption TEXT,
    uploaded_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Записи на тренировки
CREATE TABLE IF NOT EXISTS training_signups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    training_id INTEGER NOT NULL REFERENCES trainings(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT DEFAULT 'signed',         -- 'signed' | 'attended' | 'missed' | 'cancelled'
    signed_at TEXT DEFAULT CURRENT_TIMESTAMP,
    cancelled_at TEXT,
    UNIQUE(training_id, user_id)
);

-- Заметки учеников о тренировках
CREATE TABLE IF NOT EXISTS training_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    training_id INTEGER NOT NULL REFERENCES trainings(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    wellbeing INTEGER,                    -- 1-5 самочувствие
    difficulty INTEGER,                   -- 1-5 сложность
    note TEXT,                            -- Текстовая заметка
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(training_id, user_id)
);

-- История фолов
CREATE TABLE IF NOT EXISTS foul_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    training_id INTEGER REFERENCES trainings(id),
    action TEXT NOT NULL,                 -- 'add' | 'remove'
    reason TEXT,
    given_by INTEGER REFERENCES users(id), -- NULL если автоматом
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- События (выступления, соревнования)
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    date TEXT NOT NULL,                   -- YYYY-MM-DD
    time TEXT,                            -- HH:MM
    location TEXT,
    
    -- Ограничения записи
    signup_type TEXT DEFAULT 'all',       -- 'all' | 'rank' | 'manual'
    min_rank TEXT,                        -- Минимальный ранг для записи
    max_participants INTEGER,             -- Лимит участников (NULL = без лимита)
    
    status TEXT DEFAULT 'upcoming',       -- 'upcoming' | 'completed' | 'cancelled'
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Фото к событиям
CREATE TABLE IF NOT EXISTS event_photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    file_id TEXT NOT NULL,
    caption TEXT,
    uploaded_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Записи на события
CREATE TABLE IF NOT EXISTS event_signups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT DEFAULT 'signed',         -- 'signed' | 'approved' | 'rejected' | 'attended'
    signed_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(event_id, user_id)
);

-- Фотогалерея - альбомы
CREATE TABLE IF NOT EXISTS gallery_albums (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    cover_photo_id INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Фотогалерея - фото
CREATE TABLE IF NOT EXISTS gallery_photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    album_id INTEGER NOT NULL REFERENCES gallery_albums(id) ON DELETE CASCADE,
    file_id TEXT NOT NULL,
    caption TEXT,
    uploaded_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- FAQ
CREATE TABLE IF NOT EXISTS faq (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    order_num INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Настройки бота
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

-- =============================================
-- НАЧАЛЬНЫЕ ДАННЫЕ
-- =============================================

-- Настройки по умолчанию
INSERT OR IGNORE INTO settings (key, value) VALUES
    ('default_location', 'ул. Комсомольская 33а'),
    ('default_time', '19:30'),
    ('schedule_days', 'mon,wed,fri'),
    ('foul_reset_day', '1'),              -- День месяца для сброса фолов
    ('announcement_time', '10:00');       -- Время анонса

-- Типы достижений
INSERT OR IGNORE INTO achievement_types (code, name, description, emoji, auto_grant, condition_type, condition_value) VALUES
    ('first_punch', 'Первый удар', 'Первая тренировка', '🔥', 1, 'trainings', 1),
    ('week_fire', 'Неделя огня', '3 тренировки подряд', '🔥', 1, 'streak', 3),
    ('month_perfect', 'Месяц без пропусков', 'Все тренировки за месяц', '🔥', 1, 'special', NULL),
    ('iron_man', 'Железный человек', '50 тренировок подряд', '🔥', 1, 'streak', 50),
    ('veteran', 'Старожил', 'Занимается больше года', '👋', 1, 'special', NULL),
    ('birthday', 'Именинник', 'Тренировка в день рождения', '🎂', 1, 'special', NULL),
    ('artist', 'Артист', 'Участие в показательном выступлении', '🎭', 0, 'manual', NULL),
    ('first_win', 'Первая победа', 'Первое соревнование', '🏆', 0, 'manual', NULL),
    ('mentor', 'Наставник', 'Привёл друга в секцию', '🤝', 0, 'manual', NULL);

-- =============================================
-- ИНДЕКСЫ
-- =============================================

CREATE INDEX IF NOT EXISTS idx_users_telegram_id ON users(telegram_id);
CREATE INDEX IF NOT EXISTS idx_users_invite_code ON users(invite_code);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
CREATE INDEX IF NOT EXISTS idx_trainings_date ON trainings(date);
CREATE INDEX IF NOT EXISTS idx_trainings_status ON trainings(status);
CREATE INDEX IF NOT EXISTS idx_training_signups_training ON training_signups(training_id);
CREATE INDEX IF NOT EXISTS idx_training_signups_user ON training_signups(user_id);
CREATE INDEX IF NOT EXISTS idx_events_date ON events(date);
CREATE INDEX IF NOT EXISTS idx_reputation_history_user ON reputation_history(user_id);
CREATE INDEX IF NOT EXISTS idx_foul_history_user ON foul_history(user_id);
