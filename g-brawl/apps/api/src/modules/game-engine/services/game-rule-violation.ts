export type GameRuleViolationCode =
  | 'INVALID_STATE'
  | 'GAME_NOT_IN_PROGRESS'
  | 'NOT_CURRENT_PLAYER'
  | 'TURN_EXPIRED'
  | 'TURN_NOT_EXPIRED'
  | 'INVALID_LETTER'
  | 'LETTER_ALREADY_GUESSED'
  | 'INVALID_WORD'
  | 'PLAYER_NOT_IN_GAME';

export class GameRuleViolation extends Error {
  constructor(readonly code: GameRuleViolationCode) {
    super(code);
    this.name = 'GameRuleViolation';
  }
}
