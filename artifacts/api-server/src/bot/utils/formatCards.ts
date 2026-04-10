import type { Card } from "../game/deck.js";
import { comboTypeLabel } from "../game/combos.js";
import type { ComboType } from "../config/rules.js";

export function formatCardList(cards: Card[]): string {
  return cards.map((c) => `\`${c.code}\``).join("  ");
}

export function formatPlayerName(username?: string | null, firstName?: string | null): string {
  if (username) return `@${username}`;
  return firstName ?? "Pemain";
}

export function formatCombo(cards: string[], type: ComboType | null): string {
  const cardStr = cards.map((c) => `\`${c}\``).join(" ");
  const label = comboTypeLabel(type);
  return `${cardStr}\nTipe: *${label}*`;
}

export function formatHand(cards: Card[]): string {
  if (cards.length === 0) return "_Tidak ada kartu_";
  return cards.map((c) => `\`${c.code}\``).join("  ");
}

export function formatTurnMessage(
  currentPlayer: string,
  lastCards: string[] | null,
  lastCombo: string | null,
  lastPlayerName: string | null
): string {
  let msg = `🎯 *Giliran: ${currentPlayer}*\n`;
  if (lastCards && lastCards.length > 0) {
    const cards = lastCards.map((c) => `\`${c}\``).join(" ");
    msg += `\nMeja: ${cards}`;
    if (lastCombo) msg += ` _(${comboTypeLabel(lastCombo as ComboType)})_`;
    if (lastPlayerName) msg += `\nDimainkan oleh: ${lastPlayerName}`;
  } else {
    msg += `\nMeja: _Kosong - ronde baru_`;
  }
  msg += `\n\nSilakan cek private chat untuk bermain.`;
  return msg;
}
