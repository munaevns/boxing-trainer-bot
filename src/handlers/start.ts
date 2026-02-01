import { Context, InlineKeyboard } from 'grammy';
import { users, RANKS } from '../db';

// Тренер - только этот username
const TRAINER_USERNAME = 'munaevns';

// Временное хранение состояния пользователей, ожидающих ввод кода
const awaitingLinkCode = new Set<number>();

export async function handleStart(ctx: Context) {
  const telegramId = ctx.from?.id;
  if (!telegramId) return;

  const username = ctx.from?.username || null;
  const firstName = ctx.from?.first_name || 'Пользователь';
  
  // Проверяем существующего пользователя
  const existingUser = users.findByTelegramId(telegramId);
  
  if (existingUser) {
    // Пользователь уже зарегистрирован — показываем главное меню
    const roleText = existingUser.role === 'trainer' ? '🥊 Тренер' : '🎯 Ученик';
    const rankInfo = RANKS[existingUser.rank];
    
    const studentCommands = 
      `/schedule — расписание тренировок\n` +
      `/signup — записаться на тренировку\n` +
      `/mystats — моя статистика`;
    
    const trainerCommands = 
      `/schedule — расписание тренировок\n` +
      `/training — создать тренировку\n` +
      `/students — список учеников\n` +
      `/attendance — отметить посещение`;
    
    let text = `Привет, ${existingUser.first_name}! 👋\n\n` +
      `Статус: ${roleText}\n`;
    
    if (existingUser.role === 'student') {
      text += `Ранг: ${rankInfo.emoji} ${rankInfo.name}\n` +
        `Тренировок: ${existingUser.total_trainings}\n`;
    }
    
    text += `\n📋 Доступные команды:\n` +
      (existingUser.role === 'trainer' ? trainerCommands : studentCommands);

    await ctx.reply(text);
    return;
  }

  // Тренер регистрируется автоматически
  if (username === TRAINER_USERNAME) {
    const newUser = users.create({
      first_name: firstName,
      last_name: '',
      phone: '',
      birth_date: '1990-01-01',
      role: 'trainer',
      status: 'active',
      telegram_id: telegramId,
    });
    
    await ctx.reply(
      `Привет, ${firstName}! 👋\n\n` +
      `Ваш статус: 🥊 Тренер\n\n` +
      `📋 Доступные команды:\n` +
      `/schedule — расписание тренировок\n` +
      `/training — создать тренировку\n` +
      `/students — список учеников\n` +
      `/attendance — отметить посещение`
    );
    return;
  }

  // Новый ученик — показываем выбор
  const keyboard = new InlineKeyboard()
    .text('🆕 Я новичок', 'reg:newbie').row()
    .text('🥊 Я уже ходил на тренировки', 'reg:existing');

  await ctx.reply(
    `Привет, ${firstName}! 👋\n\n` +
    `Добро пожаловать в бот секции бокса!\n\n` +
    `Выберите ваш статус:`,
    { reply_markup: keyboard }
  );
}

export async function handleRegistrationCallback(ctx: Context) {
  const telegramId = ctx.from?.id;
  const callbackData = ctx.callbackQuery?.data;
  if (!telegramId || !callbackData) return;

  const firstName = ctx.from?.first_name || 'Пользователь';

  // Проверяем, не зарегистрирован ли уже
  if (users.findByTelegramId(telegramId)) {
    await ctx.answerCallbackQuery({ text: '✅ Вы уже зарегистрированы!' });
    return;
  }

  if (callbackData === 'reg:newbie') {
    // Новичок — создаём запись (статус pending, ждёт одобрения тренера)
    const newUser = users.create({
      first_name: firstName,
      last_name: '',
      phone: '',
      birth_date: '1990-01-01',
      role: 'student',
      status: 'pending',
      telegram_id: telegramId,
    });

    await ctx.editMessageText(
      `✅ Отлично, ${firstName}!\n\n` +
      `Вы зарегистрированы как новичок.\n` +
      `Тренер скоро добавит вас в группу.\n\n` +
      `А пока можете посмотреть:\n` +
      `/schedule — расписание тренировок\n` +
      `/signup — записаться на тренировку`
    );
    await ctx.answerCallbackQuery({ text: '✅ Регистрация завершена!' });
  }

  if (callbackData === 'reg:existing') {
    // Уже ходил — просим ввести код привязки
    awaitingLinkCode.add(telegramId);
    
    await ctx.editMessageText(
      `🔗 Введите код привязки\n\n` +
      `Запросите код у тренера — он создаст вашу карточку ` +
      `и даст вам 6-значный код.\n\n` +
      `Введите код (например: ABC123):`
    );
    await ctx.answerCallbackQuery();
  }
}

// Проверяем, ожидает ли пользователь ввод кода
export function isAwaitingLinkCode(telegramId: number): boolean {
  return awaitingLinkCode.has(telegramId);
}

// Обработка ввода кода привязки
export async function handleLinkCode(ctx: Context): Promise<boolean> {
  const telegramId = ctx.from?.id;
  const text = ctx.message?.text?.trim().toUpperCase();
  
  if (!telegramId || !text) return false;
  
  if (!awaitingLinkCode.has(telegramId)) return false;

  // Ищем пользователя по коду
  const userToLink = users.findByInviteCode(text);
  
  if (!userToLink) {
    await ctx.reply(
      `❌ Код не найден или уже использован.\n\n` +
      `Проверьте код и попробуйте снова, ` +
      `или нажмите /start чтобы начать заново.`
    );
    return true;
  }

  // Привязываем Telegram
  users.linkTelegram(userToLink.id, telegramId);
  awaitingLinkCode.delete(telegramId);

  const rankInfo = RANKS[userToLink.rank];

  await ctx.reply(
    `✅ Привязка успешна!\n\n` +
    `Добро пожаловать обратно, ${userToLink.first_name}!\n` +
    `Ранг: ${rankInfo.emoji} ${rankInfo.name}\n` +
    `Тренировок: ${userToLink.total_trainings}\n\n` +
    `📋 Доступные команды:\n` +
    `/schedule — расписание тренировок\n` +
    `/signup — записаться на тренировку\n` +
    `/mystats — моя статистика`
  );

  return true;
}

// Больше не нужен - обрабатываем через callback
export async function handleRegistration(ctx: Context) {
  await ctx.answerCallbackQuery({ text: 'Используйте /start' });
}
