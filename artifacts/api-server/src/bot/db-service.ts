import { eq, desc, and } from "drizzle-orm";
import { db } from "@workspace/db";
import {
  pokerGamesTable,
  pokerPlayersTable,
  leaderboardTable,
  tournamentsTable,
  tournamentParticipantsTable,
  type PokerGame,
  type PokerPlayer,
  type LeaderboardEntry,
  type Tournament,
  type TournamentParticipant,
} from "@workspace/db";

export async function getActiveGame(chatId: string): Promise<PokerGame | null> {
  const games = await db
    .select()
    .from(pokerGamesTable)
    .where(
      and(
        eq(pokerGamesTable.chatId, chatId),
        eq(pokerGamesTable.status, "active"),
      ),
    )
    .limit(1);
  return games[0] ?? null;
}

export async function getWaitingGame(
  chatId: string,
): Promise<PokerGame | null> {
  const games = await db
    .select()
    .from(pokerGamesTable)
    .where(
      and(
        eq(pokerGamesTable.chatId, chatId),
        eq(pokerGamesTable.status, "waiting"),
      ),
    )
    .limit(1);
  return games[0] ?? null;
}

export async function createGame(
  chatId: string,
  hostId: string,
  hostUsername: string,
): Promise<PokerGame> {
  const result = await db
    .insert(pokerGamesTable)
    .values({ chatId, hostId, hostUsername, status: "active" })
    .returning();
  return result[0]!;
}

export async function updateGameCardDistribution(
  gameId: number,
  enabled: boolean,
): Promise<void> {
  await db
    .update(pokerGamesTable)
    .set({ cardDistributionEnabled: enabled, updatedAt: new Date() })
    .where(eq(pokerGamesTable.id, gameId));
}

export async function closeGame(gameId: number): Promise<void> {
  await db
    .update(pokerGamesTable)
    .set({ status: "finished", updatedAt: new Date() })
    .where(eq(pokerGamesTable.id, gameId));
}

export async function addPlayerToGame(
  gameId: number,
  userId: string,
  username: string,
  firstName: string,
): Promise<PokerPlayer> {
  const existing = await db
    .select()
    .from(pokerPlayersTable)
    .where(
      and(
        eq(pokerPlayersTable.gameId, gameId),
        eq(pokerPlayersTable.userId, userId),
      ),
    )
    .limit(1);
  if (existing[0]) return existing[0];

  const result = await db
    .insert(pokerPlayersTable)
    .values({ gameId, userId, username, firstName })
    .returning();
  return result[0]!;
}

export async function getGamePlayers(gameId: number): Promise<PokerPlayer[]> {
  return db
    .select()
    .from(pokerPlayersTable)
    .where(eq(pokerPlayersTable.gameId, gameId));
}

export async function setPlayerCards(
  playerId: number,
  cards: string[],
): Promise<void> {
  await db
    .update(pokerPlayersTable)
    .set({ cards: JSON.stringify(cards) })
    .where(eq(pokerPlayersTable.id, playerId));
}

export async function setPlayerWon(
  playerId: number,
  won: boolean,
): Promise<void> {
  await db
    .update(pokerPlayersTable)
    .set({ hasWon: won })
    .where(eq(pokerPlayersTable.id, playerId));
}

export async function getLeaderboard(): Promise<LeaderboardEntry[]> {
  return db
    .select()
    .from(leaderboardTable)
    .orderBy(desc(leaderboardTable.wins))
    .limit(20);
}

export async function updateLeaderboardWin(
  userId: string,
  username: string,
  firstName: string,
  wonGame: boolean,
): Promise<void> {
  const existing = await db
    .select()
    .from(leaderboardTable)
    .where(eq(leaderboardTable.userId, userId))
    .limit(1);

  if (existing[0]) {
    await db
      .update(leaderboardTable)
      .set({
        username,
        firstName,
        wins: wonGame ? existing[0].wins + 1 : existing[0].wins,
        totalGames: existing[0].totalGames + 1,
        updatedAt: new Date(),
      })
      .where(eq(leaderboardTable.userId, userId));
  } else {
    await db.insert(leaderboardTable).values({
      userId,
      username,
      firstName,
      wins: wonGame ? 1 : 0,
      totalGames: 1,
    });
  }
}

export async function getPlayerLeaderboard(
  userId: string,
): Promise<LeaderboardEntry | null> {
  const result = await db
    .select()
    .from(leaderboardTable)
    .where(eq(leaderboardTable.userId, userId))
    .limit(1);
  return result[0] ?? null;
}

export async function updatePlayerTitle(
  userId: string,
  title: string,
): Promise<void> {
  await db
    .update(leaderboardTable)
    .set({ title, updatedAt: new Date() })
    .where(eq(leaderboardTable.userId, userId));
}

export async function getActiveTournament(
  chatId: string,
): Promise<Tournament | null> {
  const result = await db
    .select()
    .from(tournamentsTable)
    .where(
      and(
        eq(tournamentsTable.chatId, chatId),
        eq(tournamentsTable.isActive, true),
      ),
    )
    .limit(1);
  return result[0] ?? null;
}

export async function createTournament(
  chatId: string,
  name: string,
): Promise<Tournament> {
  const result = await db
    .insert(tournamentsTable)
    .values({ chatId, name, isActive: true })
    .returning();
  return result[0]!;
}

export async function endTournament(
  tournamentId: number,
  winnerId: string,
  winnerUsername: string,
  winnerTitle: string,
): Promise<void> {
  await db
    .update(tournamentsTable)
    .set({
      isActive: false,
      winnerId,
      winnerUsername,
      winnerTitle,
      endedAt: new Date(),
    })
    .where(eq(tournamentsTable.id, tournamentId));
}

export async function addTournamentParticipant(
  tournamentId: number,
  userId: string,
  username: string,
  firstName: string,
): Promise<TournamentParticipant> {
  const existing = await db
    .select()
    .from(tournamentParticipantsTable)
    .where(
      and(
        eq(tournamentParticipantsTable.tournamentId, tournamentId),
        eq(tournamentParticipantsTable.userId, userId),
      ),
    )
    .limit(1);
  if (existing[0]) return existing[0];

  const result = await db
    .insert(tournamentParticipantsTable)
    .values({ tournamentId, userId, username, firstName })
    .returning();
  return result[0]!;
}

export async function incrementTournamentWin(
  tournamentId: number,
  userId: string,
): Promise<void> {
  const participant = await db
    .select()
    .from(tournamentParticipantsTable)
    .where(
      and(
        eq(tournamentParticipantsTable.tournamentId, tournamentId),
        eq(tournamentParticipantsTable.userId, userId),
      ),
    )
    .limit(1);

  if (participant[0]) {
    await db
      .update(tournamentParticipantsTable)
      .set({ wins: participant[0].wins + 1 })
      .where(eq(tournamentParticipantsTable.id, participant[0].id));
  }
}

export async function getTournamentLeaderboard(
  tournamentId: number,
): Promise<TournamentParticipant[]> {
  return db
    .select()
    .from(tournamentParticipantsTable)
    .where(eq(tournamentParticipantsTable.tournamentId, tournamentId))
    .orderBy(desc(tournamentParticipantsTable.wins));
}
