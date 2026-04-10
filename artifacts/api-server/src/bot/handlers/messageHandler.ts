import type { BotContext } from "../bot.js";
import { getPendingBroadcast, clearPendingBroadcast } from "./callbackHandler.js";
import { getAllPrivateChats, getAllGroups } from "../utils/ownerDb.js";
import { ownerMenuKeyboard } from "../keyboards/navKeyboard.js";

function getOwnerId(): number {
  const fromOwner = process.env["OWNER_ID"];
  if (fromOwner) return Number(fromOwner);
  const fromOwnerIds = process.env["BOT_OWNER_IDS"]?.split(",")[0]?.trim();
  return fromOwnerIds ? Number(fromOwnerIds) : 0;
}

export async function handleMessage(ctx: BotContext) {
  if (!ctx.from || !ctx.message) return;
  const telegramId = ctx.from.id;

  if (telegramId === getOwnerId() && getPendingBroadcast(telegramId)) {
    const text = ctx.message && "text" in ctx.message ? ctx.message.text : null;
    if (!text) return;

    clearPendingBroadcast(telegramId);

    const privates = await getAllPrivateChats();
    const groups = await getAllGroups();

    const totalTargets = privates.length + groups.length;

    await ctx.reply(
      `📢 *Mulai broadcast ke ${privates.length} user & ${groups.length} grup...*`,
      { parse_mode: "Markdown" }
    );

    let sentPrivate = 0;
    let failedPrivate = 0;
    let sentGroup = 0;
    let failedGroup = 0;

    for (const u of privates) {
      try {
        await ctx.telegram.sendMessage(u.userId, `📢 *Pesan dari Admin:*\n\n${text}`, {
          parse_mode: "Markdown",
        });
        sentPrivate++;
      } catch {
        failedPrivate++;
      }
    }

    for (const g of groups) {
      try {
        await ctx.telegram.sendMessage(g.groupId, `📢 *Pesan dari Admin:*\n\n${text}`, {
          parse_mode: "Markdown",
        });
        sentGroup++;
      } catch {
        failedGroup++;
      }
    }

    await ctx.reply(
      `✅ *Broadcast selesai!*\n\n` +
      `💬 Private Chat: ${sentPrivate} terkirim, ${failedPrivate} gagal\n` +
      `👥 Grup: ${sentGroup} terkirim, ${failedGroup} gagal\n` +
      `📊 Total: ${sentPrivate + sentGroup}/${totalTargets}`,
      { parse_mode: "Markdown", reply_markup: ownerMenuKeyboard() }
    );
  }
}

export async function handleForwardToGroup(ctx: BotContext, groupId: number) {
  if (!ctx.message) return;
  if (ctx.from?.id !== getOwnerId()) return;

  await ctx.telegram.forwardMessage(groupId, ctx.message.chat.id, ctx.message.message_id);
}
