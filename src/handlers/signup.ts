import { Context, InlineKeyboard } from 'grammy';
import { users, trainings, signups, RANKS } from '../db';

export async function handleSignupCommand(ctx: Context) {
  const telegramId = ctx.from?.id;
  if (!telegramId) return;

  let user = users.findByTelegramId(telegramId);
  if (!user) {
    // Автоматическая регистрация
    user = users.create({
      first_name: ctx.from?.first_name || 'User',
      last_name: '',
      phone: '',
      birth_date: '1990-01-01',
      telegram_id: telegramId,
      role: 'student',
      status: 'active'
    });
  }

  const upcoming = trainings.getUpcoming(10);
  
  if (upcoming.length === 0) {
    await ctx.reply('📅 Нет доступных тренировок для записи.');
    return;
  }

  const keyboard = new InlineKeyboard();
  
  for (const t of upcoming) {
    if (t.status === 'cancelled') continue;
    
    const dateStr = `${t.date.split('-')[2]}.${t.date.split('-')[1]}`;
    const status = signups.getStatus(t.id, user.id);
    const label = status === 'signed' 
      ? `✅ ${dateStr} ${t.time}`
      : `${dateStr} ${t.time}`;
    
    keyboard.text(label, `signup:${t.id}`).row();
  }

  await ctx.reply(
    '📋 Выберите тренировку:\n\n' +
    '✅ — вы записаны (нажмите чтобы отменить)',
    { reply_markup: keyboard }
  );
}

export async function handleSignupCallback(ctx: Context) {
  const telegramId = ctx.from?.id;
  const callbackData = ctx.callbackQuery?.data;
  if (!telegramId || !callbackData) return;

  let user = users.findByTelegramId(telegramId);
  if (!user) {
    user = users.create({
      first_name: ctx.from?.first_name || 'User',
      last_name: '',
      phone: '',
      birth_date: '1990-01-01',
      telegram_id: telegramId,
      role: 'student',
      status: 'active'
    });
  }

  const [action, trainingIdStr] = callbackData.split(':');
  const trainingId = parseInt(trainingIdStr);
  
  if (action === 'signup') {
    const training = trainings.findById(trainingId);
    if (!training) {
      await ctx.answerCallbackQuery({ text: '❌ Тренировка не найдена', show_alert: true });
      return;
    }
    
    const currentStatus = signups.getStatus(trainingId, user.id);
    
    if (currentStatus === 'signed') {
      signups.cancel(trainingId, user.id);
      await ctx.answerCallbackQuery({ text: '❌ Запись отменена' });
    } else {
      signups.signup(trainingId, user.id);
      await ctx.answerCallbackQuery({ text: '✅ Вы записаны на тренировку!' });
    }
    
    // Обновляем клавиатуру
    const upcoming = trainings.getUpcoming(10);
    const keyboard = new InlineKeyboard();
    
    for (const t of upcoming) {
      if (t.status === 'cancelled') continue;
      
      const dateStr = `${t.date.split('-')[2]}.${t.date.split('-')[1]}`;
      const status = signups.getStatus(t.id, user.id);
      const label = status === 'signed' 
        ? `✅ ${dateStr} ${t.time}`
        : `${dateStr} ${t.time}`;
      
      keyboard.text(label, `signup:${t.id}`).row();
    }

    try {
      await ctx.editMessageReplyMarkup({ reply_markup: keyboard });
    } catch (e) {}
  }
  
  if (action === 'cancel') {
    const currentStatus = signups.getStatus(trainingId, user.id);
    if (currentStatus !== 'signed') {
      await ctx.answerCallbackQuery({ text: '⚠️ Вы не были записаны', show_alert: true });
      return;
    }
    
    signups.cancel(trainingId, user.id);
    await ctx.answerCallbackQuery({ text: '✅ Запись отменена' });
  }
}
