import type { Context } from "telegraf";
import type { BotContext } from "../bot.js";
import {
  getOrCreateUser,
  markUserStarted,
  getUserByTelegramId,
  createRoom,
  getActiveRoomByGroup,
  getRoomPlayers,
  getRoomById,
  getUserStats,
  getLeaderboard,
  getActiveTournament,
  startTournament,
  endTournament,
} from "../game/gameEngine.js";
import { upsertBotPrivateChat, upsertBotGroup, getAllGroups, getAllPrivateChats } from "../utils/ownerDb.js";
import { mainMenuKeyboard, ownerMenuKeyboard } from "../keyboards/navKeyboard.js";
import { roomWaitingKeyboard } from "../keyboards/roomKeyboard.js";
import { formatPlayerName } from "../utils/formatCards.js";

const BOT_USERNAME = (process.env["BOT_USERNAME"] ?? "pokerbot").replace(/^@/, "");

function getOwnerId(): number {
  const fromOwner = process.env["OWNER_ID"];
  if (fromOwner) return Number(fromOwner);
  const fromOwnerIds = process.env["BOT_OWNER_IDS"]?.split(",")[0]?.trim();
  return fromOwnerIds ? Number(fromOwnerIds) : 0;
}

function isOwner(telegramId: number) {
  return telegramId === getOwnerId();
}

export async function handleStart(ctx: BotContext) {
  if (ctx.chat?.type !== "private") return;

  const tgUser = ctx.from!;
  const user = await getOrCreateUser(tgUser.id, tgUser.first_name, tgUser.username);
  await markUserStarted(tgUser.id);
  await upsertBotPrivateChat(tgUser.id, tgUser.username, tgUser.first_name);

  const startParam = ctx.message && "text" in ctx.message
    ? ctx.message.text.split(" ")[1]
    : undefined;

  if (startParam?.startsWith("room_")) {
    const roomId = parseInt(startParam.replace("room_", ""), 10);
    const room = await getRoomById(roomId);
    if (room && room.status !== "finished" && room.status !== "cancelled") {
      const players = await getRoomPlayers(roomId);
      const thisPlayer = players.find((p) => p.userId === user.id);
      if (thisPlayer) {
        await ctx.reply(
          `👋 Halo ${tgUser.first_name}! Kamu sudah bergabung di room *#${roomId}*.\n\nGunakan tombol di bawah untuk navigasi.`,
          { parse_mode: "Markdown", reply_markup: mainMenuKeyboard() }
        );
        return;
      }
    }
  }

  let welcomeMsg = `🎴 *Selamat datang di Poker Bot Indonesia!*\n\n`;
  welcomeMsg += `Halo, *${tgUser.first_name}*! 👋\n\n`;
  welcomeMsg += `Bot ini adalah game kartu ala Poker Lokal Indonesia.\n`;
  welcomeMsg += `Mainkan di grup Telegram dengan teman-temanmu!\n\n`;
  welcomeMsg += `Gunakan \`/poker\` di grup untuk membuat room baru.`;

  await ctx.reply(welcomeMsg, {
    parse_mode: "Markdown",
    reply_markup: mainMenuKeyboard(),
  });
}

export async function handlePokerCommand(ctx: BotContext) {
  if (!ctx.chat || ctx.chat.type === "private") {
    return ctx.reply("❌ Command ini hanya bisa digunakan di grup!");
  }

  const groupId = ctx.chat.id;
  const groupTitle = ctx.chat.title ?? "Grup";
  const tgUser = ctx.from!;

  await upsertBotGroup(groupId, groupTitle);

  const existing = await getActiveRoomByGroup(groupId);
  if (existing) {
    return ctx.reply(
      `⚠️ Sudah ada room aktif di grup ini! (Room #${existing.id})\nSelesaikan game sebelumnya dulu.`
    );
  }

  const user = await getOrCreateUser(tgUser.id, tgUser.first_name, tgUser.username);

  if (!user.startedBot) {
    return ctx.reply(
      `❌ ${formatPlayerName(tgUser.username, tgUser.first_name)}, kamu harus /start bot di private chat dulu!\n\nKlik tombol di bawah:`,
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: "🤖 Buka Bot", url: `https://t.me/${BOT_USERNAME}?start=setup` }],
          ],
        },
      }
    );
  }

  const room = await createRoom(groupId, groupTitle, tgUser.id);

  const msg = await ctx.reply(
    `🎴 *Poker Room Dibuat!*\n\n` +
    `Host: ${formatPlayerName(tgUser.username, tgUser.first_name)}\n` +
    `Pemain: 1/4\n\n` +
    `Tekan ➕ Join untuk bergabung.\nHost bisa tekan 🚀 Start jika sudah siap.\n\n` +
    `🃏 *Jumlah Kartu:* RATA (13/orang)\n_Host bisa ubah via tombol di bawah._`,
    {
      parse_mode: "Markdown",
      reply_markup: roomWaitingKeyboard(room.id, BOT_USERNAME, groupId, false),
    }
  );

  const { db: dbInstance } = await import("@workspace/db");
  const { roomsTable: rt } = await import("@workspace/db");
  const { eq: eqFn } = await import("drizzle-orm");
  await dbInstance.update(rt).set({ groupMessageId: msg.message_id }).where(eqFn(rt.id, room.id));
}

export async function handleHelp(ctx: BotContext) {
  const help = `📖 *Cara Main Poker Bot Indonesia*\n\n` +
    `1️⃣ *Buka bot di private chat* dengan \`/start\`\n` +
    `2️⃣ *Buat room* di grup dengan \`/poker\`\n` +
    `3️⃣ *Join room* lewat tombol ➕ Join\n` +
    `4️⃣ Host tekan 🚀 Start Game\n` +
    `5️⃣ *Bermain* lewat private chat\n\n` +
    `🃏 *Kombinasi Kartu:*\n` +
    `• Single - 1 kartu\n` +
    `• Pair - 2 kartu sama\n` +
    `• Triple - 3 kartu sama\n` +
    `• Full House - Triple + Pair (5 kartu)\n` +
    `• Straight Pair - 3 berurutan suit sama + Pair (5 kartu)\n` +
    `• Seri - 3 atau 4 kartu berurutan suit sama (contoh: 4♣5♣6♣)\n` +
    `• 💣 BOMB Four of a Kind - 4 kartu angka sama (contoh: 2♦2♣2♥2♠)\n` +
    `• 💣 BOMB Straight Flush - 5+ kartu berurutan suit sama (contoh: 3♠4♠5♠6♠7♠)\n\n` +
    `⚠️ *Aturan BOMB:*\n` +
    `• Bomb hanya bisa dimainkan saat kartu *Single 2 (poker)* ada di meja\n` +
    `• Bomb tidak bisa untuk membuka ronde atau mengalahkan kartu lain\n\n` +
    `🎯 *Giliran Pertama:* Pemain yang punya *3♦ (3 Ketupat)* jalan duluan\n\n` +
    `🔀 *Reshuffle:* Jika ada pemain yang mendapat 4 kartu 2, deck dikocok ulang otomatis\n\n` +
    `🏆 *Urutan Suit:* ♦ Ketupat < ♣ Keriting < ♥ Love < ♠ Sekop`;

  await ctx.reply(help, { parse_mode: "Markdown" });
}

export async function handleStats(ctx: BotContext) {
  if (ctx.chat?.type !== "private") return;
  const tgUser = ctx.from!;
  const user = await getUserByTelegramId(tgUser.id);
  if (!user) return ctx.reply("❌ Kamu belum terdaftar. Ketik /start dulu!");

  const stats = await getUserStats(user.id);
  if (!stats) {
    return ctx.reply(`📊 *Statistik kamu:*\n\nBelum pernah main game!\nCoba buat room di grup dulu.`, {
      parse_mode: "Markdown",
    });
  }

  const titleLine = user.title ? `\n🎖️ Gelar: *${user.title}*` : "";
  const msg =
    `📊 *Statistik ${formatPlayerName(user.username, user.firstName)}*${titleLine}\n\n` +
    `🏆 Menang: ${stats.wins}\n` +
    `🎮 Total Game: ${stats.gamesPlayed}\n` +
    `💣 Menang via Bomb: ${stats.bombWins}\n` +
    `🃏 Total Kartu Dimainkan: ${stats.totalCardsPlayed}`;

  await ctx.reply(msg, { parse_mode: "Markdown" });
}

export async function handleLeaderboard(ctx: BotContext) {
  const entries = await getLeaderboard(10);

  if (entries.length === 0) {
    return ctx.reply(
      `🏆 *Leaderboard Poker*\n\nBelum ada pemain yang menang!\nMainkan game dulu untuk muncul di sini.`,
      { parse_mode: "Markdown" }
    );
  }

  const medals = ["🥇", "🥈", "🥉"];
  let msg = `🏆 *Leaderboard Poker - Top ${entries.length}*\n\n`;

  entries.forEach((e, i) => {
    const medal = medals[i] ?? `${i + 1}.`;
    const name = formatPlayerName(e.username ?? undefined, e.firstName);
    const titleStr = e.title ? ` _${e.title}_` : "";
    const winRate = e.gamesPlayed > 0 ? Math.round((e.wins / e.gamesPlayed) * 100) : 0;
    msg += `${medal} ${name}${titleStr}\n`;
    msg += `   🏆 ${e.wins} menang | 🎮 ${e.gamesPlayed} game | 📈 ${winRate}%\n\n`;
  });

  await ctx.reply(msg, { parse_mode: "Markdown" });
}

export async function handleTournament(ctx: BotContext) {
  if (ctx.chat?.type !== "private") return;
  const tgUser = ctx.from!;
  if (!isOwner(tgUser.id)) {
    return ctx.reply("❌ Hanya owner yang bisa mengelola tournament!");
  }

  const active = await getActiveTournament();

  await ctx.reply(
    `🏆 *Panel Tournament*\n\n` +
    `Status: ${active ? `*AKTIF* ✅\nJudul: ${active.title}` : "*TIDAK AKTIF* ❌"}\n\n` +
    `Pilih aksi:`,
    {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: active
          ? [
              [{ text: "🛑 Akhiri Tournament", callback_data: "tournament_end" }],
              [{ text: "🔙 Kembali", callback_data: "owner_menu" }],
            ]
          : [
              [{ text: "▶️ Mulai Tournament", callback_data: "tournament_start" }],
              [{ text: "🔙 Kembali", callback_data: "owner_menu" }],
            ],
      },
    }
  );
}

export async function handlePromosi(ctx: BotContext) {
  if (ctx.chat?.type !== "private") return;
  const tgUser = ctx.from!;
  if (!isOwner(tgUser.id)) {
    return ctx.reply("❌ Hanya owner yang bisa mengirim promosi!");
  }

  const ownerUsername = process.env["BOT_USERNAME"] ? `@${process.env["BOT_USERNAME"].replace(/^@/, "")}` : "";

  const promoText =
    `🎴 *MAIN POKER SEKARANG — GRATIS!*\n\n` +
    `Halo! Kenalin, ini bot game kartu *Capsa Lokal Indonesia* 🇮🇩\n\n` +
    `🔥 *Kenapa seru?*\n` +
    `• Main bareng teman di grup Telegram\n` +
    `• Kombinasi kartu lengkap: Single, Pair, Triple, Full House, Straight Pair\n` +
    `• Ada BOMB untuk menang seketika! 💣\n` +
    `• Tournament berhadiah gelar spesial 🏆\n` +
    `• Leaderboard untuk adu ranking!\n\n` +
    `📲 *Cara mulai:*\n` +
    `1. Klik bot: @${BOT_USERNAME}\n` +
    `2. Ketik /start\n` +
    `3. Invite bot ke grupmu\n` +
    `4. Ketik /poker di grup\n\n` +
    `Ajak temanmu dan buktikan siapa yang paling jago! 🎯\n\n` +
    `🤖 Bot: @${BOT_USERNAME}`;

  const groups = await getAllGroups();
  const privates = await getAllPrivateChats();

  let sentPrivate = 0, failPrivate = 0, sentGroup = 0, failGroup = 0;
  const { bot } = await import("../bot.js");

  for (const pc of privates) {
    try {
      await bot.telegram.sendMessage(pc.userId, promoText, { parse_mode: "Markdown" });
      sentPrivate++;
    } catch {
      failPrivate++;
    }
    await new Promise((r) => setTimeout(r, 60));
  }

  for (const g of groups) {
    try {
      await bot.telegram.sendMessage(g.groupId, promoText, { parse_mode: "Markdown" });
      sentGroup++;
    } catch {
      failGroup++;
    }
    await new Promise((r) => setTimeout(r, 60));
  }

  await ctx.reply(
    `✅ *Promosi Terkirim!*\n\n` +
    `💬 Private: ${sentPrivate} berhasil, ${failPrivate} gagal\n` +
    `👥 Grup: ${sentGroup} berhasil, ${failGroup} gagal`,
    { parse_mode: "Markdown" }
  );
}

export async function handleOwnerCommand(ctx: BotContext) {
  if (ctx.chat?.type !== "private") return;
  const tgUser = ctx.from!;
  if (!isOwner(tgUser.id)) {
    return ctx.reply("❌ Kamu bukan owner bot ini!");
  }

  const { ownerMenuKeyboard } = await import("../keyboards/navKeyboard.js");
  await ctx.reply(
    `⚙️ *Panel Owner Bot*\n\nSelamat datang, Owner! Pilih menu di bawah:`,
    { parse_mode: "Markdown", reply_markup: ownerMenuKeyboard() }
  );
}
