import { Context, InlineKeyboard } from 'grammy';
import { users, trainings } from '../db';

const TRAINER_USERNAME = 'munaevns';

function isTrainer(ctx: Context): boolean {
  return ctx.from?.username === TRAINER_USERNAME;
}

// Состояние создания тренировки
const creationState = new Map<number, { step: string; data: Partial<{ date: string; time: string; location: string }> }>();

export async function handleTrainingCommand(ctx: Context) {
  const telegramId = ctx.from?.id;
  if (!telegramId) return;

  if (!isTrainer(ctx)) {
    await ctx.reply('❌ Эта команда доступна только тренеру.');
    return;
  }

  creationState.set(telegramId, { step: 'date', data: {} });
  
  await ctx.reply(
    '🥊 Создание новой тренировки\n\n' +
    'Шаг 1/2: Введите дату\n' +
    'Формат: ДД.ММ.ГГГГ\n' +
    '(например: 05.02.2026)'
  );
}

export async function handleTrainingCreation(ctx: Context): Promise<boolean> {
  const telegramId = ctx.from?.id;
  const text = ctx.message?.text;
  if (!telegramId || !text) return false;

  const state = creationState.get(telegramId);
  if (!state) return false;

  if (!isTrainer(ctx)) return false;

  switch (state.step) {
    case 'date':
      // Парсим дату
      const match = text.match(/(\d{2})\.(\d{2})\.(\d{4})/);
      if (!match) {
        await ctx.reply('❌ Неверный формат. Используйте: ДД.ММ.ГГГГ');
        return true;
      }
      const [, day, month, year] = match;
      state.data.date = `${year}-${month}-${day}`;
      state.step = 'time';
      await ctx.reply(
        '✅ Дата: ' + text + '\n\n' +
        'Шаг 2/2: Введите время\n' +
        'Формат: ЧЧ:ММ\n' +
        '(например: 19:30)'
      );
      return true;

    case 'time':
      const timeMatch = text.match(/(\d{2}):(\d{2})/);
      if (!timeMatch) {
        await ctx.reply('❌ Неверный формат. Используйте: ЧЧ:ММ');
        return true;
      }
      state.data.time = text;
      
      // Создаём тренировку
      const training = trainings.create(state.data.date!, state.data.time);
      
      creationState.delete(telegramId);
      
      const dateStr = `${state.data.date!.split('-')[2]}.${state.data.date!.split('-')[1]}.${state.data.date!.split('-')[0]}`;
      
      await ctx.reply(
        '✅ Тренировка создана!\n\n' +
        `🥊 Тренировка #${training.id}\n` +
        `📅 ${dateStr} в ${training.time}\n` +
        `📍 ${training.location || 'Не указано'}`
      );
      
      return true;
  }
  
  return false;
}

export async function handleSchedule(ctx: Context) {
  const upcoming = trainings.getUpcoming(10);
  
  if (upcoming.length === 0) {
    await ctx.reply('📅 Нет запланированных тренировок.');
    return;
  }

  let text = '📅 Расписание тренировок:\n\n';
  
  for (const t of upcoming) {
    const status = t.status === 'cancelled' ? '❌' : '✅';
    const dateStr = `${t.date.split('-')[2]}.${t.date.split('-')[1]}.${t.date.split('-')[0]}`;
    
    text += `${status} ${dateStr} в ${t.time}\n`;
    if (t.location) text += `   📍 ${t.location}\n`;
    if (t.cancel_reason) text += `   ❌ ${t.cancel_reason}\n`;
    text += '\n';
  }
  
  text += 'Для записи используйте /signup';
  
  await ctx.reply(text);
}

export function isInCreationMode(telegramId: number): boolean {
  return creationState.has(telegramId);
}
