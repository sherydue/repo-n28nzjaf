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
      `Привет, ${ctx.from.first_name || 'игрок'}!\nВаш Telegram ID: ${ctx.from.id}\n\nДобавьте этот ID в ADMIN_TELEGRAM_IDS, если нужен доступ администратора.`,
      Markup.inlineKeyboard([Markup.button.webApp('Open Mini App', config.webappUrl)]),
    ),
  );

  bot.command('id', (ctx) => ctx.reply(String(ctx.from.id)));

  bot.catch((error) => {
    console.error('[bot] error', error);
  });

  bot.launch().then(() => console.log('[bot] started'));
  return bot;
};
