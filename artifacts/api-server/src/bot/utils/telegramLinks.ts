export function cleanBotUsername(username: string): string {
  return username.replace(/^@/, "");
}

export function getBotDeepLink(botUsername: string, startParam: string): string {
  return `https://t.me/${cleanBotUsername(botUsername)}?start=${startParam}`;
}

export function getGroupLink(groupId: number): string {
  const idStr = String(groupId);
  if (idStr.startsWith("-100")) {
    return `https://t.me/c/${idStr.slice(4)}`;
  }
  return `https://t.me/c/${idStr.replace("-", "")}`;
}
