import { Telegraf, Context } from "telegraf";
import { message } from "telegraf/filters";
import { logger } from "../lib/logger";
import { dealCards, formatCards } from "./cards";
import * as dbService from "./db-service";

const OWNER_IDS = (process.env["BOT_OWNER_IDS"] ?? "").split(",").filter(Boolean);
const BOT_TOKEN = process.env["BOT_TOKEN"];

if (!BOT_TOKEN) {
  throw new Error("BOT_TOKEN environment variable is required");
}

const bot = new Telegraf(BOT_TOKEN);

function isOwner(userId: string): boolean {
  if (OWNER_IDS.length === 0) return false;
  return OWNER_IDS.includes(userId);
}

function getMedal(index: number): string {
  if (index === 0) return "🥇";
  if (index === 1) return "🥈";
  if (index === 2) return "🥉";
  return `${index + 1}.`;
}

function getTournamentTitle(wins: number): string {
  if (wins >= 50) return "🏆 Grandmaster Poker";
  if (wins >= 30) return "💎 Diamond Player";
  if (wins >= 20) return "🌟 Poker Legend";
  if (wins >= 10) return "⭐ Poker Master";
  if (wins >= 5) return "🔥 Rising Star";
  if (wins >= 1) return "🎯 Poker Champion";
  return "🃏 Rookie";
}

function getPromoText(ownerUsername: string): string {
  const promos = [
    `🎰 *POKER ONLINE TERBAIK!* 🎰\n\nBergabunglah dan rasakan sensasi bermain poker bersama ribuan pemain!\n\n🃏 Fitur Unggulan:\n✅ Sistem kartu adil & transparan\n✅ Leaderboard global\n✅ Tournament berhadiah gelar eksklusif\n✅ Komunitas aktif & seru\n\n👑 Owner: @${ownerUsername}\n\nKetik /poker untuk mulai bermain sekarang!`,

    `🎴 *JOIN KOMUNITAS POKER TERBESAR!* 🎴\n\nSudahkah kamu mencoba bermain poker online hari ini?\n\n🏆 Apa yang kami tawarkan:\n🃏 Permainan fair play 100%\n🏅 Sistem rank & gelar bergengsi\n🎯 Tournament mingguan\n💬 Chat & komunitas friendly\n\n👑 Hubungi owner: @${ownerUsername}\n\nDaftar sekarang, jadilah juara!`,

    `♠️♥️♦️♣️ *POKER CHAMPIONS COMMUNITY* ♣️♦️♥️♠️\n\nTantang pemain terbaik dan buktikan kemampuanmu!\n\n🌟 Kenapa bergabung?\n🎰 Game seru & menantang\n📊 Leaderboard fair & transparan\n🏆 Gelar eksklusif untuk juara tournament\n👥 Ribuan pemain aktif\n\n👑 Owner: @${ownerUsername}\n\nKlik /join sekarang!`,
  ];

  return promos[Math.floor(Math.random() * promos.length)]!;
}

bot.command("start", async (ctx) => {
  await ctx.reply(
    `👋 *Selamat datang di Bot Poker!*\n\nPerintah yang tersedia:\n\n` +
      `🃏 /poker - Mulai/kelola permainan poker\n` +
      `➕ /join - Bergabung ke permainan\n` +
      `🃏 /deal - Bagikan kartu (host)\n` +
      `🏆 /leaderboard - Lihat papan peringkat\n` +
      `🎯 /tournament - Info/kelola tournament\n` +
      `📢 /promosi - Promosi channel (owner)\n` +
      `❓ /help - Bantuan\n\n` +
      `Ketik /poker untuk memulai permainan!`,
    { parse_mode: "Markdown" },
  );
});

bot.command("help", async (ctx) => {
  await ctx.reply(
    `*Panduan Bermain Poker Bot* 🃏\n\n` +
      `1️⃣ Host ketik /poker untuk membuat game\n` +
      `2️⃣ Pemain ketik /join untuk bergabung\n` +
      `3️⃣ Host ketik /deal untuk membagikan kartu\n` +
      `4️⃣ *Distribusi kartu:*\n` +
      `   • 2 pemain: 26 kartu/orang\n` +
      `   • 3 pemain: 18-17-17 kartu\n` +
      `   • 4 pemain: 13 kartu/orang\n\n` +
      `*Perintah Host:*\n` +
      `/deal - Bagikan kartu ke semua pemain\n` +
      `/endgame - Akhiri permainan\n` +
      `/winner [username] - Tetapkan pemenang\n\n` +
      `*Perintah Owner:*\n` +
      `/promosi - Kirim pesan promosi\n` +
      `/tournament start/end - Kelola tournament`,
    { parse_mode: "Markdown" },
  );
});

bot.command("poker", async (ctx) => {
  const chatId = ctx.chat.id.toString();
  const userId = ctx.from.id.toString();
  const username = ctx.from.username ?? ctx.from.first_name;
  const firstName = ctx.from.first_name;

  const existingGame = await dbService.getActiveGame(chatId);
  if (existingGame) {
    const players = await dbService.getGamePlayers(existingGame.id);
    const hostTag =
      existingGame.hostUsername.startsWith("@")
        ? existingGame.hostUsername
        : `@${existingGame.hostUsername}`;

    return ctx.reply(
      `🃏 *Permainan Poker Aktif!*\n\n` +
        `👑 Host: ${hostTag}\n` +
        `👥 Pemain bergabung: ${players.length}\n` +
        `🃏 Distribusi kartu: ${existingGame.cardDistributionEnabled ? "✅ Aktif" : "❌ Nonaktif"}\n\n` +
        `Ketik /join untuk bergabung!\n` +
        `Host dapat ketik /deal untuk membagikan kartu.`,
      { parse_mode: "Markdown" },
    );
  }

  const game = await dbService.createGame(chatId, userId, username);
  await dbService.addPlayerToGame(game.id, userId, username, firstName);

  await ctx.reply(
    `🎰 *Permainan Poker Dimulai!*\n\n` +
      `👑 Host: @${username}\n` +
      `🃏 Distribusi kartu: ❌ Nonaktif\n\n` +
      `Pemain lain ketik /join untuk bergabung!\n` +
      `Host dapat:\n` +
      `• /deal - Aktifkan & bagikan kartu\n` +
      `• /endgame - Akhiri permainan`,
    { parse_mode: "Markdown" },
  );
});

bot.command("join", async (ctx) => {
  const chatId = ctx.chat.id.toString();
  const userId = ctx.from.id.toString();
  const username = ctx.from.username ?? ctx.from.first_name;
  const firstName = ctx.from.first_name;

  const game = await dbService.getActiveGame(chatId);
  if (!game) {
    return ctx.reply(
      `❌ Tidak ada permainan aktif saat ini.\n\nKetik /poker untuk membuat permainan baru!`,
    );
  }

  const players = await dbService.getGamePlayers(game.id);
  const alreadyJoined = players.find((p) => p.userId === userId);

  if (alreadyJoined) {
    return ctx.reply(`⚠️ Kamu sudah bergabung di permainan ini!`);
  }

  await dbService.addPlayerToGame(game.id, userId, username, firstName);
  const updatedPlayers = await dbService.getGamePlayers(game.id);

  const playerList = updatedPlayers
    .map((p, i) => `${i + 1}. @${p.username}`)
    .join("\n");

  await ctx.reply(
    `✅ *@${username} bergabung!*\n\n` +
      `👥 Pemain (${updatedPlayers.length}):\n${playerList}\n\n` +
      `Host dapat ketik /deal untuk membagikan kartu.`,
    { parse_mode: "Markdown" },
  );
});

bot.command("deal", async (ctx) => {
  const chatId = ctx.chat.id.toString();
  const userId = ctx.from.id.toString();

  const game = await dbService.getActiveGame(chatId);
  if (!game) {
    return ctx.reply(`❌ Tidak ada permainan aktif saat ini.`);
  }

  if (game.hostId !== userId) {
    return ctx.reply(`⛔ Hanya host yang bisa membagikan kartu!`);
  }

  const players = await dbService.getGamePlayers(game.id);

  if (players.length < 2) {
    return ctx.reply(
      `⚠️ Minimal 2 pemain diperlukan untuk membagikan kartu!\n\nSaat ini: ${players.length} pemain.`,
    );
  }

  if (players.length > 4) {
    return ctx.reply(
      `⚠️ Maksimal 4 pemain dalam satu permainan!\n\nSaat ini: ${players.length} pemain.`,
    );
  }

  await dbService.updateGameCardDistribution(game.id, true);
  const { playerCards, distribution } = dealCards(players.length);

  for (let i = 0; i < players.length; i++) {
    const player = players[i]!;
    const cards = playerCards[i]!;
    await dbService.setPlayerCards(player.id, cards);
  }

  let distText = "";
  if (players.length === 2) distText = "26 kartu per pemain";
  else if (players.length === 3) distText = "18-17-17 kartu";
  else if (players.length === 4) distText = "13 kartu per pemain";

  await ctx.reply(
    `🃏 *Kartu Telah Dibagikan!*\n\n` +
      `👥 Pemain: ${players.length}\n` +
      `📊 Distribusi: ${distText}\n\n` +
      `Kartu setiap pemain dikirim via pesan pribadi!`,
    { parse_mode: "Markdown" },
  );

  for (let i = 0; i < players.length; i++) {
    const player = players[i]!;
    const cards = playerCards[i]!;
    try {
      await ctx.telegram.sendMessage(
        parseInt(player.userId),
        `🃏 *Kartu Kamu di Permainan Poker!*\n\n` +
          `👥 Jumlah pemain: ${players.length}\n` +
          `📊 Jumlah kartumu: ${cards.length}\n\n` +
          `🃏 Kartu:\n${formatCards(cards)}\n\n` +
          `Semoga beruntung! 🍀`,
        { parse_mode: "Markdown" },
      );
    } catch {
      await ctx.reply(
        `⚠️ Tidak bisa mengirim kartu ke @${player.username} via DM. Pastikan mereka sudah start bot terlebih dahulu.`,
      );
    }
  }
});

bot.command("showcard", async (ctx) => {
  const chatId = ctx.chat.id.toString();
  const userId = ctx.from.id.toString();

  const game = await dbService.getActiveGame(chatId);
  if (!game) {
    return ctx.reply(`❌ Tidak ada permainan aktif saat ini.`);
  }

  const players = await dbService.getGamePlayers(game.id);
  const me = players.find((p) => p.userId === userId);

  if (!me) {
    return ctx.reply(`❌ Kamu tidak terdaftar di permainan ini!`);
  }

  const cards: string[] = JSON.parse(me.cards);
  if (cards.length === 0) {
    return ctx.reply(`⚠️ Kartu belum dibagikan. Tunggu host membagikan kartu.`);
  }

  try {
    await ctx.telegram.sendMessage(
      parseInt(userId),
      `🃏 *Kartumu:*\n\n${formatCards(cards)}\n\nJumlah: ${cards.length} kartu`,
      { parse_mode: "Markdown" },
    );
    await ctx.reply(`✅ Kartu telah dikirim ke DM kamu!`);
  } catch {
    await ctx.reply(
      `🃏 *Kartumu (${cards.length} kartu):*\n\n${formatCards(cards)}`,
      { parse_mode: "Markdown" },
    );
  }
});

bot.command("winner", async (ctx) => {
  const chatId = ctx.chat.id.toString();
  const userId = ctx.from.id.toString();

  const game = await dbService.getActiveGame(chatId);
  if (!game) {
    return ctx.reply(`❌ Tidak ada permainan aktif saat ini.`);
  }

  if (game.hostId !== userId) {
    return ctx.reply(`⛔ Hanya host yang bisa menetapkan pemenang!`);
  }

  const args = ctx.message.text.split(" ").slice(1);
  if (args.length === 0) {
    return ctx.reply(
      `⚠️ Penggunaan: /winner @username\n\nContoh: /winner @john`,
    );
  }

  const winnerUsername = args[0]!.replace("@", "");
  const players = await dbService.getGamePlayers(game.id);
  const winner = players.find(
    (p) => p.username.toLowerCase() === winnerUsername.toLowerCase(),
  );

  if (!winner) {
    return ctx.reply(
      `❌ Pemain @${winnerUsername} tidak ada di permainan ini!`,
    );
  }

  await dbService.setPlayerWon(winner.id, true);

  for (const player of players) {
    await dbService.updateLeaderboardWin(
      player.userId,
      player.username,
      player.firstName,
      player.userId === winner.userId,
    );
  }

  const activeTournament = await dbService.getActiveTournament(chatId);
  if (activeTournament) {
    await dbService.addTournamentParticipant(
      activeTournament.id,
      winner.userId,
      winner.username,
      winner.firstName,
    );
    await dbService.incrementTournamentWin(activeTournament.id, winner.userId);
  }

  const leaderEntry = await dbService.getPlayerLeaderboard(winner.userId);
  const totalWins = leaderEntry?.wins ?? 1;
  const title = getTournamentTitle(totalWins);

  await ctx.reply(
    `🏆 *PEMENANG TELAH DITENTUKAN!* 🏆\n\n` +
      `🎉 @${winner.username} menang!\n` +
      `🏅 Total kemenangan: ${totalWins}x\n` +
      `👑 Gelar: ${title}\n\n` +
      `Selamat kepada pemenang! 🎊`,
    { parse_mode: "Markdown" },
  );
});

bot.command("endgame", async (ctx) => {
  const chatId = ctx.chat.id.toString();
  const userId = ctx.from.id.toString();

  const game = await dbService.getActiveGame(chatId);
  if (!game) {
    return ctx.reply(`❌ Tidak ada permainan aktif saat ini.`);
  }

  if (game.hostId !== userId) {
    return ctx.reply(`⛔ Hanya host yang bisa mengakhiri permainan!`);
  }

  await dbService.closeGame(game.id);

  await ctx.reply(
    `🏁 *Permainan Telah Berakhir!*\n\n` +
      `Terima kasih sudah bermain!\n` +
      `Ketik /leaderboard untuk melihat peringkat.\n` +
      `Ketik /poker untuk memulai permainan baru.`,
    { parse_mode: "Markdown" },
  );
});

bot.command("leaderboard", async (ctx) => {
  const entries = await dbService.getLeaderboard();

  if (entries.length === 0) {
    return ctx.reply(
      `📊 *Leaderboard Kosong*\n\nBelum ada permainan yang selesai.\nMulai bermain dengan /poker!`,
      { parse_mode: "Markdown" },
    );
  }

  let text = `🏆 *LEADERBOARD POKER GLOBAL* 🏆\n\n`;

  entries.forEach((entry, index) => {
    const medal = getMedal(index);
    const title = entry.title || getTournamentTitle(entry.wins);
    const winRate =
      entry.totalGames > 0
        ? Math.round((entry.wins / entry.totalGames) * 100)
        : 0;
    text += `${medal} *@${entry.username}*\n`;
    text += `   👑 ${title}\n`;
    text += `   🏅 Menang: ${entry.wins}x | 🎮 Total: ${entry.totalGames} | 📈 ${winRate}%\n\n`;
  });

  text += `\n_Update setiap permainan selesai_`;

  await ctx.reply(text, { parse_mode: "Markdown" });
});

bot.command("promosi", async (ctx) => {
  const userId = ctx.from.id.toString();

  if (!isOwner(userId)) {
    return ctx.reply(`⛔ Perintah ini hanya untuk owner bot!`);
  }

  const ownerUsername = ctx.from.username ?? ctx.from.first_name;
  const promoText = getPromoText(ownerUsername);

  await ctx.reply(promoText, { parse_mode: "Markdown" });

  await ctx.reply(
    `📢 *Pesan promosi berhasil dikirim!*\n\n` +
      `Salin pesan di atas dan kirim ke grup/channel yang kamu inginkan.\n\n` +
      `💡 Tips: Forward pesan promosi ke semua grup yang kamu ikuti untuk menjangkau lebih banyak pemain!`,
    { parse_mode: "Markdown" },
  );
});

bot.command("tournament", async (ctx) => {
  const chatId = ctx.chat.id.toString();
  const userId = ctx.from.id.toString();
  const args = ctx.message.text.split(" ").slice(1);
  const subCommand = args[0]?.toLowerCase();

  if (!subCommand || subCommand === "info") {
    const tournament = await dbService.getActiveTournament(chatId);

    if (!tournament) {
      return ctx.reply(
        `🎯 *TOURNAMENT*\n\n` +
          `Status: ❌ Tidak Ada Tournament Aktif\n\n` +
          `Owner dapat mengaktifkan tournament dengan:\n` +
          `/tournament start [nama]`,
        { parse_mode: "Markdown" },
      );
    }

    const participants = await dbService.getTournamentLeaderboard(
      tournament.id,
    );

    let text =
      `🏆 *TOURNAMENT: ${tournament.name}* 🏆\n\n` +
      `Status: ✅ Aktif\n` +
      `👥 Peserta: ${participants.length}\n\n`;

    if (participants.length > 0) {
      text += `*Klasemen Tournament:*\n`;
      participants.slice(0, 10).forEach((p, i) => {
        const medal = getMedal(i);
        text += `${medal} @${p.username}: ${p.wins} menang\n`;
      });
    }

    text += `\nOwner dapat:\n/tournament end @winner - Akhiri tournament`;

    return ctx.reply(text, { parse_mode: "Markdown" });
  }

  if (!isOwner(userId)) {
    return ctx.reply(`⛔ Mengelola tournament hanya untuk owner bot!`);
  }

  if (subCommand === "start") {
    const existing = await dbService.getActiveTournament(chatId);
    if (existing) {
      return ctx.reply(
        `⚠️ Sudah ada tournament aktif: *${existing.name}*\n\nAkhiri dulu dengan /tournament end`,
        { parse_mode: "Markdown" },
      );
    }

    const tournamentName = args.slice(1).join(" ") || "Grand Poker Tournament";
    const tournament = await dbService.createTournament(
      chatId,
      tournamentName,
    );

    return ctx.reply(
      `🎯 *TOURNAMENT DIMULAI!* 🎯\n\n` +
        `🏆 Nama: ${tournament.name}\n` +
        `📅 Mulai: ${new Date().toLocaleDateString("id-ID", { dateStyle: "long" })}\n\n` +
        `Semua kemenangan di permainan poker akan dihitung untuk tournament!\n\n` +
        `Pemain ketik /join untuk bergabung ke game.\n` +
        `Lihat klasemen: /tournament info\n\n` +
        `_Pemenang tournament akan mendapatkan gelar eksklusif!_ 🌟`,
      { parse_mode: "Markdown" },
    );
  }

  if (subCommand === "end") {
    const tournament = await dbService.getActiveTournament(chatId);
    if (!tournament) {
      return ctx.reply(`❌ Tidak ada tournament aktif saat ini.`);
    }

    const winnerArg = args[1]?.replace("@", "");
    const participants = await dbService.getTournamentLeaderboard(
      tournament.id,
    );

    let winner = participants[0];

    if (winnerArg) {
      winner = participants.find(
        (p) => p.username.toLowerCase() === winnerArg.toLowerCase(),
      );
    }

    if (!winner) {
      return ctx.reply(
        `⚠️ Tidak ada peserta tournament!\n\nGunakan: /tournament end @username`,
      );
    }

    const totalWins = winner.wins;
    const title = getTournamentTitle(totalWins);

    await dbService.endTournament(
      tournament.id,
      winner.userId,
      winner.username,
      title,
    );

    await dbService.updatePlayerTitle(winner.userId, title);

    let text =
      `🏆🎊 *TOURNAMENT BERAKHIR!* 🎊🏆\n\n` +
      `🥇 *JUARA TOURNAMENT: @${winner.username}* 🥇\n\n` +
      `🎖️ Gelar Baru: *${title}*\n` +
      `🏅 Kemenangan dalam tournament: ${winner.wins}x\n\n`;

    if (participants.length > 1) {
      text += `*Klasemen Akhir:*\n`;
      participants.slice(0, 5).forEach((p, i) => {
        const medal = getMedal(i);
        text += `${medal} @${p.username}: ${p.wins} menang\n`;
      });
      text += "\n";
    }

    text +=
      `🎉 Selamat kepada *@${winner.username}* atas kemenangan tournament!\n\n` +
      `_Gelar akan tersimpan di /leaderboard_`;

    return ctx.reply(text, { parse_mode: "Markdown" });
  }

  return ctx.reply(
    `*Perintah Tournament:*\n\n` +
      `/tournament - Lihat info tournament aktif\n` +
      `/tournament start [nama] - Mulai tournament (owner)\n` +
      `/tournament end @winner - Akhiri tournament (owner)\n`,
    { parse_mode: "Markdown" },
  );
});

bot.command("cardmode", async (ctx) => {
  const chatId = ctx.chat.id.toString();
  const userId = ctx.from.id.toString();

  const game = await dbService.getActiveGame(chatId);
  if (!game) {
    return ctx.reply(`❌ Tidak ada permainan aktif saat ini.`);
  }

  if (game.hostId !== userId) {
    return ctx.reply(`⛔ Hanya host yang bisa mengubah pengaturan ini!`);
  }

  const newState = !game.cardDistributionEnabled;
  await dbService.updateGameCardDistribution(game.id, newState);

  await ctx.reply(
    `🃏 *Distribusi Kartu:* ${newState ? "✅ Diaktifkan" : "❌ Dinonaktifkan"}\n\n` +
      (newState
        ? `Ketik /deal untuk membagikan kartu ke semua pemain.`
        : `Distribusi kartu telah dinonaktifkan.`),
    { parse_mode: "Markdown" },
  );
});

bot.on(message("text"), async (ctx) => {
  const text = ctx.message.text.toLowerCase();
  if (text.includes("poker") && !text.startsWith("/")) {
    // Just log, no automatic response needed
  }
});

bot.catch((err, ctx) => {
  logger.error({ err, update: ctx.update }, "Bot error");
});

export async function startBot(): Promise<void> {
  logger.info("Starting Telegram bot...");
  await bot.launch();
  logger.info("Telegram bot started successfully");

  process.once("SIGINT", () => bot.stop("SIGINT"));
  process.once("SIGTERM", () => bot.stop("SIGTERM"));
}

export { bot };
