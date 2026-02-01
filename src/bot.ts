import bot from './bot/index';

console.log('🥊 Boxing Trainer Bot запускается...');

bot.start({
  onStart: (botInfo) => {
    console.log(`✅ Бот @${botInfo.username} запущен!`);
  }
});
