import {
  pgTable,
  text,
  serial,
  integer,
  boolean,
  timestamp,
  bigint,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const pokerGamesTable = pgTable("poker_games", {
  id: serial("id").primaryKey(),
  chatId: text("chat_id").notNull(),
  hostId: text("host_id").notNull(),
  hostUsername: text("host_username").notNull(),
  status: text("status").notNull().default("waiting"),
  cardDistributionEnabled: boolean("card_distribution_enabled")
    .notNull()
    .default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const pokerPlayersTable = pgTable("poker_players", {
  id: serial("id").primaryKey(),
  gameId: integer("game_id")
    .notNull()
    .references(() => pokerGamesTable.id),
  userId: text("user_id").notNull(),
  username: text("username").notNull(),
  firstName: text("first_name").notNull(),
  cards: text("cards").notNull().default("[]"),
  hasWon: boolean("has_won").notNull().default(false),
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
});

export const leaderboardTable = pgTable("leaderboard", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().unique(),
  username: text("username").notNull(),
  firstName: text("first_name").notNull(),
  wins: integer("wins").notNull().default(0),
  totalGames: integer("total_games").notNull().default(0),
  title: text("title").notNull().default(""),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const tournamentsTable = pgTable("tournaments", {
  id: serial("id").primaryKey(),
  chatId: text("chat_id").notNull(),
  name: text("name").notNull(),
  isActive: boolean("is_active").notNull().default(false),
  winnerId: text("winner_id"),
  winnerUsername: text("winner_username"),
  winnerTitle: text("winner_title"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  endedAt: timestamp("ended_at"),
});

export const tournamentParticipantsTable = pgTable(
  "tournament_participants",
  {
    id: serial("id").primaryKey(),
    tournamentId: integer("tournament_id")
      .notNull()
      .references(() => tournamentsTable.id),
    userId: text("user_id").notNull(),
    username: text("username").notNull(),
    firstName: text("first_name").notNull(),
    wins: integer("wins").notNull().default(0),
    joinedAt: timestamp("joined_at").notNull().defaultNow(),
  },
);

export const insertPokerGameSchema = createInsertSchema(pokerGamesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export const insertPokerPlayerSchema = createInsertSchema(
  pokerPlayersTable,
).omit({ id: true, joinedAt: true });
export const insertLeaderboardSchema = createInsertSchema(
  leaderboardTable,
).omit({ id: true, updatedAt: true });
export const insertTournamentSchema = createInsertSchema(tournamentsTable).omit(
  { id: true, createdAt: true },
);

export type PokerGame = typeof pokerGamesTable.$inferSelect;
export type PokerPlayer = typeof pokerPlayersTable.$inferSelect;
export type LeaderboardEntry = typeof leaderboardTable.$inferSelect;
export type Tournament = typeof tournamentsTable.$inferSelect;
export type TournamentParticipant =
  typeof tournamentParticipantsTable.$inferSelect;
