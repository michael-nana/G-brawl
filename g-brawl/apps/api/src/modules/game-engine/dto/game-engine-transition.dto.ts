import type {
  GameEndReason,
  MoveResult,
  MoveType,
  PlayerResult,
} from '../../../prisma/generated/enums.js';
import { GameEngineStateDto } from './game-engine-state.dto.js';

export class GameEngineMoveDto {
  playerId!: string;
  type!: MoveType;
  result!: MoveResult;
  letter?: string;
  word?: string;
  revealedPositions!: number[];
  createdAt!: Date;
}

export class GameEngineFinishDto {
  winnerId!: string;
  loserId!: string;
  reason!: GameEndReason | 'ABANDONED';
}

export class GameEngineTransitionDto {
  state!: GameEngineStateDto;
  move!: GameEngineMoveDto;
  finish!: GameEngineFinishDto | null;
}
