# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Telegram Poker Bot Indonesia — game kartu Capsa Lokal berbasis Telegram.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Telegram Bot**: Telegraf v4
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **Build**: esbuild (ESM bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server + bot locally

## Environment Variables / Secrets Required

- `BOT_TOKEN` — Telegram bot token from @BotFather
- `BOT_USERNAME` — Bot username without @ (e.g. `pokerbot123`)
- `BOT_OWNER_IDS` — Telegram user ID(s) of owner(s), comma-separated
- `DATABASE_URL` — PostgreSQL connection string (auto-provisioned by Replit)

## Bot Structure

```
artifacts/api-server/src/bot/
├── bot.ts                    # Main bot setup, command registration
├── config/
│   └── rules.ts              # Game rules (card ranks, suits, combo types)
├── game/
│   ├── deck.ts               # Card deck, shuffle, deal logic
│   ├── combos.ts             # Combo detection & comparison
│   └── gameEngine.ts         # All game DB operations & logic
├── handlers/
│   ├── commandHandler.ts     # /start /poker /help /stats /leaderboard /tournament /promosi /owner
│   ├── callbackHandler.ts    # All inline button callbacks
│   └── messageHandler.ts     # Text message handling (broadcast flow)
├── keyboards/
│   ├── navKeyboard.ts        # Main menu & owner panel keyboards
│   ├── roomKeyboard.ts       # Room waiting/game keyboards
│   └── handKeyboard.ts       # Card hand keyboard (select & play)
└── utils/
    ├── formatCards.ts        # Card/player formatting helpers
    ├── ownerDb.ts            # Bot group/private chat tracking
    └── telegramLinks.ts      # Telegram URL helpers
```

## Bot Features

### Game Commands (Group)
- `/poker` — Buat room poker baru (host)
  - Inline button: ➕ Join, 🚀 Start Game, 🃏 Toggle Kartu (RATA/TETAP), 👥 Status, ❌ Batal
  - Distribusi kartu: 2P=26/26, 3P=18-17-17, 4P=13/orang
- `/help` — Cara bermain & kombinasi kartu

### Game Commands (Private)
- `/start` — Daftar & tampilkan menu utama
- `/stats` — Lihat statistik pribadi
- `/leaderboard` — Papan peringkat global

### Owner Commands (Private only)
- `/owner` atau `/broadcast` — Panel owner dengan inline button
- `/promosi` — Kirim pesan promosi ke semua grup & user
- `/tournament` — Panel tournament (mulai/akhiri)

### Owner Panel Inline Buttons
- 📢 Broadcast — Kirim pesan custom ke semua
- 📊 Statistik Bot — Lihat jumlah user & grup
- 👥 Daftar Grup — List semua grup aktif
- 💬 Private Chat — List semua user
- 📣 Kirim Promosi — Auto-kirim promo ke semua
- 🏆 Tournament — Kelola tournament (mulai/akhiri)

## Database Tables

- `users` — Data pemain Telegram
- `rooms` — Room game per grup
- `room_players` — Pemain per room
- `room_hands` — Kartu per pemain per room
- `room_moves` — Riwayat gerakan
- `user_stats` — Statistik menang/kalah
- `tournament` — Data tournament
- `tournament_winners` — Pemenang tournament
- `bot_groups` — Grup yang pakai bot
- `bot_private_chats` — User private chat

## Combo Types (Urutan Kekuatan)

Single < Pair < Triple < Full House < Straight Pair < Bomb (Four of a Kind) < Bomb (Straight Flush)
