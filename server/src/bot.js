import { Markup, Telegraf } from 'telegraf';
import { config } from './config.js';

export const startBot = () => {
  if (!config.botToken) {
    console.log('[bot] BOT_TOKEN missing, bot disabled.');
    return null;
  }

  const bot = new Telegraf(config.botToken);
  bot.start((ctx) =>
    ctx.reply(
      'Open TG Arena to play.',
      Markup.inlineKeyboard([
        Markup.button.webApp('Open Mini App', config.webappUrl),
      ]),
    ),
  );

  bot.catch((error) => {
    console.error('[bot] error', error);
  });

  bot.launch().then(() => console.log('[bot] started'));
  return bot;
};
