# 🥊 Boxing Trainer Bot

Telegram бот для тренера по боксу — управление тренировками, записями и посещаемостью. Включает веб-приложение (Telegram Mini App) для удобного просмотра расписания.

## Возможности

### Для учеников:
- `/start` — регистрация
- 📱 **Mini App** — красивый интерфейс для просмотра расписания и записи

### Для тренеров:
- 📱 **Mini App (режим тренера)** — управление тренировками, отметка посещений
- Все функции учеников

## Архитектура

```
┌──────────────────┐     ┌──────────────────┐
│  Telegram Bot    │◄───►│   SQLite DB      │
│  (Node.js)       │     │   (boxing.db)    │
└────────┬─────────┘     └──────────────────┘
         │
         │ API (порт 3001)
         ▼
┌──────────────────┐
│   Webapp         │
│   (React + Vite) │
│   Mini App       │
└──────────────────┘
```

## Установка

### 1. Зависимости

```bash
# Backend (бот)
npm install

# Frontend (webapp)
cd webapp && npm install
```

### 2. Настройка

```bash
cp .env.example .env
```

Отредактируйте `.env`:

```env
BOT_TOKEN=123456789:ABCdefGHIjklMNOpqrsTUVwxyz
WEBAPP_URL=https://your-domain.com
```

### 3. Запуск

**Разработка:**
```bash
# Терминал 1 — бот + API
npm run dev

# Терминал 2 — webapp
cd webapp && npm run dev
```

**Продакшен:**
```bash
# Билд webapp
cd webapp && npm run build

# Запуск бота с API
npm run build && npm start
```

## Деплой веб-приложения

Для Mini App нужен HTTPS. Варианты:

1. **Nginx + Let's Encrypt** — собрать `webapp/dist/` и раздать через nginx
2. **Vercel/Netlify** — загрузить содержимое `webapp/`
3. **GitHub Pages** — для статического хостинга

Пример nginx конфига:

```nginx
server {
    listen 443 ssl;
    server_name boxing-app.your-domain.com;
    
    root /var/www/boxing-app;
    index index.html;
    
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

## Структура проекта

```
boxing-trainer-bot/
├── src/
│   ├── bot.ts           # Главный файл бота
│   ├── db.ts            # Работа с SQLite
│   ├── api/index.ts     # REST API для webapp
│   └── handlers/        # Обработчики команд
├── webapp/              # React Mini App
│   ├── src/
│   │   ├── views/
│   │   │   ├── StudentView.tsx
│   │   │   └── TrainerView.tsx
│   │   └── App.tsx
│   └── package.json
├── .env.example
└── package.json
```

## API Endpoints

| Метод | Путь | Описание |
|-------|------|----------|
| GET | `/api/trainings` | Список тренировок |
| POST | `/api/signup` | Записаться на тренировку |
| POST | `/api/cancel-signup` | Отменить запись |
| GET | `/api/training/:id/students` | Список записавшихся |
| POST | `/api/mark-attendance` | Отметить посещение |

## Технологии

- **Backend:** Node.js, TypeScript, Grammy (Telegram Bot API), SQLite
- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Integration:** Telegram Mini Apps SDK

## Лицензия

MIT
