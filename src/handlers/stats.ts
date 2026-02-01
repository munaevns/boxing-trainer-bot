import { Context } from 'grammy';
import { users, RANKS } from '../db';

export async function handleMyStats(ctx: Context) {
  const telegramId = ctx.from?.id;
  if (!telegramId) return;

  const user = users.findByTelegramId(telegramId);
  
  if (!user) {
    await ctx.reply('⚠️ Сначала нужно зарегистрироваться. Нажми /start');
    return;
  }

  const rankInfo = RANKS[user.rank];
  const nextRanks = Object.entries(RANKS).filter(([_, r]) => r.minTrainings > user.total_trainings);
  const nextRank = nextRanks.length > 0 ? nextRanks[0] : null;

  let text = `📊 Твоя статистика\n\n`;
  text += `👤 ${user.first_name} ${user.last_name}\n`;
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

  await ctx.reply(text);
}
