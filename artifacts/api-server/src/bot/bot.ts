import { Telegraf, type Context } from "telegraf";
import { handleStart, handlePokerCommand, handleHelp, handleStats, handleOwnerCommand, handleLeaderboard, handleTournament, handlePromosi, handleLeave, handleEndGame, handleRoomStatus } from "./handlers/commandHandler.js";
import { handleCallback } from "./handlers/callbackHandler.js";
import { handleMessage } from "./handlers/messageHandler.js";
import { upsertBotGroup } from "./utils/ownerDb.js";
import { logger } from "../lib/logger.js";

export type BotContext = Context;

const BOT_TOKEN = process.env["BOT_TOKEN"];
if (!BOT_TOKEN) throw new Error("BOT_TOKEN tidak ada! Pastikan sudah diset di secrets.");

process.env["BOT_USERNAME"] = (process.env["BOT_USERNAME"] ?? "").replace(/^@/, "");

if (!process.env["OWNER_ID"] && process.env["BOT_OWNER_IDS"]) {
  const firstOwnerId = process.env["BOT_OWNER_IDS"].split(",")[0]?.trim();
  if (firstOwnerId) process.env["OWNER_ID"] = firstOwnerId;
}

export const bot = new Telegraf(BOT_TOKEN);

bot.start(handleStart);
bot.command("poker", handlePokerCommand);
bot.command("help", handleHelp);
bot.command("stats", handleStats);
bot.command("leaderboard", handleLeaderboard);
bot.command("tournament", handleTournament);
bot.command("promosi", handlePromosi);
bot.command("owner", handleOwnerCommand);
bot.command("leave", handleLeave);
bot.command("endgame", handleEndGame);
bot.command("room", handleRoomStatus);
bot.command("broadcast", async (ctx) => {
  if (ctx.chat?.type !== "private") return;
  if (ctx.from?.id !== Number(process.env["OWNER_ID"] ?? "0")) {
    return ctx.reply("❌ Bukan owner!");
  }
  const { ownerMenuKeyboard } = await import("./keyboards/navKeyboard.js");
  await ctx.reply("⚙️ *Panel Owner*", { parse_mode: "Markdown", reply_markup: ownerMenuKeyboard() });
});

bot.on("callback_query", handleCallback);

bot.on("message", async (ctx) => {
  if (ctx.chat.type !== "private") {
    if (ctx.chat.type === "group" || ctx.chat.type === "supergroup") {
      await upsertBotGroup(ctx.chat.id, "title" in ctx.chat ? ctx.chat.title : "Grup").catch(() => {});
    }
    return;
  }
  await handleMessage(ctx);
});

bot.catch((err, ctx) => {
  logger.error({ err, update: ctx.update }, "Bot error");
});

export async function startBot() {
  logger.info("Memulai Poker Bot Telegram...");

  if (process.env["NODE_ENV"] === "production") {
    const domain = process.env["REPLIT_DEV_DOMAIN"];
    if (!domain) {
      logger.warn("REPLIT_DEV_DOMAIN tidak ditemukan, menggunakan polling");
      await bot.launch({ allowedUpdates: ["message", "callback_query", "my_chat_member"] });
    } else {
      const webhookPath = `/bot${BOT_TOKEN}`;
      await bot.launch({
        webhook: {
          domain: `https://${domain}`,
          path: webhookPath,
          port: parseInt(process.env["PORT"] ?? "8080"),
        },
        allowedUpdates: ["message", "callback_query", "my_chat_member"],
      });
      logger.info({ domain }, "Bot dimulai dengan webhook");
    }
  } else {
    await bot.launch({ allowedUpdates: ["message", "callback_query", "my_chat_member"] });
    logger.info("Bot dimulai dengan polling (development)");
  }

  process.once("SIGINT", () => bot.stop("SIGINT"));
  process.once("SIGTERM", () => bot.stop("SIGTERM"));
}
