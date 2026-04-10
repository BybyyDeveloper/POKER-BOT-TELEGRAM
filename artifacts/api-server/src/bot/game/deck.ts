import { RULES } from "../config/rules.js";

export interface Card {
  rank: string;
  suit: string;
  code: string;
}

export function createDeck(): Card[] {
  const ranks = Object.keys(RULES.CARD_RANK);
  const suits = Object.keys(RULES.SUIT_RANK);
  const deck: Card[] = [];
  for (const rank of ranks) {
    for (const suit of suits) {
      const code = `${rank}${suit}`;
      deck.push({ rank, suit, code });
    }
  }
  return deck;
}

export function shuffleDeck(deck: Card[]): Card[] {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getCardsPerPlayer(playerCount: number): number[] {
  if (playerCount === 2) return [26, 26];
  if (playerCount === 3) return [18, 17, 17];
  return Array(playerCount).fill(13);
}

export function dealCards(players: number, fixedCount = false): Card[][] {
  const deck = shuffleDeck(createDeck());
  const hands: Card[][] = Array.from({ length: players }, () => []);

  if (fixedCount) {
    const counts = getCardsPerPlayer(players);
    let deckIdx = 0;
    for (let p = 0; p < players; p++) {
      for (let c = 0; c < counts[p]; c++) {
        hands[p].push(deck[deckIdx++]);
      }
    }
  } else {
    for (let i = 0; i < players * RULES.CARDS_PER_PLAYER; i++) {
      hands[i % players].push(deck[i]);
    }
  }

  return hands;
}

export function parseCard(code: string): Card {
  const suit = code.slice(-1);
  const rank = code.slice(0, -1);
  return { rank, suit, code };
}

export function sortCards(cards: Card[]): Card[] {
  return [...cards].sort((a, b) => {
    const rankDiff = RULES.CARD_RANK[a.rank] - RULES.CARD_RANK[b.rank];
    if (rankDiff !== 0) return rankDiff;
    return RULES.SUIT_RANK[a.suit] - RULES.SUIT_RANK[b.suit];
  });
}

export function formatCard(card: Card): string {
  return card.code;
}

export function formatCards(cards: Card[]): string {
  return cards.map((c) => c.code).join(" ");
}
