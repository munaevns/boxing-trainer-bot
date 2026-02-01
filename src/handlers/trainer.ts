import { Context, InlineKeyboard } from 'grammy';
import { users, trainings, signups, RANKS } from '../db';

const TRAINER_USERNAME = 'munaevns';

function isTrainer(ctx: Context): boolean {
  return ctx.from?.username === TRAINER_USERNAME;
}

export async function handleStudents(ctx: Context) {
  if (!isTrainer(ctx)) {
    await ctx.reply('❌ Эта команда доступна только тренеру.');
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
    `➕ /addstudent Имя Фамилия Телефон — добавить нового`;

  await ctx.reply(text, { parse_mode: 'Markdown' });
}

// Добавление нового ученика тренером
export async function handleAddStudent(ctx: Context) {
  if (!isTrainer(ctx)) {
    await ctx.reply('❌ Эта команда доступна только тренеру.');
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

  await ctx.reply(
    `✅ Ученик добавлен!\n\n` +
    `👤 ${firstName} ${lastName}\n` +
    `📱 ${phone || 'не указан'}\n\n` +
    `🔗 Код привязки:\n` +
    `\`${newUser.invite_code}\`\n\n` +
    `_(нажмите на код чтобы скопировать)_\n\n` +
    `Передайте этот код ученику — он введёт его при первом запуске бота.`,
    { parse_mode: 'Markdown' }
  );
}

export async function handleAttendance(ctx: Context) {
  if (!isTrainer(ctx)) {
    await ctx.reply('❌ Эта команда доступна только тренеру.');
    return;
  }

  const upcoming = trainings.getUpcoming(10);
  
  if (upcoming.length === 0) {
    await ctx.reply('📅 Нет тренировок для отметки.');
    return;
  }

  const keyboard = new InlineKeyboard();
  
  for (const t of upcoming) {
    const dateStr = `${t.date.split('-')[2]}.${t.date.split('-')[1]}`;
    keyboard.text(`🥊 ${dateStr} ${t.time}`, `att_train:${t.id}`).row();
  }

  await ctx.reply('📋 Выберите тренировку для отметки посещения:', { reply_markup: keyboard });
}

export async function handleAttendanceCallback(ctx: Context) {
  const callbackData = ctx.callbackQuery?.data;
  if (!callbackData) return;

  if (!isTrainer(ctx)) {
    await ctx.answerCallbackQuery({ text: '❌ Только для тренера', show_alert: true });
    return;
  }

  // Выбор тренировки
  if (callbackData.startsWith('att_train:')) {
    const trainingId = parseInt(callbackData.split(':')[1]);
    const training = trainings.findById(trainingId);
    if (!training) {
      await ctx.answerCallbackQuery({ text: '❌ Тренировка не найдена', show_alert: true });
      return;
    }

    const trainingSignups = signups.getByTraining(trainingId);
    
    if (trainingSignups.length === 0) {
      await ctx.answerCallbackQuery({ text: '❌ Нет записанных участников', show_alert: true });
      return;
    }

    const keyboard = new InlineKeyboard();
    
    for (const s of trainingSignups) {
      const status = s.status === 'attended' ? '✅' : '⬜';
      keyboard.text(`${status} ${s.first_name} ${s.last_name}`, `att_user:${trainingId}:${s.user_id}:${s.status === 'attended' ? '0' : '1'}`).row();
    }
    
    keyboard.text('« Назад', 'att_back');

    const dateStr = `${training.date.split('-')[2]}.${training.date.split('-')[1]}`;
    await ctx.editMessageText(
      `📋 Отметка посещения: ${dateStr} ${training.time}\n\n` +
      `Нажмите на имя чтобы отметить присутствие:`,
      { reply_markup: keyboard }
    );
    await ctx.answerCallbackQuery();
  }

  // Отметка конкретного ученика
  if (callbackData.startsWith('att_user:')) {
    const [, trainingIdStr, userIdStr, attendedStr] = callbackData.split(':');
    const trainingId = parseInt(trainingIdStr);
    const userId = parseInt(userIdStr);
    const attended = attendedStr === '1';

    if (attended) {
      signups.markAttended(trainingId, userId);
    } else {
      // Снять отметку — просто обновляем статус обратно на 'signed'
      signups.signup(trainingId, userId);
    }
    
    await ctx.answerCallbackQuery({ text: attended ? '✅ Отмечено!' : '⬜ Снято' });
    
    // Обновляем список
    const training = trainings.findById(trainingId);
    if (training) {
      const trainingSignups = signups.getByTraining(trainingId);
      const keyboard = new InlineKeyboard();
      
      for (const s of trainingSignups) {
        const status = s.status === 'attended' ? '✅' : '⬜';
        keyboard.text(`${status} ${s.first_name} ${s.last_name}`, `att_user:${trainingId}:${s.user_id}:${s.status === 'attended' ? '0' : '1'}`).row();
      }
      
      keyboard.text('« Назад', 'att_back');

      const dateStr = `${training.date.split('-')[2]}.${training.date.split('-')[1]}`;
      try {
        await ctx.editMessageText(
          `📋 Отметка посещения: ${dateStr} ${training.time}\n\n` +
          `Нажмите на имя чтобы отметить присутствие:`,
          { reply_markup: keyboard }
        );
      } catch (e) {}
    }
  }

  // Назад к списку тренировок
  if (callbackData === 'att_back') {
    const upcoming = trainings.getUpcoming(10);
    const keyboard = new InlineKeyboard();
    
    for (const t of upcoming) {
      const dateStr = `${t.date.split('-')[2]}.${t.date.split('-')[1]}`;
      keyboard.text(`🥊 ${dateStr} ${t.time}`, `att_train:${t.id}`).row();
    }

    await ctx.editMessageText('📋 Выберите тренировку для отметки посещения:', { reply_markup: keyboard });
    await ctx.answerCallbackQuery();
  }
}
