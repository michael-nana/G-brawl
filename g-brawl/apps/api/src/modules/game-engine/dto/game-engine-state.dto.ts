import type { GameStatus, PlayerResult } from '../../../prisma/generated/enums.js';

export class GameEnginePlayerStateDto {
  playerId!: string;
  secretWord!: string;
  guessedLetters!: string[];
  revealedPositions!: number[];
  consecutiveTimeouts!: number;
  result?: PlayerResult | null;
}

export class GameEngineStateDto {
  status!: GameStatus;
  currentPlayerId!: string | null;
  turnDeadline!: Date | null;
  players!: GameEnginePlayerStateDto[];
}
