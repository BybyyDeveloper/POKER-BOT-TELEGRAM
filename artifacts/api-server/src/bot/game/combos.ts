import { RULES, COMBO_TYPES, type ComboType } from "../config/rules.js";
import { type Card, parseCard, sortCards } from "./deck.js";

export interface ComboResult {
  type: ComboType | null;
  valid: boolean;
  cards: Card[];
  highCard: Card | null;
}

export function detectCombo(cardCodes: string[]): ComboResult {
  const cards = sortCards(cardCodes.map(parseCard));
  const n = cards.length;

  const invalid: ComboResult = { type: null, valid: false, cards, highCard: null };

  if (n === 0) return invalid;

  if (n === 1) {
    return { type: COMBO_TYPES.SINGLE, valid: true, cards, highCard: cards[0] };
  }

  if (n === 2) {
    if (cards[0].rank === cards[1].rank) {
      return { type: COMBO_TYPES.PAIR, valid: true, cards, highCard: cards[1] };
    }
    return invalid;
  }

  if (n === 3) {
    const sameSuit3 = cards.every((c) => c.suit === cards[0].suit);
    if (sameSuit3) {
      const rv3 = cards.map((c) => RULES.CARD_RANK[c.rank]).sort((a, b) => a - b);
      if (rv3[1] === rv3[0] + 1 && rv3[2] === rv3[1] + 1) {
        return { type: COMBO_TYPES.SERI, valid: true, cards, highCard: cards[cards.length - 1] };
      }
    }
    if (cards.every((c) => c.rank === cards[0].rank)) {
      return { type: COMBO_TYPES.TRIPLE, valid: true, cards, highCard: cards[2] };
    }
    return invalid;
  }

  if (n === 4) {
    const sameSuit4 = cards.every((c) => c.suit === cards[0].suit);
    if (sameSuit4) {
      const rv4 = cards.map((c) => RULES.CARD_RANK[c.rank]).sort((a, b) => a - b);
      if (rv4.every((v, i) => i === 0 || v === rv4[i - 1] + 1)) {
        return { type: COMBO_TYPES.SERI, valid: true, cards, highCard: cards[cards.length - 1] };
      }
    }
    if (cards.every((c) => c.rank === cards[0].rank)) {
      return { type: COMBO_TYPES.BOMB_FOUR_KIND, valid: true, cards, highCard: cards[3] };
    }
    return invalid;
  }

  if (n === 5) {
    const sameSuit = cards.every((c) => c.suit === cards[0].suit);

    if (sameSuit) {
      const rankValues = cards.map((c) => RULES.CARD_RANK[c.rank]).sort((a, b) => a - b);
      const sequential = rankValues.every((v, i) => i === 0 || v === rankValues[i - 1] + 1);
      if (sequential) {
        return { type: COMBO_TYPES.BOMB_STRAIGHT_FLUSH, valid: true, cards, highCard: cards[cards.length - 1] };
      }
    }

    const fullHouseResult = detectFullHouse(cards);
    if (fullHouseResult) return fullHouseResult;

    const straightPairResult = detectStraightPair(cards);
    if (straightPairResult) return straightPairResult;

    return invalid;
  }

  if (n > 5) {
    const sameSuit = cards.every((c) => c.suit === cards[0].suit);
    if (sameSuit) {
      const rankValues = cards.map((c) => RULES.CARD_RANK[c.rank]).sort((a, b) => a - b);
      const sequential = rankValues.every((v, i) => i === 0 || v === rankValues[i - 1] + 1);
      if (sequential) {
        return { type: COMBO_TYPES.BOMB_STRAIGHT_FLUSH, valid: true, cards, highCard: cards[cards.length - 1] };
      }
    }
    return invalid;
  }

  return invalid;
}

function detectFullHouse(cards: Card[]): ComboResult | null {
  const rankCount: Record<string, Card[]> = {};
  for (const card of cards) {
    if (!rankCount[card.rank]) rankCount[card.rank] = [];
    rankCount[card.rank].push(card);
  }

  const ranks = Object.keys(rankCount);
  if (ranks.length !== 2) return null;

  const [rankA, rankB] = ranks;
  const groupA = rankCount[rankA];
  const groupB = rankCount[rankB];

  let tripleCards: Card[];

  if (groupA.length === 3 && groupB.length === 2) {
    tripleCards = groupA;
  } else if (groupA.length === 2 && groupB.length === 3) {
    tripleCards = groupB;
  } else {
    return null;
  }

  const highCard = sortCards(tripleCards)[tripleCards.length - 1];
  return { type: COMBO_TYPES.FULL_HOUSE, valid: true, cards, highCard };
}

function detectStraightPair(cards: Card[]): ComboResult | null {
  const rankCount: Record<string, Card[]> = {};
  for (const card of cards) {
    if (!rankCount[card.rank]) rankCount[card.rank] = [];
    rankCount[card.rank].push(card);
  }

  const pairRank = Object.keys(rankCount).find((r) => rankCount[r].length === 2);
  if (!pairRank) return null;

  const straightCards = cards.filter((c) => c.rank !== pairRank);
  if (straightCards.length !== 3) return null;

  const sameSuit = straightCards.every((c) => c.suit === straightCards[0].suit);
  if (!sameSuit) return null;

  const rankValues = straightCards.map((c) => RULES.CARD_RANK[c.rank]).sort((a, b) => a - b);
  const sequential = rankValues[1] === rankValues[0] + 1 && rankValues[2] === rankValues[1] + 1;
  if (!sequential) return null;

  const sortedStraight = sortCards(straightCards);
  const highCard = sortedStraight[sortedStraight.length - 1];
  return { type: COMBO_TYPES.STRAIGHT_PAIR, valid: true, cards, highCard };
}

export function isBomb(combo: ComboResult): boolean {
  return (
    combo.type === COMBO_TYPES.BOMB_FOUR_KIND ||
    combo.type === COMBO_TYPES.BOMB_STRAIGHT_FLUSH
  );
}

export function compareCombos(newPlay: ComboResult, lastPlay: ComboResult): boolean {
  if (isBomb(newPlay)) return true;

  if (newPlay.type !== lastPlay.type) return false;

  if (!newPlay.highCard || !lastPlay.highCard) return false;

  if (newPlay.type === COMBO_TYPES.SERI && lastPlay.type === COMBO_TYPES.SERI) {
    if (newPlay.cards.length !== lastPlay.cards.length) {
      return newPlay.cards.length > lastPlay.cards.length;
    }
  }

  const newRank = RULES.CARD_RANK[newPlay.highCard.rank];
  const lastRank = RULES.CARD_RANK[lastPlay.highCard.rank];

  if (newRank !== lastRank) return newRank > lastRank;

  return RULES.SUIT_RANK[newPlay.highCard.suit] > RULES.SUIT_RANK[lastPlay.highCard.suit];
}

export function comboTypeLabel(type: ComboType | null): string {
  if (!type) return "Tidak Valid";
  const labels: Record<string, string> = {
    [COMBO_TYPES.SINGLE]: "Single",
    [COMBO_TYPES.PAIR]: "Pair",
    [COMBO_TYPES.TRIPLE]: "Triple",
    [COMBO_TYPES.SERI]: "Seri (Berurutan Suit Sama)",
    [COMBO_TYPES.FULL_HOUSE]: "Full House (Triple + Pair)",
    [COMBO_TYPES.STRAIGHT_PAIR]: "Straight Pair (3 Berurutan + Pair)",
    [COMBO_TYPES.BOMB_FOUR_KIND]: "💣 BOMB (Four of a Kind)",
    [COMBO_TYPES.BOMB_STRAIGHT_FLUSH]: "💣 BOMB (Straight Flush 5+)",
  };
  return labels[type] ?? "Tidak Valid";
}
