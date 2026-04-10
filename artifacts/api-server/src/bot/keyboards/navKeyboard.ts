import type { InlineKeyboardButton } from "telegraf/types";

export function mainMenuKeyboard(): { inline_keyboard: InlineKeyboardButton[][] } {
  return {
    inline_keyboard: [
      [
        { text: "🃏 Kartu Saya", callback_data: "menu_myhand" },
        { text: "🎮 Room Saya", callback_data: "menu_myroom" },
      ],
      [
        { text: "📜 Riwayat", callback_data: "menu_history" },
        { text: "📖 Cara Main", callback_data: "menu_howtoplay" },
      ],
      [{ text: "🏆 Leaderboard", callback_data: "menu_leaderboard" }],
    ],
  };
}

export function ownerMenuKeyboard(): { inline_keyboard: InlineKeyboardButton[][] } {
  return {
    inline_keyboard: [
      [
        { text: "📢 Broadcast", callback_data: "owner_broadcast" },
        { text: "📊 Statistik Bot", callback_data: "owner_stats" },
      ],
      [
        { text: "👥 Daftar Grup", callback_data: "owner_groups" },
        { text: "💬 Private Chat", callback_data: "owner_privates" },
      ],
      [
        { text: "📣 Kirim Promosi", callback_data: "owner_promosi" },
        { text: "🏆 Tournament", callback_data: "owner_tournament" },
      ],
      [{ text: "🔙 Menu Utama", callback_data: "menu_main" }],
    ],
  };
}
