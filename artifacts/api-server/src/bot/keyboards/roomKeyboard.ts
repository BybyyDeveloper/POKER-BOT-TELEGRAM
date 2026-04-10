import type { InlineKeyboardButton } from "telegraf/types";

export function roomWaitingKeyboard(roomId: number, botUsername: string, groupId: number, fixedCardCount = false) {
  return {
    inline_keyboard: [
      [
        { text: "➕ Join", callback_data: `poker_join_${roomId}` },
        { text: "🚀 Start Game", callback_data: `poker_start_${roomId}` },
      ],
      [
        { text: fixedCardCount ? "🃏 Kartu: TETAP ✅" : "🃏 Kartu: RATA ⬜", callback_data: `poker_togglecards_${roomId}` },
        { text: "👥 Status", callback_data: `poker_status_${roomId}` },
      ],
      [
        { text: "❌ Batal", callback_data: `poker_cancel_${roomId}` },
      ],
    ] as InlineKeyboardButton[][],
  };
}

export function checkPrivateChatKeyboard(botUsername: string, roomId: number) {
  return {
    inline_keyboard: [
      [
        { text: "🤖 Buka Bot", url: `https://t.me/${botUsername}?start=room_${roomId}` },
        { text: "🔄 Cek Lagi", callback_data: `poker_checkstart_${roomId}` },
      ],
    ] as InlineKeyboardButton[][],
  };
}

export function gameStartedKeyboard(botUsername: string, roomId: number) {
  return {
    inline_keyboard: [
      [{ text: "🤖 Lihat Kartu / Main", url: `https://t.me/${botUsername}?start=room_${roomId}` }],
      [{ text: "📊 Status Game", callback_data: `poker_status_${roomId}` }],
    ] as InlineKeyboardButton[][],
  };
}

export function gameTurnKeyboard(botUsername: string, roomId: number) {
  return {
    inline_keyboard: [
      [{ text: "🤖 Buka Bot", url: `https://t.me/${botUsername}?start=room_${roomId}` }],
    ] as InlineKeyboardButton[][],
  };
}

function makeGroupLink(groupId: number): string {
  const idStr = String(groupId);
  if (idStr.startsWith("-100")) return `https://t.me/c/${idStr.slice(4)}`;
  return `https://t.me/c/${idStr.replace("-", "")}`;
}

export function backToGroupKeyboard(groupId: number) {
  const link = makeGroupLink(groupId);
  return {
    inline_keyboard: [
      [{ text: "👥 Kembali ke Grup", url: link }],
    ] as InlineKeyboardButton[][],
  };
}
