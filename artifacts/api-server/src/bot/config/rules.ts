export const RULES = {
  SUIT_RANK: {
    "♦": 1,
    "♣": 2,
    "♥": 3,
    "♠": 4,
  } as Record<string, number>,

  CARD_RANK: {
    "3": 1,
    "4": 2,
    "5": 3,
    "6": 4,
    "7": 5,
    "8": 6,
    "9": 7,
    "10": 8,
    J: 9,
    Q: 10,
    K: 11,
    A: 12,
    "2": 13,
  } as Record<string, number>,

  MAX_PLAYERS: 4,
  MIN_PLAYERS: 2,
  CARDS_PER_PLAYER: 13,
  BOMB_STRAIGHT_FLUSH_MIN_LENGTH: 5,
};

export const COMBO_TYPES = {
  SINGLE: "single",
  PAIR: "pair",
  TRIPLE: "triple",
  SERI: "seri",
  FULL_HOUSE: "full_house",
  STRAIGHT_PAIR: "straight_pair",
  BOMB_FOUR_KIND: "bomb_four_kind",
  BOMB_STRAIGHT_FLUSH: "bomb_straight_flush",
} as const;

export type ComboType = (typeof COMBO_TYPES)[keyof typeof COMBO_TYPES];
