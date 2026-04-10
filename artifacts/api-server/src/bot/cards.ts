export const SUITS = ["♠", "♥", "♦", "♣"];
export const RANKS = [
  "A",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
];

export function createDeck(): string[] {
  const deck: string[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push(`${rank}${suit}`);
    }
  }
  return deck;
}

export function shuffleDeck(deck: string[]): string[] {
  const shuffled = [...deck];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = shuffled[i]!;
    shuffled[i] = shuffled[j]!;
    shuffled[j] = temp;
  }
  return shuffled;
}

export function dealCards(
  playerCount: number,
): { playerCards: string[][]; distribution: number[] } {
  const deck = shuffleDeck(createDeck());
  let distribution: number[] = [];

  if (playerCount === 2) {
    distribution = [26, 26];
  } else if (playerCount === 3) {
    distribution = [18, 17, 17];
  } else if (playerCount === 4) {
    distribution = [13, 13, 13, 13];
  } else {
    const base = Math.floor(52 / playerCount);
    distribution = Array(playerCount).fill(base);
    const remainder = 52 % playerCount;
    for (let i = 0; i < remainder; i++) {
      distribution[i]! += 1;
    }
  }

  const playerCards: string[][] = [];
  let cardIndex = 0;
  for (let i = 0; i < playerCount; i++) {
    const count = distribution[i] ?? 0;
    playerCards.push(deck.slice(cardIndex, cardIndex + count));
    cardIndex += count;
  }

  return { playerCards, distribution };
}

export function formatCards(cards: string[]): string {
  return cards.join(" | ");
}
