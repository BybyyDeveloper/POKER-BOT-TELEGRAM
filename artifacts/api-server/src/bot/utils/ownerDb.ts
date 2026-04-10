import { db } from "@workspace/db";
import {
  botGroupsTable,
  botPrivateChatsTable,
  usersTable,
  roomsTable,
} from "@workspace/db";
import { eq, sql } from "drizzle-orm";

export async function upsertBotGroup(groupId: number, groupTitle: string) {
  const existing = await db
    .select()
    .from(botGroupsTable)
    .where(eq(botGroupsTable.groupId, groupId))
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(botGroupsTable)
      .set({ groupTitle, isActive: true })
      .where(eq(botGroupsTable.groupId, groupId));
  } else {
    await db.insert(botGroupsTable).values({ groupId, groupTitle, isActive: true });
  }
}

export async function upsertBotPrivateChat(
  userId: number,
  username: string | undefined,
  firstName: string
) {
  const existing = await db
    .select()
    .from(botPrivateChatsTable)
    .where(eq(botPrivateChatsTable.userId, userId))
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(botPrivateChatsTable)
      .set({ username: username ?? null, firstName, lastActive: new Date() })
      .where(eq(botPrivateChatsTable.userId, userId));
  } else {
    await db.insert(botPrivateChatsTable).values({
      userId,
      username: username ?? null,
      firstName,
      lastActive: new Date(),
    });
  }
}

export async function getAllGroups() {
  return db
    .select()
    .from(botGroupsTable)
    .where(eq(botGroupsTable.isActive, true));
}

export async function getAllPrivateChats() {
  return db.select().from(botPrivateChatsTable);
}

export async function getBotStats() {
  const [groupCount] = await db
    .select({ count: sql<number>`count(*)` })
    .from(botGroupsTable)
    .where(eq(botGroupsTable.isActive, true));

  const [userCount] = await db
    .select({ count: sql<number>`count(*)` })
    .from(usersTable)
    .where(eq(usersTable.startedBot, true));

  const [totalUsers] = await db
    .select({ count: sql<number>`count(*)` })
    .from(usersTable);

  const [roomCount] = await db
    .select({ count: sql<number>`count(*)` })
    .from(roomsTable)
    .where(eq(roomsTable.status, "finished"));

  return {
    activeGroups: Number(groupCount?.count ?? 0),
    startedUsers: Number(userCount?.count ?? 0),
    totalUsers: Number(totalUsers?.count ?? 0),
    finishedGames: Number(roomCount?.count ?? 0),
  };
}
