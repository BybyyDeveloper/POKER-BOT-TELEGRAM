import type { BotContext } from "../bot.js";
import {
  getUserByTelegramId,
  getRoomById,
  getRoomPlayers,
  joinRoom,
  startGame,
  getPlayerHand,
  playCards,
  passTurn,
  cancelRoom,
  getOrCreateUser,
  toggleRoomFixedCardCount,
  startTournament,
  endTournament,
  getActiveTournament,
  getTournamentWinners,
} from "../game/gameEngine.js";
import { detectCombo, comboTypeLabel, isBomb } from "../game/combos.js";
import { formatPlayerName, formatHand, formatTurnMessage } from "../utils/formatCards.js";
import { buildHandKeyboard } from "../keyboards/handKeyboard.js";
import {
  roomWaitingKeyboard,
  checkPrivateChatKeyboard,
  gameStartedKeyboard,
  gameTurnKeyboard,
} from "../keyboards/roomKeyboard.js";
import { mainMenuKeyboard, ownerMenuKeyboard } from "../keyboards/navKeyboard.js";
import { getAllGroups, getAllPrivateChats, getBotStats } from "../utils/ownerDb.js";
import { parseCard } from "../game/deck.js";
import type { ComboType } from "../config/rules.js";

const BOT_USERNAME = (process.env["BOT_USERNAME"] ?? "pokerbot").replace(/^@/, "");

function getOwnerId(): number {
  const fromOwner = process.env["OWNER_ID"];
  if (fromOwner) return Number(fromOwner);
  const fromOwnerIds = process.env["BOT_OWNER_IDS"]?.split(",")[0]?.trim();
  return fromOwnerIds ? Number(fromOwnerIds) : 0;
}

const pendingBroadcast = new Map<number, boolean>();
const cardSelection = new Map<string, string[]>();

function selKey(userId: number, roomId: number) {
  return `${userId}_${roomId}`;
}

export async function handleCallback(ctx: BotContext) {
  const data = ctx.callbackQuery && "data" in ctx.callbackQuery ? ctx.callbackQuery.data : "";
  const tgUser = ctx.from!;

  await ctx.answerCbQuery().catch(() => {});

  if (data.startsWith("poker_join_")) {
    const roomId = parseInt(data.replace("poker_join_", ""), 10);
    await handleJoin(ctx, roomId, tgUser.id);
  } else if (data.startsWith("poker_start_")) {
    const roomId = parseInt(data.replace("poker_start_", ""), 10);
    await handleStartGame(ctx, roomId, tgUser.id);
  } else if (data.startsWith("poker_cancel_")) {
    const roomId = parseInt(data.replace("poker_cancel_", ""), 10);
    await handleCancel(ctx, roomId, tgUser.id);
  } else if (data.startsWith("poker_status_")) {
    const roomId = parseInt(data.replace("poker_status_", ""), 10);
    await handleStatus(ctx, roomId);
  } else if (data.startsWith("poker_checkstart_")) {
    const roomId = parseInt(data.replace("poker_checkstart_", ""), 10);
    await handleCheckStart(ctx, roomId, tgUser.id);
  } else if (data.startsWith("card_select_")) {
    const parts = data.replace("card_select_", "").split("_");
    const roomId = parseInt(parts[0], 10);
    const cardCode = parts.slice(1).join("_");
    await handleCardSelect(ctx, roomId, tgUser.id, cardCode);
  } else if (data.startsWith("card_reset_")) {
    const roomId = parseInt(data.replace("card_reset_", ""), 10);
    await handleCardReset(ctx, roomId, tgUser.id);
  } else if (data.startsWith("play_cards_")) {
    const roomId = parseInt(data.replace("play_cards_", ""), 10);
    await handlePlayCards(ctx, roomId, tgUser.id);
  } else if (data.startsWith("pass_turn_")) {
    const roomId = parseInt(data.replace("pass_turn_", ""), 10);
    await handlePassTurn(ctx, roomId, tgUser.id);
  } else if (data === "menu_myhand") {
    await handleMenuMyHand(ctx, tgUser.id);
  } else if (data === "menu_myroom") {
    await handleMenuMyRoom(ctx, tgUser.id);
  } else if (data === "menu_history") {
    await ctx.editMessageText("📜 *Riwayat Game*\n\nFitur riwayat segera hadir!", { parse_mode: "Markdown" });
  } else if (data === "menu_howtoplay") {
    await handleHowToPlay(ctx);
  } else if (data === "menu_leaderboard") {
    await handleLeaderboard(ctx);
  } else if (data === "menu_main") {
    await ctx.editMessageText("🎴 *Menu Utama*", { parse_mode: "Markdown", reply_markup: mainMenuKeyboard() });
  } else if (data === "owner_broadcast") {
    await handleOwnerBroadcast(ctx, tgUser.id);
  } else if (data === "owner_stats") {
    await handleOwnerStats(ctx, tgUser.id);
  } else if (data === "owner_groups") {
    await handleOwnerGroups(ctx, tgUser.id);
  } else if (data === "owner_privates") {
    await handleOwnerPrivates(ctx, tgUser.id);
  } else if (data.startsWith("poker_togglecards_")) {
    const roomId = parseInt(data.replace("poker_togglecards_", ""), 10);
    await handleToggleCards(ctx, roomId, tgUser.id);
  } else if (data === "owner_promosi") {
    await handleOwnerPromosi(ctx, tgUser.id);
  } else if (data === "owner_tournament") {
    await handleOwnerTournament(ctx, tgUser.id);
  } else if (data === "tournament_start") {
    await handleTournamentStart(ctx, tgUser.id);
  } else if (data === "tournament_end") {
    await handleTournamentEnd(ctx, tgUser.id);
  } else if (data === "owner_menu") {
    await ctx.editMessageText(
      `⚙️ *Panel Owner Bot*\n\nPilih menu di bawah:`,
      { parse_mode: "Markdown", reply_markup: ownerMenuKeyboard() }
    ).catch(() => {});
  }
}

async function handleJoin(ctx: BotContext, roomId: number, telegramId: number) {
  const user = await getUserByTelegramId(telegramId);
  if (!user || !user.startedBot) {
    const tgUser = (ctx as any).callbackQuery?.from;
    const name = tgUser ? formatPlayerName(tgUser.username, tgUser.first_name) : "Pemain ini";

    await ctx.answerCbQuery(
      `❌ Kamu harus /start bot dulu di private chat sebelum bisa join!`,
      { show_alert: true }
    );

    await ctx.reply(
      `⚠️ *${name}* belum membuka private chat bot ini!\n\nKlik tombol di bawah untuk memulai bot, lalu kembali ke grup dan tekan ➕ Join lagi.`,
      {
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [
            [{ text: "🤖 Buka & Start Bot", url: `https://t.me/${BOT_USERNAME}?start=room_${roomId}` }],
          ],
        },
      }
    ).catch(() => {});
    return;
  }

  const result = await joinRoom(roomId, telegramId);
  if (!result.success) {
    await ctx.answerCbQuery(`❌ ${result.reason}`, { show_alert: true });
    return;
  }

  const players = await getRoomPlayers(roomId);
  const room = await getRoomById(roomId);
  if (!room) return;

  const playerList = players.map((p, i) => `${i + 1}. ${formatPlayerName(p.username, p.firstName)}`).join("\n");
  await ctx.editMessageText(
    `🎴 *Poker Room #${roomId}*\n\nHost: ${formatPlayerName(players[0].username, players[0].firstName)}\nPemain: ${players.length}/4\n\n${playerList}\n\nTunggu host untuk Start Game!`,
    {
      parse_mode: "Markdown",
      reply_markup: roomWaitingKeyboard(roomId, BOT_USERNAME, room.groupId),
    }
  ).catch(() => {});
}

async function handleStartGame(ctx: BotContext, roomId: number, telegramId: number) {
  const room = await getRoomById(roomId);
  if (!room) return ctx.answerCbQuery("❌ Room tidak ditemukan", { show_alert: true });

  const host = await getUserByTelegramId(telegramId);
  if (!host || host.id !== room.hostId) {
    return ctx.answerCbQuery("❌ Hanya host yang bisa mulai game!", { show_alert: true });
  }

  const players = await getRoomPlayers(roomId);
  if (players.length < 2) {
    return ctx.answerCbQuery("❌ Minimal 2 pemain untuk memulai!", { show_alert: true });
  }

  const notStarted = players.filter((p) => !p.startedBot);
  if (notStarted.length > 0) {
    const names = notStarted.map((p) => formatPlayerName(p.username, p.firstName)).join(", ");
    await ctx.editMessageText(
      `❌ Pemain berikut belum membuka private chat bot:\n${names}\n\nMinta mereka klik tombol di bawah dulu!`,
      {
        parse_mode: "Markdown",
        reply_markup: checkPrivateChatKeyboard(BOT_USERNAME, roomId),
      }
    ).catch(() => {});
    return;
  }

  const result = await startGame(roomId);
  if (!result.success) {
    if (result.reason === "notStarted" && result.notStarted) {
      const names = result.notStarted.map((p: any) => formatPlayerName(p.username, p.firstName)).join(", ");
      await ctx.editMessageText(
        `❌ Pemain berikut belum buka private chat:\n${names}`,
        {
          parse_mode: "Markdown",
          reply_markup: checkPrivateChatKeyboard(BOT_USERNAME, roomId),
        }
      ).catch(() => {});
    } else {
      await ctx.answerCbQuery(`❌ ${result.reason}`, { show_alert: true });
    }
    return;
  }

  const updatedPlayers = await getRoomPlayers(roomId);
  const firstIdx = (result as any).firstTurnIndex ?? 0;
  const currentPlayer = updatedPlayers[firstIdx] ?? updatedPlayers[0];
  const reshuffled = (result as any).reshuffled === true;

  const playerOrder = updatedPlayers
    .map((p, i) => `${i + 1}. ${formatPlayerName(p.username, p.firstName)}`)
    .join("\n");

  const reshuffleNote = reshuffled ? `\n\n🔀 _Deck dikocok ulang karena ada pemain dengan 4 kartu 2!_` : "";

  await ctx.editMessageText(
    `🎴 *Game Dimulai!*\n\n${playerOrder}\n\n🎯 Giliran pertama: *${formatPlayerName(currentPlayer.username, currentPlayer.firstName)}* _(punya 3♦)_\n\nSemua pemain sudah mendapat kartu di private chat!${reshuffleNote}`,
    {
      parse_mode: "Markdown",
      reply_markup: gameStartedKeyboard(BOT_USERNAME, roomId),
    }
  ).catch(() => {});

  for (const player of updatedPlayers) {
    const hand = await getPlayerHand(roomId, player.userId);
    const isMyTurn = player.userId === currentPlayer.userId;
    const keyboard = buildHandKeyboard(hand, [], roomId, room.groupId, isMyTurn);

    await ctx.telegram
      .sendMessage(
        player.telegramId,
        `🎴 *Game dimulai!* Room #${roomId}\n\n🃏 *Kartu kamu:*\n${formatHand(hand)}\n\n${isMyTurn ? "🎯 *Sekarang giliran KAMU!* Pilih kartu lalu tekan Mainkan." : `⏳ Tunggu giliran kamu. Sekarang giliran ${formatPlayerName(currentPlayer.username, currentPlayer.firstName)}.`}`,
        { parse_mode: "Markdown", reply_markup: keyboard }
      )
      .catch(() => {});
  }
}

async function handleCancel(ctx: BotContext, roomId: number, telegramId: number) {
  const room = await getRoomById(roomId);
  if (!room) return;

  const host = await getUserByTelegramId(telegramId);
  if (!host || host.id !== room.hostId) {
    return ctx.answerCbQuery("❌ Hanya host yang bisa membatalkan!", { show_alert: true });
  }

  await cancelRoom(roomId);
  await ctx.editMessageText(`❌ *Room #${roomId} dibatalkan.*`, { parse_mode: "Markdown" }).catch(() => {});
}

async function handleStatus(ctx: BotContext, roomId: number) {
  const room = await getRoomById(roomId);
  if (!room) return ctx.answerCbQuery("❌ Room tidak ditemukan", { show_alert: true });

  const players = await getRoomPlayers(roomId);
  const current = players[room.currentTurnIndex];

  let msg = `📊 *Status Room #${roomId}*\n\n`;
  msg += `Status: ${room.status === "started" ? "🟢 Sedang Bermain" : room.status === "waiting" ? "🟡 Menunggu" : "🔴 Selesai"}\n\n`;
  msg += `*Pemain:*\n`;
  for (const p of players) {
    const isPlaying = room.status === "started" && current?.userId === p.userId;
    msg += `${isPlaying ? "🎯 " : "   "}${formatPlayerName(p.username, p.firstName)} - ${p.remainingCards} kartu\n`;
  }

  if (room.lastPlayedCards) {
    const lastCards = room.lastPlayedCards as string[];
    msg += `\nMeja: ${lastCards.map((c) => `\`${c}\``).join(" ")} _(${comboTypeLabel(room.lastPlayedCombo as ComboType)})_`;
  }

  await ctx.answerCbQuery();
  await ctx.reply(msg, { parse_mode: "Markdown" }).catch(() => {});
}

async function handleCheckStart(ctx: BotContext, roomId: number, telegramId: number) {
  const players = await getRoomPlayers(roomId);
  const notStarted = players.filter((p) => !p.startedBot);

  if (notStarted.length === 0) {
    const room = await getRoomById(roomId);
    await ctx.editMessageText(
      `✅ Semua pemain sudah membuka bot!\nHost bisa tekan 🚀 Start Game.`,
      {
        reply_markup: roomWaitingKeyboard(roomId, BOT_USERNAME, room?.groupId ?? 0),
      }
    ).catch(() => {});
  } else {
    const names = notStarted.map((p) => formatPlayerName(p.username, p.firstName)).join(", ");
    await ctx.answerCbQuery(`❌ Belum buka bot: ${names}`, { show_alert: true });
  }
}

async function handleCardSelect(ctx: BotContext, roomId: number, telegramId: number, cardCode: string) {
  if (ctx.chat?.type !== "private") return;

  const room = await getRoomById(roomId);
  if (!room || room.status !== "started") {
    return ctx.answerCbQuery("❌ Game tidak aktif", { show_alert: true });
  }

  const user = await getUserByTelegramId(telegramId);
  if (!user) return;

  const players = await getRoomPlayers(roomId);
  const currentPlayer = players[room.currentTurnIndex];
  const isMyTurn = currentPlayer?.userId === user.id;

  const hand = await getPlayerHand(roomId, user.id);
  const handCodes = hand.map((c) => c.code);
  if (!handCodes.includes(cardCode)) {
    return ctx.answerCbQuery("❌ Kartu tidak ada di tanganmu", { show_alert: true });
  }

  const key = selKey(telegramId, roomId);
  const selected = cardSelection.get(key) ?? [];

  const idx = selected.indexOf(cardCode);
  if (idx >= 0) {
    selected.splice(idx, 1);
  } else {
    selected.push(cardCode);
  }
  cardSelection.set(key, selected);

  const combo = selected.length > 0 ? detectCombo(selected) : null;
  const comboLabel = combo?.valid ? `✅ ${comboTypeLabel(combo.type)}` : selected.length > 0 ? "❌ Kombinasi tidak valid" : "";

  const keyboard = buildHandKeyboard(hand, selected, roomId, room.groupId, isMyTurn);

  let infoText = `🃏 *Kartu kamu* (${hand.length} kartu)\n${formatHand(hand)}\n\n`;
  if (selected.length > 0) {
    infoText += `🎯 Dipilih: ${selected.map((c) => `\`${c}\``).join(" ")}\n${comboLabel}`;
  }
  if (isMyTurn) {
    const lastCards = room.lastPlayedCards as string[] | null;
    if (lastCards && lastCards.length > 0) {
      infoText += `\n\nMeja: ${lastCards.map((c) => `\`${c}\``).join(" ")} _(${comboTypeLabel(room.lastPlayedCombo as ComboType)})_`;
    } else {
      infoText += `\n\nMeja: _Kosong - ronde baru_`;
    }
  }

  await ctx.editMessageText(infoText, {
    parse_mode: "Markdown",
    reply_markup: keyboard,
  }).catch(() => {});
}

async function handleCardReset(ctx: BotContext, roomId: number, telegramId: number) {
  const key = selKey(telegramId, roomId);
  cardSelection.set(key, []);

  const room = await getRoomById(roomId);
  if (!room) return;

  const user = await getUserByTelegramId(telegramId);
  if (!user) return;

  const hand = await getPlayerHand(roomId, user.id);
  const players = await getRoomPlayers(roomId);
  const currentPlayer = players[room.currentTurnIndex];
  const isMyTurn = currentPlayer?.userId === user.id;

  const keyboard = buildHandKeyboard(hand, [], roomId, room.groupId, isMyTurn);
  await ctx.editMessageText(
    `🃏 *Kartu kamu* (${hand.length} kartu)\n${formatHand(hand)}`,
    { parse_mode: "Markdown", reply_markup: keyboard }
  ).catch(() => {});
}

async function handlePlayCards(ctx: BotContext, roomId: number, telegramId: number) {
  const key = selKey(telegramId, roomId);
  const selected = cardSelection.get(key) ?? [];

  if (selected.length === 0) {
    return ctx.answerCbQuery("❌ Pilih kartu dulu!", { show_alert: true });
  }

  const result = await playCards(roomId, telegramId, selected);
  if (!result.success) {
    await ctx.answerCbQuery(`❌ ${result.reason}`, { show_alert: true }).catch(() => {});

    const errUser = await getUserByTelegramId(telegramId);
    const errRoom = await getRoomById(roomId);
    if (errUser && errRoom) {
      const errHand = await getPlayerHand(roomId, errUser.id);
      const errCombo = detectCombo(selected);
      const errKeyboard = buildHandKeyboard(errHand, selected, roomId, errRoom.groupId, true);
      const lastCards = errRoom.lastPlayedCards as string[] | null;

      let errMsg = `🃏 *Kartu kamu* (${errHand.length} kartu)\n${formatHand(errHand)}\n\n`;
      if (selected.length > 0) {
        errMsg += `🎯 Dipilih: ${selected.map((c) => `\`${c}\``).join(" ")}\n`;
        errMsg += `Tipe: ${comboTypeLabel(errCombo.type)}\n\n`;
      }
      errMsg += `❌ *${result.reason}*`;
      if (lastCards && lastCards.length > 0) {
        errMsg += `\n\n📋 Meja: ${lastCards.map((c) => `\`${c}\``).join(" ")} _(${comboTypeLabel(errRoom.lastPlayedCombo as ComboType)})_`;
      }
      await ctx.editMessageText(errMsg, { parse_mode: "Markdown", reply_markup: errKeyboard }).catch(() => {});
    }
    return;
  }

  cardSelection.set(key, []);

  const room = await getRoomById(roomId);
  const user = await getUserByTelegramId(telegramId);
  if (!room || !user) return;

  const combo = detectCombo(selected);
  const comboLabel = comboTypeLabel(combo.type);
  const playerName = formatPlayerName(user.username, user.firstName);
  const cardStr = selected.map((c) => `\`${c}\``).join(" ");

  if (result.bomb) {
    const winMsg =
      `💣 *BOMB dimainkan oleh ${playerName}!*\n\n` +
      `Kombinasi: ${cardStr}\n` +
      `🏆 *Permainan berakhir, ${playerName} langsung MENANG!*`;

    await ctx.telegram.sendMessage(room.groupId, winMsg, { parse_mode: "Markdown" }).catch(() => {});

    const allPlayers = await getRoomPlayers(roomId);
    for (const p of allPlayers) {
      await ctx.telegram.sendMessage(p.telegramId, winMsg, { parse_mode: "Markdown" }).catch(() => {});
    }
    await ctx.editMessageText(
      `💣 BOMB! ${cardStr}\n\n🏆 *KAMU MENANG seketika!*`,
      { parse_mode: "Markdown" }
    ).catch(() => {});
    return;
  }

  if (result.cardEmpty) {
    const groupLink = `https://t.me/c/${String(room.groupId).startsWith("-100") ? String(room.groupId).slice(4) : String(room.groupId).replace("-", "")}`;
    const winMsg =
      `🎉 *${playerName} memainkan:*\n` +
      `${cardStr}\nTipe: *${comboLabel}*\n\n` +
      `🏆 *${playerName} MENANG!*\nSemua kartunya sudah habis!`;

    await ctx.telegram.sendMessage(room.groupId, winMsg, { parse_mode: "Markdown" }).catch(() => {});

    const allPlayers = await getRoomPlayers(roomId);
    for (const p of allPlayers) {
      const isWinner = p.userId === user.id;
      await ctx.telegram
        .sendMessage(
          p.telegramId,
          isWinner
            ? `🏆 *KAMU MENANG!*\nSemua kartumu sudah habis!\n\n_Game selesai._`
            : `🏆 *${playerName} menang!*\nSemua kartunya habis.\n\n_Game selesai._`,
          {
            parse_mode: "Markdown",
            reply_markup: { inline_keyboard: [[{ text: "👥 Kembali ke Grup", url: groupLink }]] },
          }
        )
        .catch(() => {});
    }
    await ctx.editMessageText(
      `✅ Kartu terakhir dimainkan!\n\n🏆 *KAMU MENANG!*`,
      { parse_mode: "Markdown", reply_markup: { inline_keyboard: [[{ text: "👥 Kembali ke Grup", url: groupLink }]] } }
    ).catch(() => {});
    return;
  }

  const playMsg =
    `🃏 *${playerName} memainkan:*\n` +
    `${cardStr}\n` +
    `Tipe: *${comboLabel}*`;

  const updatedRoom = await getRoomById(roomId);
  const updatedPlayers = await getRoomPlayers(roomId);
  const nextPlayer = updatedPlayers[updatedRoom?.currentTurnIndex ?? 0];

  await ctx.telegram
    .sendMessage(
      room.groupId,
      playMsg + `\n\n🎯 Giliran: *${formatPlayerName(nextPlayer.username, nextPlayer.firstName)}*`,
      {
        parse_mode: "Markdown",
        reply_markup: gameTurnKeyboard(BOT_USERNAME, roomId),
      }
    )
    .catch(() => {});

  for (const p of updatedPlayers) {
    const isMyTurn = p.userId === nextPlayer.userId;
    const hand = await getPlayerHand(roomId, p.userId);
    const keyboard = buildHandKeyboard(hand, [], roomId, room.groupId, isMyTurn);

    const notif = `📣 ${playMsg}\n\n${isMyTurn ? "🎯 *Sekarang giliran KAMU!*" : `⏳ Menunggu ${formatPlayerName(nextPlayer.username, nextPlayer.firstName)}`}`;

    await ctx.telegram
      .sendMessage(p.telegramId, notif, { parse_mode: "Markdown", reply_markup: keyboard })
      .catch(() => {});
  }

  const myHand = await getPlayerHand(roomId, user.id);
  const keyboard = buildHandKeyboard(myHand, [], roomId, room.groupId, false);
  await ctx.editMessageText(
    `✅ Kartu dimainkan!\n\n🃏 *Sisa kartu kamu* (${myHand.length} kartu)\n${formatHand(myHand)}`,
    { parse_mode: "Markdown", reply_markup: keyboard }
  ).catch(() => {});
}

async function handlePassTurn(ctx: BotContext, roomId: number, telegramId: number) {
  const result = await passTurn(roomId, telegramId);
  if (!result.success) {
    return ctx.answerCbQuery(`❌ ${result.reason}`, { show_alert: true });
  }

  const room = await getRoomById(roomId);
  const user = await getUserByTelegramId(telegramId);
  if (!room || !user) return;

  const players = await getRoomPlayers(roomId);
  const playerName = formatPlayerName(user.username, user.firstName);

  const passMsg = result.roundReset
    ? `⏭️ *${playerName} pass.*\n\n🔄 Semua pemain lain pass! Ronde baru dimulai.\n🎯 Giliran: *${formatPlayerName(players[room.currentTurnIndex].username, players[room.currentTurnIndex].firstName)}*`
    : `⏭️ *${playerName} pass.*\n\n🎯 Giliran: *${formatPlayerName(players[room.currentTurnIndex].username, players[room.currentTurnIndex].firstName)}*`;

  await ctx.telegram
    .sendMessage(room.groupId, passMsg, {
      parse_mode: "Markdown",
      reply_markup: gameTurnKeyboard(BOT_USERNAME, roomId),
    })
    .catch(() => {});

  const updatedRoom = await getRoomById(roomId);
  const nextPlayer = players[updatedRoom?.currentTurnIndex ?? 0];

  for (const p of players) {
    const isMyTurn = p.userId === nextPlayer.userId;
    const hand = await getPlayerHand(roomId, p.userId);
    const keyboard = buildHandKeyboard(hand, [], roomId, room.groupId, isMyTurn);

    await ctx.telegram
      .sendMessage(p.telegramId, passMsg + `\n\n${isMyTurn ? "🎯 *Sekarang giliran KAMU!*" : ""}`, {
        parse_mode: "Markdown",
        reply_markup: keyboard,
      })
      .catch(() => {});
  }

  const myHand = await getPlayerHand(roomId, user.id);
  const keyboard = buildHandKeyboard(myHand, [], roomId, room.groupId, false);
  await ctx.editMessageText(
    `⏭️ Kamu pass.\n\n🃏 *Kartu kamu* (${myHand.length} kartu)\n${formatHand(myHand)}`,
    { parse_mode: "Markdown", reply_markup: keyboard }
  ).catch(() => {});
}

async function handleMenuMyHand(ctx: BotContext, telegramId: number) {
  const user = await getUserByTelegramId(telegramId);
  if (!user) return;

  const { db } = await import("@workspace/db");
  const { roomPlayersTable, roomsTable } = await import("@workspace/db");
  const { eq, and, inArray } = await import("drizzle-orm");

  const activeRooms = await db
    .select()
    .from(roomPlayersTable)
    .innerJoin(roomsTable, eq(roomPlayersTable.roomId, roomsTable.id))
    .where(
      and(
        eq(roomPlayersTable.userId, user.id),
        inArray(roomsTable.status, ["started"])
      )
    )
    .limit(1);

  if (activeRooms.length === 0) {
    await ctx.editMessageText(
      `🃏 *Kartu Saya*\n\nKamu tidak sedang bermain di room mana pun.\nBuat atau join room di grup dulu!`,
      { parse_mode: "Markdown", reply_markup: mainMenuKeyboard() }
    ).catch(() => {});
    return;
  }

  const roomPlayer = activeRooms[0].room_players;
  const room = activeRooms[0].rooms;
  const hand = await getPlayerHand(room.id, user.id);
  const players = await getRoomPlayers(room.id);
  const currentPlayer = players[room.currentTurnIndex];
  const isMyTurn = currentPlayer?.userId === user.id;
  const keyboard = buildHandKeyboard(hand, [], room.id, room.groupId, isMyTurn);

  await ctx.editMessageText(
    `🃏 *Kartu Kamu* - Room #${room.id}\n\n${formatHand(hand)}\n\n${isMyTurn ? "🎯 *Sekarang giliran kamu!*" : "⏳ Tunggu giliran kamu"}`,
    { parse_mode: "Markdown", reply_markup: keyboard }
  ).catch(async () => {
    await ctx.reply(
      `🃏 *Kartu Kamu* - Room #${room.id}\n\n${formatHand(hand)}\n\n${isMyTurn ? "🎯 *Sekarang giliran kamu!*" : "⏳ Tunggu giliran kamu"}`,
      { parse_mode: "Markdown", reply_markup: keyboard }
    );
  });
}

async function handleMenuMyRoom(ctx: BotContext, telegramId: number) {
  const user = await getUserByTelegramId(telegramId);
  if (!user) return;

  const { db } = await import("@workspace/db");
  const { roomPlayersTable, roomsTable } = await import("@workspace/db");
  const { eq, and, inArray } = await import("drizzle-orm");

  const activeRooms = await db
    .select()
    .from(roomPlayersTable)
    .innerJoin(roomsTable, eq(roomPlayersTable.roomId, roomsTable.id))
    .where(
      and(
        eq(roomPlayersTable.userId, user.id),
        inArray(roomsTable.status, ["waiting", "started"])
      )
    )
    .limit(1);

  if (activeRooms.length === 0) {
    await ctx.editMessageText(
      `🎮 *Room Saya*\n\nKamu tidak sedang berada di room mana pun.`,
      { parse_mode: "Markdown", reply_markup: mainMenuKeyboard() }
    ).catch(() => {});
    return;
  }

  const room = activeRooms[0].rooms;
  const players = await getRoomPlayers(room.id);
  const playerList = players.map((p, i) => `${i + 1}. ${formatPlayerName(p.username, p.firstName)} (${p.remainingCards} kartu)`).join("\n");

  await ctx.editMessageText(
    `🎮 *Room #${room.id}*\n\nGrup: ${room.groupTitle}\nStatus: ${room.status === "started" ? "🟢 Sedang Bermain" : "🟡 Menunggu"}\n\n*Pemain:*\n${playerList}`,
    { parse_mode: "Markdown", reply_markup: mainMenuKeyboard() }
  ).catch(() => {});
}

async function handleHowToPlay(ctx: BotContext) {
  const help =
    `📖 *Cara Main Poker Bot Indonesia*\n\n` +
    `1️⃣ Ketik \`/start\` di private chat bot\n` +
    `2️⃣ Di grup, ketik \`/poker\` untuk buat room\n` +
    `3️⃣ Teman join lewat tombol ➕ Join\n` +
    `4️⃣ Host tekan 🚀 Start Game\n` +
    `5️⃣ Buka bot untuk melihat kartu & main\n\n` +
    `*Kombinasi Kartu:*\n` +
    `🃏 Single - 1 kartu\n` +
    `🃏🃏 Pair - 2 kartu angka sama\n` +
    `🃏🃏🃏 Triple - 3 kartu angka sama\n` +
    `🃏x5 Full House - Triple + Pair (5 kartu)\n` +
    `🃏x5 Straight Pair - 3 berurutan suit sama + Pair (5 kartu)\n` +
    `💣 BOMB Four of a Kind - 4 kartu angka sama\n` +
    `💣 BOMB Straight Flush - 5+ berurutan suit sama\n\n` +
    `*Aturan Suit:* ♣ < ♦ < ♥ < ♠\n\n` +
    `💣 BOMB = Menang seketika!\n\n` +
    `*Cara Pass:*\nKlik ⏭️ Pass jika tidak bisa/ingin melawan`;

  await ctx.editMessageText(help, { parse_mode: "Markdown", reply_markup: mainMenuKeyboard() }).catch(() => {});
}

async function handleLeaderboard(ctx: BotContext) {
  const { db } = await import("@workspace/db");
  const { userStatsTable, usersTable } = await import("@workspace/db");
  const { eq, desc } = await import("drizzle-orm");

  const top = await db
    .select({
      wins: userStatsTable.wins,
      gamesPlayed: userStatsTable.gamesPlayed,
      bombWins: userStatsTable.bombWins,
      username: usersTable.username,
      firstName: usersTable.firstName,
    })
    .from(userStatsTable)
    .innerJoin(usersTable, eq(userStatsTable.userId, usersTable.id))
    .orderBy(desc(userStatsTable.wins))
    .limit(10);

  if (top.length === 0) {
    await ctx.editMessageText("🏆 *Leaderboard*\n\nBelum ada data.", {
      parse_mode: "Markdown",
      reply_markup: mainMenuKeyboard(),
    }).catch(() => {});
    return;
  }

  const medals = ["🥇", "🥈", "🥉"];
  const rows = top.map((u, i) => {
    const medal = medals[i] ?? `${i + 1}.`;
    return `${medal} ${formatPlayerName(u.username, u.firstName)} - ${u.wins} menang (${u.gamesPlayed} game)`;
  });

  await ctx.editMessageText(
    `🏆 *Leaderboard Top 10*\n\n${rows.join("\n")}`,
    { parse_mode: "Markdown", reply_markup: mainMenuKeyboard() }
  ).catch(() => {});
}

async function handleOwnerBroadcast(ctx: BotContext, telegramId: number) {
  if (telegramId !== getOwnerId()) return ctx.answerCbQuery("❌ Bukan owner!", { show_alert: true });

  pendingBroadcast.set(telegramId, true);
  await ctx.editMessageText(
    `📢 *Broadcast*\n\nKetik pesan yang ingin di-broadcast ke semua user & grup.\nPesan akan dikirim ke semua private chat yang aktif.\n\n_Ketik pesan sekarang..._`,
    { parse_mode: "Markdown", reply_markup: ownerMenuKeyboard() }
  ).catch(() => {});
}

async function handleOwnerStats(ctx: BotContext, telegramId: number) {
  if (telegramId !== getOwnerId()) return;
  const stats = await getBotStats();
  await ctx.editMessageText(
    `📊 *Statistik Bot*\n\n` +
    `👥 Grup Aktif: ${stats.activeGroups}\n` +
    `👤 User Aktif (sudah /start): ${stats.startedUsers}\n` +
    `📋 Total User: ${stats.totalUsers}\n` +
    `🎮 Game Selesai: ${stats.finishedGames}`,
    { parse_mode: "Markdown", reply_markup: ownerMenuKeyboard() }
  ).catch(() => {});
}

async function handleOwnerGroups(ctx: BotContext, telegramId: number) {
  if (telegramId !== getOwnerId()) return;
  const groups = await getAllGroups();

  if (groups.length === 0) {
    await ctx.editMessageText("👥 *Daftar Grup*\n\nBot belum bergabung ke grup mana pun.", {
      parse_mode: "Markdown",
      reply_markup: ownerMenuKeyboard(),
    }).catch(() => {});
    return;
  }

  const list = groups.map((g, i) => `${i + 1}. ${g.groupTitle ?? "Tanpa Nama"} (ID: \`${g.groupId}\`)`).join("\n");
  await ctx.editMessageText(
    `👥 *Daftar Grup Bot* (${groups.length} grup)\n\n${list}`,
    { parse_mode: "Markdown", reply_markup: ownerMenuKeyboard() }
  ).catch(() => {});
}

async function handleOwnerPrivates(ctx: BotContext, telegramId: number) {
  if (telegramId !== getOwnerId()) return;
  const privates = await getAllPrivateChats();

  if (privates.length === 0) {
    await ctx.editMessageText("💬 *Daftar Private Chat*\n\nBelum ada user yang /start bot.", {
      parse_mode: "Markdown",
      reply_markup: ownerMenuKeyboard(),
    }).catch(() => {});
    return;
  }

  const list = privates
    .slice(0, 50)
    .map((u, i) => `${i + 1}. ${u.firstName ?? "?"} ${u.username ? "@" + u.username : ""} (\`${u.userId}\`)`)
    .join("\n");

  await ctx.editMessageText(
    `💬 *Daftar Private Chat* (${privates.length} user)\n\n${list}`,
    { parse_mode: "Markdown", reply_markup: ownerMenuKeyboard() }
  ).catch(() => {});
}

async function handleToggleCards(ctx: BotContext, roomId: number, telegramId: number) {
  const result = await toggleRoomFixedCardCount(roomId, telegramId);
  if (!result.success) {
    await ctx.answerCbQuery(`❌ ${result.reason}`, { show_alert: true }).catch(() => {});
    return;
  }

  const room = await getRoomById(roomId);
  const players = await getRoomPlayers(roomId);
  const host = players[0];

  const fixedCardCount = result.fixedCardCount ?? false;
  const cardInfo = fixedCardCount
    ? `TETAP (2P=26/26 | 3P=18/17/17 | 4P=13/orang)`
    : `RATA (13/orang)`;

  await ctx.editMessageText(
    `🎴 *Poker Room*\n\n` +
    `Host: ${formatPlayerName(host?.username, host?.firstName)}\n` +
    `Pemain: ${players.length}/4\n\n` +
    `Tekan ➕ Join untuk bergabung.\nHost bisa tekan 🚀 Start jika sudah siap.\n\n` +
    `🃏 *Jumlah Kartu:* ${cardInfo}\n_Host bisa ubah via tombol di bawah._`,
    {
      parse_mode: "Markdown",
      reply_markup: roomWaitingKeyboard(roomId, BOT_USERNAME, room?.groupId ?? 0, fixedCardCount),
    }
  ).catch(() => {});
}

async function handleOwnerPromosi(ctx: BotContext, telegramId: number) {
  if (telegramId !== getOwnerId()) {
    await ctx.answerCbQuery("❌ Bukan owner!", { show_alert: true }).catch(() => {});
    return;
  }

  const ownerUsername = BOT_USERNAME;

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
    `1. Klik bot: @${ownerUsername}\n` +
    `2. Ketik /start\n` +
    `3. Invite bot ke grupmu\n` +
    `4. Ketik /poker di grup\n\n` +
    `Ajak temanmu dan buktikan siapa yang paling jago! 🎯\n\n` +
    `🤖 Bot: @${ownerUsername}`;

  const groups = await getAllGroups();
  const privates = await getAllPrivateChats();

  await ctx.editMessageText(
    `📣 *Mengirim promosi...*\n\n` +
    `Target: ${privates.length} user + ${groups.length} grup\n\n` +
    `_Mohon tunggu..._`,
    { parse_mode: "Markdown", reply_markup: ownerMenuKeyboard() }
  ).catch(() => {});

  const { bot } = await import("../bot.js");
  let sentPrivate = 0, failPrivate = 0, sentGroup = 0, failGroup = 0;

  for (const pc of privates) {
    try {
      await bot.telegram.sendMessage(pc.userId, promoText, { parse_mode: "Markdown" });
      sentPrivate++;
    } catch { failPrivate++; }
    await new Promise((r) => setTimeout(r, 60));
  }

  for (const g of groups) {
    try {
      await bot.telegram.sendMessage(g.groupId, promoText, { parse_mode: "Markdown" });
      sentGroup++;
    } catch { failGroup++; }
    await new Promise((r) => setTimeout(r, 60));
  }

  await ctx.reply(
    `✅ *Promosi Selesai Dikirim!*\n\n` +
    `💬 Private Chat: ${sentPrivate} berhasil, ${failPrivate} gagal\n` +
    `👥 Grup: ${sentGroup} berhasil, ${failGroup} gagal\n` +
    `📊 Total: ${sentPrivate + sentGroup}/${privates.length + groups.length}`,
    { parse_mode: "Markdown", reply_markup: ownerMenuKeyboard() }
  ).catch(() => {});
}

async function handleOwnerTournament(ctx: BotContext, telegramId: number) {
  if (telegramId !== getOwnerId()) {
    await ctx.answerCbQuery("❌ Bukan owner!", { show_alert: true }).catch(() => {});
    return;
  }

  const active = await getActiveTournament();

  await ctx.editMessageText(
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
  ).catch(() => {});
}

async function handleTournamentStart(ctx: BotContext, telegramId: number) {
  if (telegramId !== getOwnerId()) {
    await ctx.answerCbQuery("❌ Bukan owner!", { show_alert: true }).catch(() => {});
    return;
  }

  const result = await startTournament(telegramId);
  if (!result.success) {
    await ctx.answerCbQuery(`❌ ${result.reason}`, { show_alert: true }).catch(() => {});
    return;
  }

  await ctx.editMessageText(
    `🏆 *Tournament Dimulai!*\n\n` +
    `Judul: *${result.tournament?.title}*\n\n` +
    `Setiap kemenangan game akan dihitung untuk tournament!\n` +
    `Pemenang tournament akan mendapat gelar spesial 🎖️`,
    {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [
          [{ text: "🛑 Akhiri Tournament", callback_data: "tournament_end" }],
          [{ text: "🔙 Kembali", callback_data: "owner_menu" }],
        ],
      },
    }
  ).catch(() => {});

  const groups = await getAllGroups();
  const { bot } = await import("../bot.js");
  for (const g of groups) {
    try {
      await bot.telegram.sendMessage(
        g.groupId,
        `🏆 *TOURNAMENT POKER DIMULAI!* 🏆\n\n` +
        `Judul: *${result.tournament?.title}*\n\n` +
        `Setiap kemenangan game akan dihitung!\n` +
        `Pemenang tournament mendapat gelar eksklusif 🎖️\n\n` +
        `Mainkan /poker untuk mulai!`,
        { parse_mode: "Markdown" }
      );
    } catch { /* ignore */ }
  }
}

async function handleTournamentEnd(ctx: BotContext, telegramId: number) {
  if (telegramId !== getOwnerId()) {
    await ctx.answerCbQuery("❌ Bukan owner!", { show_alert: true }).catch(() => {});
    return;
  }

  const result = await endTournament();
  if (!result.success) {
    await ctx.answerCbQuery(`❌ ${result.reason}`, { show_alert: true }).catch(() => {});
    return;
  }

  const winners = result.winners ?? [];
  const winnerList = winners.length > 0
    ? winners.slice(0, 5).map((w, i) => `${i + 1}. ${formatPlayerName(w.username, w.firstName)} 🎖️ ${w.title || ""}`).join("\n")
    : "_Belum ada pemenang_";

  await ctx.editMessageText(
    `🏁 *Tournament Selesai!*\n\n` +
    `Judul: *${result.tournament?.title}*\n\n` +
    `*Pemenang Tournament:*\n${winnerList}`,
    {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [
          [{ text: "▶️ Mulai Tournament Baru", callback_data: "tournament_start" }],
          [{ text: "🔙 Kembali", callback_data: "owner_menu" }],
        ],
      },
    }
  ).catch(() => {});

  const groups = await getAllGroups();
  const { bot } = await import("../bot.js");
  for (const g of groups) {
    try {
      await bot.telegram.sendMessage(
        g.groupId,
        `🏁 *TOURNAMENT POKER SELESAI!* 🏁\n\n` +
        `*Pemenang Tournament:*\n${winnerList}\n\n` +
        `Selamat kepada para juara! 🎊`,
        { parse_mode: "Markdown" }
      );
    } catch { /* ignore */ }
  }
}

export function getPendingBroadcast(telegramId: number): boolean {
  return pendingBroadcast.get(telegramId) ?? false;
}

export function clearPendingBroadcast(telegramId: number) {
  pendingBroadcast.delete(telegramId);
}
