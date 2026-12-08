export type GameActionDto =
  | { type: 'LETTER_REQUEST'; letter: string }
  | { type: 'WORD_GUESS'; word: string };
