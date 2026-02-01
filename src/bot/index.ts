import { Bot, Context, InlineKeyboard, session, SessionFlavor } from 'grammy';
import 'dotenv/config';
import { users, trainings, signups, RANKS, settings } from '../db';

// =============================================
// 🥊 BOT SETUP
// =============================================

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error('❌ BOT_TOKEN не указан в .env файле');
  process.exit(1);
}

// Сессия для регистрации
interface SessionData {
  step?: 'name' | 'phone' | 'birthdate';
  registration?: {
    first_name?: string;
    last_name?: string;
    patronymic?: string;
    phone?: string;
    birth_date?: string;
  };
}

type MyContext = Context & SessionFlavor<SessionData>;

export const bot = new Bot<MyContext>(token);

bot.use(session({ initial: (): SessionData => ({}) }));

// =============================================
// HELPERS
// =============================================

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  const days = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 
                  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  return `${days[date.getDay()]}, ${date.getDate()} ${months[date.getMonth()]}`;
}

function validatePhone(phone: string): string | null {
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.length === 11 && (cleaned[0] === '7' || cleaned[0] === '8')) {
    return '7' + cleaned.slice(1);
  }
  if (cleaned.length === 10) {
    return '7' + cleaned;
  }
  return null;
}

function validateBirthDate(input: string): string | null {
  // Форматы: DD.MM.YYYY, DD/MM/YYYY, DD-MM-YYYY
  const match = input.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!match) return null;
  
  const [, day, month, year] = match;
  const d = parseInt(day), m = parseInt(month), y = parseInt(year);
  
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  
  const date = new Date(y, m - 1, d);
  if (date.getDate() !== d || date.getMonth() !== m - 1) return null;
  
  const age = (Date.now() - date.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
  if (age < 6 || age > 70) return null;
  
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function getUserDisplayName(user: any): string {
  return `${user.last_name} ${user.first_name}`;
}

// =============================================
// /start — Начало
// =============================================

bot.command('start', async (ctx) => {
  const telegramId = ctx.from?.id;
  if (!telegramId) return;

  // Проверяем код приглашения
  const args = ctx.match;
  if (args) {
    const inviteUser = users.findByInviteCode(args);
    if (inviteUser) {
      users.linkTelegram(inviteUser.id, telegramId);
      await ctx.reply(
        `🥊 Добро пожаловать, ${inviteUser.first_name}!\n\n` +
        `Твой аккаунт успешно привязан.\n` +
        `Ранг: ${RANKS[inviteUser.rank].emoji} ${RANKS[inviteUser.rank].name}\n\n` +
        `Используй кнопку ниже, чтобы открыть приложение:`,
        {
          reply_markup: new InlineKeyboard()
            .webApp('📱 Открыть приложение', process.env.WEBAPP_URL || 'https://boxing.example.com')
        }
      );
      return;
    }
  }

  // Проверяем существующего пользователя
  const existingUser = users.findByTelegramId(telegramId);
  if (existingUser) {
    if (existingUser.status === 'pending') {
      await ctx.reply(
        '⏳ Твоя заявка на рассмотрении.\n\n' +
        'Тренер скоро её проверит. Мы пришлём уведомление!'
      );
      return;
    }
    
    // Приветствие для тренера
    if (existingUser.role === 'trainer' || existingUser.role === 'admin') {
      await ctx.reply(
        `👨‍🏫 С возвращением, тренер!\n\n` +
        `Используй /trainer для управления секцией.\n\n` +
        `Быстрые команды:\n` +
        `/schedule — расписание\n` +
        `/trainer — панель управления`,
        {
          reply_markup: new InlineKeyboard()
            .webApp('📱 Панель тренера', process.env.WEBAPP_URL || 'https://app.ringbox.club')
        }
      );
      return;
    }
    
    // Приветствие для ученика
    await ctx.reply(
      `🥊 С возвращением, ${existingUser.first_name}!\n\n` +
      `${RANKS[existingUser.rank].emoji} ${RANKS[existingUser.rank].name}\n` +
      `📊 Тренировок: ${existingUser.total_trainings}\n` +
      `🔥 Серия: ${existingUser.current_streak}`,
      {
        reply_markup: new InlineKeyboard()
          .webApp('📱 Открыть приложение', process.env.WEBAPP_URL || 'https://app.ringbox.club')
      }
    );
    return;
  }

  // Новый пользователь — показываем выбор
  await ctx.reply(
    '🥊 Добро пожаловать в Boxing Trainer Bot!\n\n' +
    'Я помогу тебе отслеживать тренировки, записываться на занятия ' +
    'и следить за своим прогрессом.\n\n' +
    'Выбери свой статус:',
    {
      reply_markup: new InlineKeyboard()
        .text('🆕 Я новичок', 'register_start')
        .row()
        .text('🥊 Я уже ходил на тренировки', 'link_existing')
        .row()
        .text('❓ FAQ для новичков', 'show_faq')
    }
  );
});

// Состояние ожидания кода привязки
const awaitingLinkCode = new Set<number>();

// Уже ходил — просим код привязки
bot.callbackQuery('link_existing', async (ctx) => {
  const telegramId = ctx.from?.id;
  if (!telegramId) return;
  
  await ctx.answerCallbackQuery();
  awaitingLinkCode.add(telegramId);
  
  await ctx.editMessageText(
    '🔗 Введите код привязки\n\n' +
    'Запросите код у тренера — он создаст вашу карточку ' +
    'и даст вам 6-значный код.\n\n' +
    'Введите код (например: ABC123):',
    {
      reply_markup: new InlineKeyboard()
        .text('« Назад', 'back_to_start')
    }
  );
});

bot.callbackQuery('back_to_start', async (ctx) => {
  const telegramId = ctx.from?.id;
  if (telegramId) awaitingLinkCode.delete(telegramId);
  
  // Сбрасываем регистрацию
  ctx.session.step = undefined;
  ctx.session.registration = undefined;
  
  await ctx.answerCallbackQuery();
  await ctx.editMessageText(
    '🥊 Добро пожаловать в Boxing Trainer Bot!\n\n' +
    'Я помогу тебе отслеживать тренировки, записываться на занятия ' +
    'и следить за своим прогрессом.\n\n' +
    'Выбери свой статус:',
    {
      reply_markup: new InlineKeyboard()
        .text('🆕 Я новичок', 'register_start')
        .row()
        .text('🥊 Я уже ходил на тренировки', 'link_existing')
        .row()
        .text('❓ FAQ для новичков', 'show_faq')
    }
  );
});

// =============================================
// РЕГИСТРАЦИЯ
// =============================================

bot.callbackQuery('register_start', async (ctx) => {
  await ctx.answerCallbackQuery();
  ctx.session.step = 'name';
  ctx.session.registration = {};
  
  await ctx.editMessageText(
    '📝 Регистрация — Шаг 1/3\n\n' +
    'Введи своё ФИО полностью:\n' +
    '(Фамилия Имя Отчество)\n\n' +
    'Например: Иванов Иван Иванович',
    {
      reply_markup: new InlineKeyboard()
        .text('« Назад', 'back_to_start')
    }
  );
});

bot.callbackQuery('register_cancel', async (ctx) => {
  await ctx.answerCallbackQuery();
  ctx.session.step = undefined;
  ctx.session.registration = undefined;
  
  await ctx.editMessageText(
    '❌ Регистрация отменена.\n\n' +
    'Нажми /start чтобы начать заново.'
  );
});

// Кнопка "Назад" к шагу имени
bot.callbackQuery('reg_back_name', async (ctx) => {
  await ctx.answerCallbackQuery();
  ctx.session.step = 'name';
  ctx.session.registration = {};
  
  await ctx.editMessageText(
    '📝 Регистрация — Шаг 1/3\n\n' +
    'Введи своё ФИО полностью:\n' +
    '(Фамилия Имя Отчество)\n\n' +
    'Например: Иванов Иван Иванович',
    {
      reply_markup: new InlineKeyboard()
        .text('« Назад', 'back_to_start')
    }
  );
});

// Кнопка "Назад" к шагу телефона
bot.callbackQuery('reg_back_phone', async (ctx) => {
  await ctx.answerCallbackQuery();
  ctx.session.step = 'phone';
  
  await ctx.editMessageText(
    '📝 Регистрация — Шаг 2/3\n\n' +
    'Введи номер телефона:\n\n' +
    'Например: 89991234567 или +7 999 123-45-67',
    {
      reply_markup: new InlineKeyboard()
        .text('« Назад', 'reg_back_name')
        .text('❌ Отмена', 'register_cancel')
    }
  );
});

// Обработка текста при регистрации и привязке
bot.on('message:text', async (ctx, next) => {
  const telegramId = ctx.from?.id;
  const text = ctx.message.text.trim();
  
  // Проверяем, ожидает ли пользователь ввод кода привязки
  if (telegramId && awaitingLinkCode.has(telegramId)) {
    const code = text.toUpperCase();
    const userToLink = users.findByInviteCode(code);
    
    if (!userToLink) {
      await ctx.reply(
        '❌ Код не найден или уже использован.\n\n' +
        'Проверьте код и попробуйте снова, ' +
        'или нажмите /start чтобы начать заново.'
      );
      return;
    }

    // Привязываем Telegram
    users.linkTelegram(userToLink.id, telegramId);
    awaitingLinkCode.delete(telegramId);

    const rankInfo = RANKS[userToLink.rank];

    await ctx.reply(
      `✅ Привязка успешна!\n\n` +
      `Добро пожаловать обратно, ${userToLink.first_name}!\n` +
      `${rankInfo.emoji} Ранг: ${rankInfo.name}\n` +
      `🥊 Тренировок: ${userToLink.total_trainings}\n\n` +
      `📋 Доступные команды:\n` +
      `/schedule — расписание тренировок\n` +
      `/signup — записаться на тренировку\n` +
      `/mystats — моя статистика`,
      {
        reply_markup: new InlineKeyboard()
          .webApp('📱 Открыть приложение', process.env.WEBAPP_URL || 'https://app.ringbox.club')
      }
    );
    return;
  }
  
  const session = ctx.session;
  if (!session.step) return next();

  // ШАГ 1: ФИО
  if (session.step === 'name') {
    const parts = text.split(/\s+/);
    if (parts.length < 2) {
      await ctx.reply(
        '⚠️ Введи минимум фамилию и имя.\n\n' +
        'Например: Иванов Иван или Иванов Иван Иванович'
      );
      return;
    }
    
    // Проверяем что только буквы
    if (!parts.every(p => /^[а-яёА-ЯЁa-zA-Z-]+$/.test(p))) {
      await ctx.reply('⚠️ ФИО должно содержать только буквы. Попробуй ещё раз.');
      return;
    }

    session.registration!.last_name = parts[0];
    session.registration!.first_name = parts[1];
    session.registration!.patronymic = parts[2] || undefined;
    session.step = 'phone';

    await ctx.reply(
      '📝 Регистрация — Шаг 2/3\n\n' +
      'Введи номер телефона:\n\n' +
      'Например: 89991234567 или +7 999 123-45-67',
      {
        reply_markup: new InlineKeyboard()
          .text('« Назад', 'reg_back_name')
          .text('❌ Отмена', 'register_cancel')
      }
    );
    return;
  }

  // ШАГ 2: Телефон
  if (session.step === 'phone') {
    const phone = validatePhone(text);
    if (!phone) {
      await ctx.reply(
        '⚠️ Неверный формат номера.\n\n' +
        'Введи российский номер (11 цифр):\n' +
        '89991234567 или +7 999 123-45-67'
      );
      return;
    }

    session.registration!.phone = phone;
    session.step = 'birthdate';

    await ctx.reply(
      '📝 Регистрация — Шаг 3/3\n\n' +
      'Введи дату рождения:\n\n' +
      'Например: 15.03.1995 или 15/03/1995',
      {
        reply_markup: new InlineKeyboard()
          .text('« Назад', 'reg_back_phone')
          .text('❌ Отмена', 'register_cancel')
      }
    );
    return;
  }

  // ШАГ 3: Дата рождения
  if (session.step === 'birthdate') {
    const birthDate = validateBirthDate(text);
    if (!birthDate) {
      await ctx.reply(
        '⚠️ Неверная дата.\n\n' +
        'Используй формат ДД.ММ.ГГГГ\n' +
        'Возраст должен быть от 6 до 70 лет.'
      );
      return;
    }

    session.registration!.birth_date = birthDate;
    
    // Создаём пользователя
    const reg = session.registration!;
    const newUser = users.create({
      first_name: reg.first_name!,
      last_name: reg.last_name!,
      patronymic: reg.patronymic,
      phone: reg.phone!,
      birth_date: reg.birth_date!,
      telegram_id: ctx.from?.id,
      status: 'pending'
    });

    session.step = undefined;
    session.registration = undefined;

    await ctx.reply(
      '✅ Заявка отправлена!\n\n' +
      `👤 ${reg.last_name} ${reg.first_name}${reg.patronymic ? ' ' + reg.patronymic : ''}\n` +
      `📞 +${reg.phone}\n` +
      `🎂 ${text}\n\n` +
      'Тренер рассмотрит заявку и ты получишь уведомление.\n' +
      'Обычно это занимает не больше дня.'
    );

    // TODO: Уведомить тренера о новой заявке
    return;
  }

  return next();
});

// =============================================
// /schedule — Расписание
// =============================================

bot.command('schedule', async (ctx) => {
  const upcoming = trainings.getUpcoming(10);
  
  if (upcoming.length === 0) {
    await ctx.reply('📅 Пока нет запланированных тренировок.');
    return;
  }

  let text = '📅 Ближайшие тренировки:\n\n';
  
  for (const t of upcoming) {
    const status = t.status === 'cancelled' ? '❌ Отменена' : '✅';
    text += `${status} ${formatDate(t.date)} в ${t.time}\n`;
    if (t.location) text += `   📍 ${t.location}\n`;
    if (t.cancel_reason) text += `   ❌ ${t.cancel_reason}\n`;
    text += '\n';
  }

  await ctx.reply(text, {
    reply_markup: new InlineKeyboard()
      .webApp('📱 Полный календарь', process.env.WEBAPP_URL || 'https://boxing.example.com')
  });
});

// =============================================
// /signup — Записаться на тренировку
// =============================================

bot.command('signup', async (ctx) => {
  const telegramId = ctx.from?.id;
  if (!telegramId) return;

  const user = users.findByTelegramId(telegramId);
  if (!user || user.status !== 'active') {
    await ctx.reply('⚠️ Сначала нужно зарегистрироваться. Нажми /start');
    return;
  }

  const upcoming = trainings.getUpcoming(5);
  if (upcoming.length === 0) {
    await ctx.reply('📅 Нет предстоящих тренировок.');
    return;
  }

  const keyboard = new InlineKeyboard();
  for (const t of upcoming) {
    if (t.status === 'cancelled') continue;
    
    const status = signups.getStatus(t.id, user.id);
    const label = status === 'signed' ? `✅ ${formatDate(t.date)}` : formatDate(t.date);
    keyboard.text(label, `signup:${t.id}`).row();
  }

  await ctx.reply(
    '📝 На какую тренировку записаться?\n\n' +
    '✅ = ты уже записан',
    { reply_markup: keyboard }
  );
});

bot.callbackQuery(/^signup:(\d+)$/, async (ctx) => {
  const telegramId = ctx.from?.id;
  const trainingId = parseInt(ctx.match![1]);
  
  const user = users.findByTelegramId(telegramId);
  if (!user) {
    await ctx.answerCallbackQuery({ text: 'Сначала зарегистрируйся!' });
    return;
  }

  const currentStatus = signups.getStatus(trainingId, user.id);
  
  if (currentStatus === 'signed') {
    signups.cancel(trainingId, user.id);
    await ctx.answerCallbackQuery({ text: '❌ Запись отменена' });
  } else {
    signups.signup(trainingId, user.id);
    await ctx.answerCallbackQuery({ text: '✅ Ты записан!' });
  }

  // Обновляем клавиатуру
  const upcoming = trainings.getUpcoming(5);
  const keyboard = new InlineKeyboard();
  for (const t of upcoming) {
    if (t.status === 'cancelled') continue;
    const status = signups.getStatus(t.id, user.id);
    const label = status === 'signed' ? `✅ ${formatDate(t.date)}` : formatDate(t.date);
    keyboard.text(label, `signup:${t.id}`).row();
  }

  await ctx.editMessageReplyMarkup({ reply_markup: keyboard });
});

// =============================================
// /mystats — Статистика ученика
// =============================================

bot.command('mystats', async (ctx) => {
  const telegramId = ctx.from?.id;
  if (!telegramId) return;

  const user = users.findByTelegramId(telegramId);
  if (!user || user.status !== 'active') {
    await ctx.reply('⚠️ Сначала нужно зарегистрироваться. Нажми /start');
    return;
  }

  const rankInfo = RANKS[user.rank];
  const nextRanks = Object.entries(RANKS).filter(([_, r]) => r.minTrainings > user.total_trainings);
  const nextRank = nextRanks.length > 0 ? nextRanks[0] : null;

  let text = `📊 Твоя статистика\n\n`;
  text += `👤 ${getUserDisplayName(user)}\n`;
  text += `${rankInfo.emoji} ${rankInfo.name}\n\n`;
  text += `🥊 Тренировок: ${user.total_trainings}\n`;
  text += `🔥 Текущая серия: ${user.current_streak}\n`;
  text += `🏆 Лучшая серия: ${user.best_streak}\n`;
  text += `⭐ Репутация: ${user.reputation_points}\n`;
  
  if (user.fouls > 0) {
    text += `⚠️ Фолов: ${user.fouls}\n`;
  }

  if (nextRank) {
    const [_, info] = nextRank;
    const remaining = info.minTrainings - user.total_trainings;
    text += `\n📈 До ${info.emoji} ${info.name}: ${remaining} тренировок`;
  }

  await ctx.reply(text, {
    reply_markup: new InlineKeyboard()
      .webApp('📱 Подробная статистика', process.env.WEBAPP_URL || 'https://boxing.example.com')
  });
});

// =============================================
// /faq — FAQ для новичков
// =============================================

bot.command('faq', async (ctx) => {
  await ctx.reply(FAQ_TEXT);
});

bot.callbackQuery('show_faq', async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.editMessageText(FAQ_TEXT, {
    reply_markup: new InlineKeyboard()
      .text('« Назад', 'back_to_start')
  });
});

const FAQ_TEXT = `❓ FAQ для новичков\n\n` +
  `📍 Где проходят тренировки?\n` +
  `Уточните у тренера\n\n` +
  `⏰ Расписание\n` +
  `ПН / СР / ПТ в 19:30\n\n` +
  `💰 Стоимость\n` +
  `Уточните у тренера\n\n` +
  `🥊 Что взять с собой?\n` +
  `• Спортивная форма\n` +
  `• Бинты для рук\n` +
  `• Вода\n` +
  `• Хорошее настроение!\n\n` +
  `Остались вопросы? Напиши тренеру!`;

// =============================================
// КОМАНДЫ ТРЕНЕРА
// =============================================

// =============================================
// /students — Список учеников (для тренера)
// =============================================

bot.command('students', async (ctx) => {
  const telegramId = ctx.from?.id;
  if (!telegramId || !users.isTrainer(telegramId)) {
    await ctx.reply('⛔ Эта команда только для тренера.');
    return;
  }

  const allStudents = users.getAll().filter(u => u.role === 'student');
  
  if (allStudents.length === 0) {
    await ctx.reply(
      '👥 Пока нет учеников.\n\n' +
      'Добавьте нового ученика:\n' +
      '/addstudent Имя Фамилия 89001234567'
    );
    return;
  }

  let text = '👥 Список учеников:\n\n';
  
  // Сначала активные
  const active = allStudents.filter(s => s.status === 'active' && s.telegram_id);
  const pending = allStudents.filter(s => s.status === 'pending' || !s.telegram_id);
  
  if (active.length > 0) {
    text += '✅ Активные:\n';
    for (const s of active) {
      const rankInfo = RANKS[s.rank];
      text += `• ${s.first_name} ${s.last_name} — ${rankInfo.emoji} ${s.total_trainings} тр.\n`;
    }
    text += '\n';
  }
  
  if (pending.length > 0) {
    text += '⏳ Ожидают привязки:\n';
    for (const s of pending) {
      const code = s.invite_code ? `\`${s.invite_code}\`` : '—';
      text += `• ${s.first_name} ${s.last_name} — код: ${code}\n`;
    }
    text += '\n_(нажмите на код чтобы скопировать)_\n';
  }
  
  text += `\nВсего: ${allStudents.length} учеников\n\n` +
    `➕ /addstudent Имя Фамилия — добавить нового`;

  await ctx.reply(text, { parse_mode: 'Markdown' });
});

// =============================================
// /addstudent — Добавить ученика (для тренера)
// =============================================

bot.command('addstudent', async (ctx) => {
  const telegramId = ctx.from?.id;
  if (!telegramId || !users.isTrainer(telegramId)) {
    await ctx.reply('⛔ Эта команда только для тренера.');
    return;
  }

  const text = ctx.message?.text || '';
  const parts = text.split(/\s+/).slice(1); // Убираем /addstudent
  
  if (parts.length < 2) {
    await ctx.reply(
      '📝 Формат команды:\n' +
      '/addstudent Имя Фамилия [Телефон]\n\n' +
      'Примеры:\n' +
      '/addstudent Иван Петров\n' +
      '/addstudent Иван Петров 89001234567'
    );
    return;
  }

  const firstName = parts[0];
  const lastName = parts[1];
  const phone = parts[2] || '';

  const newUser = users.create({
    first_name: firstName,
    last_name: lastName,
    phone: phone,
    birth_date: '1990-01-01',
    role: 'student',
    status: 'pending',
  });

  const botLink = `https://t.me/boxtrenertestbot?start=${newUser.invite_code}`;
  
  await ctx.reply(
    `✅ Ученик добавлен!\n\n` +
    `👤 ${firstName} ${lastName}\n` +
    `📱 ${phone || 'не указан'}\n\n` +
    `🔗 Ссылка для ученика:\n` +
    `\`${botLink}\`\n\n` +
    `_(нажмите чтобы скопировать)_\n\n` +
    `Ученик перейдёт по ссылке и автоматически привяжется к боту.`,
    { parse_mode: 'Markdown' }
  );
});

// =============================================
// /trainer — Панель тренера
// =============================================

bot.command('trainer', async (ctx) => {
  const telegramId = ctx.from?.id;
  if (!telegramId || !users.isTrainer(telegramId)) {
    await ctx.reply('⛔ Эта команда только для тренера.');
    return;
  }

  await ctx.reply(
    '👨‍🏫 Панель тренера\n\n' +
    'Выбери действие:',
    {
      reply_markup: new InlineKeyboard()
        .text('👥 Ученики', 'trainer:students')
        .text('📋 Журнал', 'trainer:journal')
        .row()
        .text('📝 Заявки', 'trainer:applications')
        .text('⚙️ Настройки', 'trainer:settings')
        .row()
        .webApp('📱 Полная панель', process.env.WEBAPP_URL || 'https://boxing.example.com')
    }
  );
});

bot.callbackQuery('trainer:students', async (ctx) => {
  const telegramId = ctx.from?.id;
  if (!telegramId || !users.isTrainer(telegramId)) {
    await ctx.answerCallbackQuery({ text: '⛔ Нет доступа' });
    return;
  }

  const allStudents = users.getAll().filter(u => u.role === 'student');
  
  if (allStudents.length === 0) {
    await ctx.answerCallbackQuery({ text: 'Пока нет учеников' });
    return;
  }

  await ctx.answerCallbackQuery();

  let text = '👥 Список учеников:\n\n';
  
  const active = allStudents.filter(s => s.status === 'active' && s.telegram_id);
  const pending = allStudents.filter(s => s.status === 'pending' || !s.telegram_id);
  
  if (active.length > 0) {
    text += '✅ Активные:\n';
    for (const s of active) {
      const rankInfo = RANKS[s.rank];
      text += `• ${s.first_name} ${s.last_name} — ${rankInfo.emoji} ${s.total_trainings} тр.\n`;
    }
    text += '\n';
  }
  
  if (pending.length > 0) {
    text += '⏳ Ожидают привязки:\n';
    for (const s of pending) {
      const code = s.invite_code ? `\`${s.invite_code}\`` : '—';
      text += `• ${s.first_name} ${s.last_name} — код: ${code}\n`;
    }
    text += '\n_(нажмите на код чтобы скопировать)_\n';
  }
  
  text += `\nВсего: ${allStudents.length}\n` +
    `➕ /addstudent Имя Фамилия — добавить`;

  await ctx.reply(text, { parse_mode: 'Markdown' });
});

bot.callbackQuery('trainer:applications', async (ctx) => {
  const telegramId = ctx.from?.id;
  if (!telegramId || !users.isTrainer(telegramId)) {
    await ctx.answerCallbackQuery({ text: '⛔ Нет доступа' });
    return;
  }

  const pending = users.getAll().filter(u => u.status === 'pending');
  
  if (pending.length === 0) {
    await ctx.answerCallbackQuery({ text: 'Нет новых заявок' });
    return;
  }

  await ctx.answerCallbackQuery();

  for (const user of pending) {
    const birthDate = new Date(user.birth_date);
    const age = Math.floor((Date.now() - birthDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
    
    await ctx.reply(
      `📝 Новая заявка\n\n` +
      `👤 ${user.last_name} ${user.first_name}${user.patronymic ? ' ' + user.patronymic : ''}\n` +
      `📞 +${user.phone}\n` +
      `🎂 ${user.birth_date} (${age} лет)`,
      {
        reply_markup: new InlineKeyboard()
          .text('✅ Одобрить', `approve:${user.id}`)
          .text('❌ Отклонить', `reject:${user.id}`)
      }
    );
  }
});

bot.callbackQuery(/^approve:(\d+)$/, async (ctx) => {
  const telegramId = ctx.from?.id;
  if (!telegramId || !users.isTrainer(telegramId)) {
    await ctx.answerCallbackQuery({ text: '⛔ Нет доступа' });
    return;
  }

  const userId = parseInt(ctx.match![1]);
  const user = users.findById(userId);
  
  if (!user) {
    await ctx.answerCallbackQuery({ text: 'Пользователь не найден' });
    return;
  }

  users.approve(userId);
  await ctx.answerCallbackQuery({ text: '✅ Заявка одобрена!' });
  await ctx.editMessageText(
    `✅ Одобрено!\n\n` +
    `👤 ${user.last_name} ${user.first_name}`
  );

  // Уведомляем ученика
  if (user.telegram_id) {
    try {
      await bot.api.sendMessage(
        user.telegram_id,
        `🎉 Твоя заявка одобрена!\n\n` +
        `Добро пожаловать в секцию бокса!\n` +
        `${RANKS.newbie.emoji} Твой ранг: ${RANKS.newbie.name}\n\n` +
        `Нажми кнопку, чтобы открыть приложение:`,
        {
          reply_markup: new InlineKeyboard()
            .webApp('📱 Открыть приложение', process.env.WEBAPP_URL || 'https://boxing.example.com')
        }
      );
    } catch (e) {
      console.error('Не удалось уведомить пользователя:', e);
    }
  }
});

bot.callbackQuery(/^reject:(\d+)$/, async (ctx) => {
  const telegramId = ctx.from?.id;
  if (!telegramId || !users.isTrainer(telegramId)) {
    await ctx.answerCallbackQuery({ text: '⛔ Нет доступа' });
    return;
  }

  const userId = parseInt(ctx.match![1]);
  const user = users.findById(userId);
  
  if (!user) {
    await ctx.answerCallbackQuery({ text: 'Пользователь не найден' });
    return;
  }

  users.reject(userId);
  await ctx.answerCallbackQuery({ text: '❌ Заявка отклонена' });
  await ctx.editMessageText(
    `❌ Отклонено\n\n` +
    `👤 ${user.last_name} ${user.first_name}`
  );
});

// =============================================
// ERROR HANDLING
// =============================================

bot.catch((err) => {
  console.error('Bot error:', err);
});

export default bot;
