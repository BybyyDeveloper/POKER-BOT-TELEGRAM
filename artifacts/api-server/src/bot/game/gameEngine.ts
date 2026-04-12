import { db } from "@workspace/db";
import {
  usersTable,
  roomsTable,
  roomPlayersTable,
  roomHandsTable,
  roomMovesTable,
  userStatsTable,
  tournamentTable,
  tournamentWinnersTable,
} from "@workspace/db";
import { eq, and, inArray, desc, sql } from "drizzle-orm";
import { dealCards, sortCards, parseCard } from "./deck.js";
import { detectCombo, compareCombos, isBomb, comboTypeLabel } from "./combos.js";

export async function getOrCreateUser(telegramId: number, firstName: string, username?: string) {
  const existing = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.telegramId, telegramId))
    .limit(1);

  if (existing.length > 0) {
    return existing[0];
  }

  const [user] = await db
    .insert(usersTable)
    .values({ telegramId, firstName, username: username ?? null, startedBot: false })
    .returning();
  return user;
}

export async function markUserStarted(telegramId: number) {
  await db
    .update(usersTable)
    .set({ startedBot: true })
    .where(eq(usersTable.telegramId, telegramId));
}

export async function getUserByTelegramId(telegramId: number) {
  const rows = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.telegramId, telegramId))
    .limit(1);
  return rows[0] ?? null;
}

export async function createRoom(groupId: number, groupTitle: string, hostTelegramId: number) {
  const host = await getUserByTelegramId(hostTelegramId);
  if (!host) throw new Error("Host tidak ditemukan");

  const [room] = await db
    .insert(roomsTable)
    .values({ groupId, groupTitle, hostId: host.id, status: "waiting", fixedCardCount: false })
    .returning();

  await db.insert(roomPlayersTable).values({
    roomId: room.id,
    userId: host.id,
    seatOrder: 0,
  });

  return room;
}

export async function joinRoom(roomId: number, telegramId: number) {
  const user = await getUserByTelegramId(telegramId);
  if (!user) throw new Error("User tidak ditemukan");

  const room = await getRoomById(roomId);
  if (!room || room.status !== "waiting") return { success: false, reason: "Room tidak tersedia" };

  const players = await getRoomPlayers(roomId);
  if (players.length >= 4) return { success: false, reason: "Room sudah penuh" };

  const alreadyJoined = players.some((p) => p.userId === user.id);
  if (alreadyJoined) return { success: false, reason: "Kamu sudah bergabung" };

  await db.insert(roomPlayersTable).values({
    roomId,
    userId: user.id,
    seatOrder: players.length,
  });

  return { success: true };
}

export async function getRoomById(roomId: number) {
  const rows = await db
    .select()
    .from(roomsTable)
    .where(eq(roomsTable.id, roomId))
    .limit(1);
  return rows[0] ?? null;
}

export async function getActiveRoomByGroup(groupId: number) {
  const rows = await db
    .select()
    .from(roomsTable)
    .where(and(eq(roomsTable.groupId, groupId), inArray(roomsTable.status, ["waiting", "started"])))
    .limit(1);
  return rows[0] ?? null;
}

export async function getRoomPlayers(roomId: number) {
  return db
    .select({
      id: roomPlayersTable.id,
      roomId: roomPlayersTable.roomId,
      userId: roomPlayersTable.userId,
      seatOrder: roomPlayersTable.seatOrder,
      isActive: roomPlayersTable.isActive,
      hasPassed: roomPlayersTable.hasPassed,
      remainingCards: roomPlayersTable.remainingCards,
      telegramId: usersTable.telegramId,
      username: usersTable.username,
      firstName: usersTable.firstName,
      startedBot: usersTable.startedBot,
      title: usersTable.title,
    })
    .from(roomPlayersTable)
    .innerJoin(usersTable, eq(roomPlayersTable.userId, usersTable.id))
    .where(eq(roomPlayersTable.roomId, roomId))
    .orderBy(roomPlayersTable.seatOrder);
}

export async function toggleRoomFixedCardCount(roomId: number, hostTelegramId: number) {
  const room = await getRoomById(roomId);
  if (!room) return { success: false, reason: "Room tidak ditemukan" };
  if (room.status !== "waiting") return { success: false, reason: "Game sudah dimulai" };

  const host = await getUserByTelegramId(hostTelegramId);
  if (!host || room.hostId !== host.id) return { success: false, reason: "Hanya host yang bisa mengubah ini" };

  const newVal = !room.fixedCardCount;
  await db.update(roomsTable).set({ fixedCardCount: newVal }).where(eq(roomsTable.id, roomId));
  return { success: true, fixedCardCount: newVal };
}

function hasFourTwos(hand: ReturnType<typeof sortCards>): boolean {
  return hand.filter((c) => c.rank === "2").length === 4;
}

function isKartuMurni(hand: ReturnType<typeof sortCards>): boolean {
  return !hand.some((c) => c.rank === "J" || c.rank === "Q" || c.rank === "K");
}

function findFirstTurnIndex(
  players: Array<{ userId: number }>,
  handsMap: Map<number, ReturnType<typeof sortCards>>
): number {
  for (let i = 0; i < players.length; i++) {
    const hand = handsMap.get(players[i].userId) ?? [];
    if (hand.some((c) => c.rank === "3" && c.suit === "♦")) return i;
  }
  return 0;
}

export async function startGame(roomId: number) {
  const players = await getRoomPlayers(roomId);
  const n = players.length;
  if (n < 2) return { success: false, reason: "Minimal 2 pemain" };

  const notStarted = players.filter((p) => !p.startedBot);
  if (notStarted.length > 0) {
    return { success: false, reason: "notStarted", notStarted };
  }

  const room = await getRoomById(roomId);
  const fixedCount = room?.fixedCardCount ?? false;

  let hands: ReturnType<typeof dealCards>;
  let attempts = 0;
  do {
    hands = dealCards(n, fixedCount);
    attempts++;
  } while (attempts < 20 && hands.some((h) => hasFourTwos(sortCards(h))));

  const sortedHands = hands.map((h) => sortCards(h));
  const handsMap = new Map<number, ReturnType<typeof sortCards>>();

  for (let i = 0; i < n; i++) {
    handsMap.set(players[i].userId, sortedHands[i]);
    const insertValues = sortedHands[i].map((card) => ({
      roomId,
      userId: players[i].userId,
      cardCode: card.code,
    }));
    await db.insert(roomHandsTable).values(insertValues);

    await db
      .update(roomPlayersTable)
      .set({ remainingCards: sortedHands[i].length })
      .where(eq(roomPlayersTable.id, players[i].id));
  }

  const firstTurnIndex = findFirstTurnIndex(players, handsMap);

  await db
    .update(roomsTable)
    .set({ status: "started", currentTurnIndex: firstTurnIndex })
    .where(eq(roomsTable.id, roomId));

  return { success: true, hands: sortedHands, players, firstTurnIndex, reshuffled: attempts > 1 };
}

export async function getPlayerHand(roomId: number, userId: number) {
  const cards = await db
    .select()
    .from(roomHandsTable)
    .where(
      and(
        eq(roomHandsTable.roomId, roomId),
        eq(roomHandsTable.userId, userId),
        eq(roomHandsTable.isUsed, false)
      )
    );
  return sortCards(cards.map((c) => parseCard(c.cardCode)));
}

export async function playCards(
  roomId: number,
  telegramId: number,
  selectedCardCodes: string[]
): Promise<{ success: boolean; reason?: string; bomb?: boolean; cardEmpty?: boolean; winner?: string }> {
  const room = await getRoomById(roomId);
  if (!room || room.status !== "started") return { success: false, reason: "Game belum dimulai atau sudah selesai" };

  const user = await getUserByTelegramId(telegramId);
  if (!user) return { success: false, reason: "User tidak ditemukan" };

  const players = await getRoomPlayers(roomId);
  const currentPlayer = players[room.currentTurnIndex];
  if (!currentPlayer || currentPlayer.userId !== user.id) {
    return { success: false, reason: "Bukan giliran kamu!" };
  }

  const hand = await getPlayerHand(roomId, user.id);
  const handCodes = hand.map((c) => c.code);

  for (const code of selectedCardCodes) {
    if (!handCodes.includes(code)) {
      return { success: false, reason: "Kartu tidak ada di tangan kamu" };
    }
  }

  const newCombo = detectCombo(selectedCardCodes);
  if (!newCombo.valid) {
    return { success: false, reason: "Kombinasi kartu tidak valid" };
  }

  if (isBomb(newCombo)) {
    const lastCards = room.lastPlayedCards as string[] | null;
    if (!lastCards || lastCards.length === 0) {
      return { success: false, reason: "💣 Bomb hanya bisa dimainkan saat kartu Single 2 (poker) ada di meja!" };
    }
    const lastComboCheck = detectCombo(lastCards);
    const isLastSingleTwo =
      lastComboCheck.type === "single" &&
      lastComboCheck.highCard?.rank === "2";
    if (!isLastSingleTwo) {
      return { success: false, reason: "💣 Bomb hanya bisa dimainkan untuk mengalahkan kartu Single 2 (poker) di meja!" };
    }
  }

  if (room.lastPlayedCards && !isBomb(newCombo)) {
    const lastCards = room.lastPlayedCards as string[];
    const lastCombo = detectCombo(lastCards);
    const beats = compareCombos(newCombo, lastCombo);
    if (!beats) {
      return { success: false, reason: "Kombinasi kamu tidak bisa mengalahkan kartu di meja" };
    }
  }

  await db
    .update(roomHandsTable)
    .set({ isUsed: true })
    .where(
      and(
        eq(roomHandsTable.roomId, roomId),
        eq(roomHandsTable.userId, user.id),
        inArray(roomHandsTable.cardCode, selectedCardCodes)
      )
    );

  await db.insert(roomMovesTable).values({
    roomId,
    userId: user.id,
    moveType: "play",
    cardsJson: selectedCardCodes,
    comboType: newCombo.type,
  });

  const remainingCards = hand.length - selectedCardCodes.length;
  await db
    .update(roomPlayersTable)
    .set({ remainingCards, hasPassed: false })
    .where(
      and(eq(roomPlayersTable.roomId, roomId), eq(roomPlayersTable.userId, user.id))
    );

  if (isBomb(newCombo) || remainingCards === 0) {
    await endGame(roomId, user.id, isBomb(newCombo) ? "bomb" : "normal");
    return {
      success: true,
      bomb: isBomb(newCombo),
      cardEmpty: !isBomb(newCombo) && remainingCards === 0,
    };
  }

  await db
    .update(roomsTable)
    .set({
      lastPlayedCards: selectedCardCodes,
      lastPlayedCombo: newCombo.type,
      lastPlayedByUserId: user.id,
      passCount: 0,
    })
    .where(eq(roomsTable.id, roomId));

  const nextIndex = getNextActiveIndex(players, room.currentTurnIndex);
  await db
    .update(roomsTable)
    .set({ currentTurnIndex: nextIndex })
    .where(eq(roomsTable.id, roomId));

  return { success: true };
}

export async function passTurn(roomId: number, telegramId: number) {
  const room = await getRoomById(roomId);
  if (!room || room.status !== "started") return { success: false, reason: "Game tidak aktif" };

  const user = await getUserByTelegramId(telegramId);
  if (!user) return { success: false, reason: "User tidak ditemukan" };

  const players = await getRoomPlayers(roomId);
  const currentPlayer = players[room.currentTurnIndex];
  if (!currentPlayer || currentPlayer.userId !== user.id) {
    return { success: false, reason: "Bukan giliran kamu!" };
  }

  if (!room.lastPlayedCards) {
    return { success: false, reason: "Kamu harus memainkan kartu karena ronde baru dimulai!" };
  }

  await db
    .update(roomPlayersTable)
    .set({ hasPassed: true })
    .where(
      and(eq(roomPlayersTable.roomId, roomId), eq(roomPlayersTable.userId, user.id))
    );

  await db.insert(roomMovesTable).values({
    roomId,
    userId: user.id,
    moveType: "pass",
    cardsJson: null,
    comboType: null,
  });

  const newPassCount = (room.passCount ?? 0) + 1;
  const activePlayers = players.filter((p) => p.isActive);
  const allOthersPassed = newPassCount >= activePlayers.length - 1;

  if (allOthersPassed) {
    await db
      .update(roomsTable)
      .set({
        lastPlayedCards: null,
        lastPlayedCombo: null,
        lastPlayedByUserId: null,
        passCount: 0,
      })
      .where(eq(roomsTable.id, roomId));

    await db
      .update(roomPlayersTable)
      .set({ hasPassed: false })
      .where(eq(roomPlayersTable.roomId, roomId));

    const lastPlayerId = room.lastPlayedByUserId;
    const lastPlayerIndex = players.findIndex((p) => p.userId === lastPlayerId);
    const nextIndex = lastPlayerIndex >= 0 ? lastPlayerIndex : getNextActiveIndex(players, room.currentTurnIndex);
    await db
      .update(roomsTable)
      .set({ currentTurnIndex: nextIndex, passCount: 0 })
      .where(eq(roomsTable.id, roomId));

    return { success: true, roundReset: true };
  }

  await db
    .update(roomsTable)
    .set({ passCount: newPassCount })
    .where(eq(roomsTable.id, roomId));

  const nextIndex = getNextActiveIndex(players, room.currentTurnIndex);
  await db
    .update(roomsTable)
    .set({ currentTurnIndex: nextIndex })
    .where(eq(roomsTable.id, roomId));

  return { success: true, roundReset: false };
}

export async function cancelRoom(roomId: number) {
  await db.update(roomsTable).set({ status: "cancelled" }).where(eq(roomsTable.id, roomId));
}

export async function getActiveRoomByPlayer(telegramId: number) {
  const user = await getUserByTelegramId(telegramId);
  if (!user) return null;
  const rows = await db
    .select({ room: roomsTable })
    .from(roomPlayersTable)
    .innerJoin(roomsTable, eq(roomPlayersTable.roomId, roomsTable.id))
    .where(
      and(
        eq(roomPlayersTable.userId, user.id),
        inArray(roomsTable.status, ["waiting", "started"])
      )
    )
    .limit(1);
  return rows[0]?.room ?? null;
}

export async function leaveRoom(roomId: number, telegramId: number) {
  const user = await getUserByTelegramId(telegramId);
  if (!user) return { success: false, reason: "User tidak ditemukan" };

  const room = await getRoomById(roomId);
  if (!room) return { success: false, reason: "Room tidak ditemukan" };
  if (room.status === "finished" || room.status === "cancelled") {
    return { success: false, reason: "Game sudah selesai" };
  }

  const players = await getRoomPlayers(roomId);
  const player = players.find((p) => p.userId === user.id);
  if (!player) return { success: false, reason: "Kamu tidak ada di room ini" };

  if (room.status === "waiting") {
    await db
      .delete(roomPlayersTable)
      .where(and(eq(roomPlayersTable.roomId, roomId), eq(roomPlayersTable.userId, user.id)));
    if (room.hostId === user.id) {
      await cancelRoom(roomId);
      return { success: true, phase: "waiting", hostLeft: true };
    }
    return { success: true, phase: "waiting", hostLeft: false };
  }

  await db
    .update(roomPlayersTable)
    .set({ isActive: false })
    .where(and(eq(roomPlayersTable.roomId, roomId), eq(roomPlayersTable.userId, user.id)));

  const updatedPlayers = await getRoomPlayers(roomId);
  const remaining = updatedPlayers.filter((p) => p.isActive);

  if (remaining.length <= 1) {
    const winner = remaining[0];
    if (winner) {
      await endGame(roomId, winner.userId, "forfeit");
      return { success: true, phase: "started", gameEnded: true, winner };
    }
    await cancelRoom(roomId);
    return { success: true, phase: "started", gameEnded: true, winner: null };
  }

  if (players[room.currentTurnIndex]?.userId === user.id) {
    const nextIndex = getNextActiveIndex(updatedPlayers, room.currentTurnIndex);
    await db.update(roomsTable).set({ currentTurnIndex: nextIndex }).where(eq(roomsTable.id, roomId));
  }

  return { success: true, phase: "started", gameEnded: false };
}

export async function forceEndGame(roomId: number, telegramId: number) {
  const user = await getUserByTelegramId(telegramId);
  if (!user) return { success: false, reason: "User tidak ditemukan" };

  const room = await getRoomById(roomId);
  if (!room) return { success: false, reason: "Room tidak ditemukan" };
  if (room.status !== "waiting" && room.status !== "started") {
    return { success: false, reason: "Tidak ada game aktif untuk diakhiri" };
  }

  if (room.hostId !== user.id) {
    return { success: false, reason: "Hanya host yang bisa mengakhiri game" };
  }

  if (room.status === "waiting") {
    await cancelRoom(roomId);
    return { success: true, cancelled: true, winner: null };
  }

  const players = await getRoomPlayers(roomId);
  const activePlayers = players.filter((p) => p.isActive);
  const winner = [...activePlayers].sort((a, b) => a.remainingCards - b.remainingCards)[0];

  if (winner) {
    await endGame(roomId, winner.userId, "forced");
    return { success: true, cancelled: false, winner };
  }

  await cancelRoom(roomId);
  return { success: true, cancelled: true, winner: null };
}

async function endGame(roomId: number, winnerId: number, reason: string) {
  await db.update(roomsTable).set({ status: "finished" }).where(eq(roomsTable.id, roomId));

  const players = await getRoomPlayers(roomId);
  for (const p of players) {
    const existing = await db
      .select()
      .from(userStatsTable)
      .where(eq(userStatsTable.userId, p.userId))
      .limit(1);
    if (existing.length > 0) {
      const bombWinInc = reason === "bomb" && p.userId === winnerId ? 1 : 0;
      const winInc = p.userId === winnerId ? 1 : 0;
      await db
        .update(userStatsTable)
        .set({
          wins: existing[0].wins + winInc,
          gamesPlayed: existing[0].gamesPlayed + 1,
          bombWins: existing[0].bombWins + bombWinInc,
        })
        .where(eq(userStatsTable.userId, p.userId));
    } else {
      await db.insert(userStatsTable).values({
        userId: p.userId,
        wins: p.userId === winnerId ? 1 : 0,
        gamesPlayed: 1,
        bombWins: reason === "bomb" && p.userId === winnerId ? 1 : 0,
      });
    }
  }

  const activeTournament = await getActiveTournament();
  if (activeTournament) {
    await db.insert(tournamentWinnersTable).values({
      tournamentId: activeTournament.id,
      userId: winnerId,
    });

    const gelar = "🏆 Juara Tournament";
    await db.update(usersTable).set({ title: gelar }).where(eq(usersTable.id, winnerId));
  }
}

function getNextActiveIndex(players: Array<{ isActive: boolean }>, currentIndex: number): number {
  const n = players.length;
  let next = (currentIndex + 1) % n;
  let tries = 0;
  while (!players[next].isActive && tries < n) {
    next = (next + 1) % n;
    tries++;
  }
  return next;
}

export async function getUserStats(userId: number) {
  const rows = await db
    .select()
    .from(userStatsTable)
    .where(eq(userStatsTable.userId, userId))
    .limit(1);
  return rows[0] ?? null;
}

export async function getLeaderboard(limit = 10) {
  return db
    .select({
      userId: userStatsTable.userId,
      wins: userStatsTable.wins,
      gamesPlayed: userStatsTable.gamesPlayed,
      bombWins: userStatsTable.bombWins,
      firstName: usersTable.firstName,
      username: usersTable.username,
      title: usersTable.title,
    })
    .from(userStatsTable)
    .innerJoin(usersTable, eq(userStatsTable.userId, usersTable.id))
    .where(sql`${userStatsTable.wins} > 0`)
    .orderBy(desc(userStatsTable.wins), desc(userStatsTable.gamesPlayed))
    .limit(limit);
}

export async function getActiveTournament() {
  const rows = await db
    .select()
    .from(tournamentTable)
    .where(eq(tournamentTable.status, "active"))
    .limit(1);
  return rows[0] ?? null;
}

export async function startTournament(telegramId: number, tournamentTitle?: string) {
  const active = await getActiveTournament();
  if (active) return { success: false, reason: "Sudah ada tournament aktif!" };

  const [t] = await db
    .insert(tournamentTable)
    .values({
      status: "active",
      startedByTelegramId: telegramId,
      title: tournamentTitle ?? "🏆 Tournament Poker",
    })
    .returning();

  return { success: true, tournament: t };
}

export async function endTournament() {
  const active = await getActiveTournament();
  if (!active) return { success: false, reason: "Tidak ada tournament yang sedang aktif" };

  await db
    .update(tournamentTable)
    .set({ status: "ended", endedAt: new Date() })
    .where(eq(tournamentTable.id, active.id));

  const winners = await db
    .select({
      userId: tournamentWinnersTable.userId,
      firstName: usersTable.firstName,
      username: usersTable.username,
      title: usersTable.title,
    })
    .from(tournamentWinnersTable)
    .innerJoin(usersTable, eq(tournamentWinnersTable.userId, usersTable.id))
    .where(eq(tournamentWinnersTable.tournamentId, active.id));

  return { success: true, tournament: active, winners };
}

export async function getTournamentWinners(tournamentId: number) {
  return db
    .select({
      userId: tournamentWinnersTable.userId,
      wonAt: tournamentWinnersTable.wonAt,
      firstName: usersTable.firstName,
      username: usersTable.username,
      title: usersTable.title,
    })
    .from(tournamentWinnersTable)
    .innerJoin(usersTable, eq(tournamentWinnersTable.userId, usersTable.id))
    .where(eq(tournamentWinnersTable.tournamentId, tournamentId))
    .orderBy(desc(tournamentWinnersTable.wonAt));
}
