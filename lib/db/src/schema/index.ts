import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  bigint,
  json,
} from "drizzle-orm/pg-core";

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  telegramId: bigint("telegram_id", { mode: "number" }).notNull().unique(),
  firstName: text("first_name").notNull(),
  username: text("username"),
  startedBot: boolean("started_bot").notNull().default(false),
  title: text("title"),
});

export const roomsTable = pgTable("rooms", {
  id: serial("id").primaryKey(),
  groupId: bigint("group_id", { mode: "number" }).notNull(),
  groupTitle: text("group_title").notNull().default(""),
  hostId: integer("host_id").notNull().references(() => usersTable.id),
  status: text("status").notNull().default("waiting"),
  fixedCardCount: boolean("fixed_card_count").notNull().default(false),
  groupMessageId: integer("group_message_id"),
  currentTurnIndex: integer("current_turn_index").notNull().default(0),
  lastPlayedCards: json("last_played_cards").$type<string[]>(),
  lastPlayedCombo: text("last_played_combo"),
  lastPlayedByUserId: integer("last_played_by_user_id"),
  passCount: integer("pass_count").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const roomPlayersTable = pgTable("room_players", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id").notNull().references(() => roomsTable.id),
  userId: integer("user_id").notNull().references(() => usersTable.id),
  seatOrder: integer("seat_order").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  hasPassed: boolean("has_passed").notNull().default(false),
  remainingCards: integer("remaining_cards").notNull().default(0),
});

export const roomHandsTable = pgTable("room_hands", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id").notNull(),
  userId: integer("user_id").notNull(),
  cardCode: text("card_code").notNull(),
  isUsed: boolean("is_used").notNull().default(false),
});

export const roomMovesTable = pgTable("room_moves", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id").notNull(),
  userId: integer("user_id").notNull(),
  moveType: text("move_type").notNull(),
  cardsJson: json("cards_json").$type<string[] | null>(),
  comboType: text("combo_type"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const userStatsTable = pgTable("user_stats", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => usersTable.id),
  wins: integer("wins").notNull().default(0),
  gamesPlayed: integer("games_played").notNull().default(0),
  bombWins: integer("bomb_wins").notNull().default(0),
  totalCardsPlayed: integer("total_cards_played").notNull().default(0),
});

export const tournamentTable = pgTable("tournament", {
  id: serial("id").primaryKey(),
  status: text("status").notNull().default("active"),
  startedByTelegramId: bigint("started_by_telegram_id", { mode: "number" }).notNull(),
  title: text("title").notNull().default("🏆 Tournament Poker"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  endedAt: timestamp("ended_at"),
});

export const tournamentWinnersTable = pgTable("tournament_winners", {
  id: serial("id").primaryKey(),
  tournamentId: integer("tournament_id").notNull().references(() => tournamentTable.id),
  userId: integer("user_id").notNull().references(() => usersTable.id),
  wonAt: timestamp("won_at").notNull().defaultNow(),
});

export const botGroupsTable = pgTable("bot_groups", {
  id: serial("id").primaryKey(),
  groupId: bigint("group_id", { mode: "number" }).notNull().unique(),
  groupTitle: text("group_title"),
  isActive: boolean("is_active").notNull().default(true),
});

export const botPrivateChatsTable = pgTable("bot_private_chats", {
  id: serial("id").primaryKey(),
  userId: bigint("user_id", { mode: "number" }).notNull().unique(),
  username: text("username"),
  firstName: text("first_name").notNull(),
  lastActive: timestamp("last_active").notNull().defaultNow(),
});
