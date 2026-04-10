import type { InlineKeyboardButton } from "telegraf/types";
import type { Card } from "../game/deck.js";

export function buildHandKeyboard(
  cards: Card[],
  selectedCodes: string[],
  roomId: number,
  groupId: number,
  canPlay: boolean
): { inline_keyboard: InlineKeyboardButton[][] } {
  const rows: InlineKeyboardButton[][] = [];

  const cardButtons: InlineKeyboardButton[] = cards.map((card) => {
    const isSelected = selectedCodes.includes(card.code);
    const label = isSelected ? `✅ ${card.code}` : card.code;
    return {
      text: label,
      callback_data: `card_select_${roomId}_${card.code}`,
    };
  });

  for (let i = 0; i < cardButtons.length; i += 4) {
    rows.push(cardButtons.slice(i, i + 4));
  }

  const actionRow: InlineKeyboardButton[] = [];
  if (canPlay) {
    actionRow.push({ text: "✅ Mainkan", callback_data: `play_cards_${roomId}` });
    actionRow.push({ text: "⏭️ Pass", callback_data: `pass_turn_${roomId}` });
  }
  actionRow.push({ text: "↩️ Reset", callback_data: `card_reset_${roomId}` });

  if (actionRow.length > 0) rows.push(actionRow);

  const groupLink = makeGroupLink(groupId);
  rows.push([{ text: "👥 Kembali ke Grup", url: groupLink }]);

  return { inline_keyboard: rows };
}

function makeGroupLink(groupId: number): string {
  const idStr = String(groupId);
  if (idStr.startsWith("-100")) return `https://t.me/c/${idStr.slice(4)}`;
  return `https://t.me/c/${idStr.replace("-", "")}`;
}

export function buildSpectatorsKeyboard(groupId: number): { inline_keyboard: InlineKeyboardButton[][] } {
  const groupLink = makeGroupLink(groupId);
  return {
    inline_keyboard: [
      [{ text: "👥 Kembali ke Grup", url: groupLink }],
    ],
  };
}
