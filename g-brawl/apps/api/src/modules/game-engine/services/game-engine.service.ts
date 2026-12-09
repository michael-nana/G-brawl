import { Injectable } from '@nestjs/common';
import { normalizeWord } from '../../../common/utils/word-normalizer.js';
import {
  GameEndReason,
  GameStatus,
  MoveResult,
  MoveType,
  PlayerResult,
} from '../../../prisma/generated/enums.js';
import {
  DEFAULT_MAX_CONSECUTIVE_TIMEOUTS,
  DEFAULT_TURN_DURATION_MS,
} from '../constants/game-engine.constants.js';
import { GameActionDto } from '../dto/game-action.dto.js';
import {
  GameEnginePlayerStateDto,
  GameEngineStateDto,
} from '../dto/game-engine-state.dto.js';
import {
  GameEngineFinishDto,
  GameEngineMoveDto,
  GameEngineTransitionDto,
} from '../dto/game-engine-transition.dto.js';
import { GameRuleViolation } from './game-rule-violation.js';

@Injectable()
export class GameEngineService {
  applyAction(
    source: GameEngineStateDto,
    actorId: string,
    action: GameActionDto,
    now: Date,
    turnDurationMs = DEFAULT_TURN_DURATION_MS,
  ): GameEngineTransitionDto {
    const state = this.copyAndValidateState(source);
    this.assertInProgress(state);

    const actor = this.getPlayer(state, actorId);
    const opponent = this.getOpponent(state, actorId);
    if (action.type === 'LETTER_REQUEST') {
      this.assertCurrentPlayer(state, actorId);
      this.assertTurnNotExpired(state, now);
      return this.requestLetter(state, actor, opponent, action.letter, now, turnDurationMs);
    }
    return this.guessWord(state, actor, opponent, action.word, now);
  }

  expireTurn(
    source: GameEngineStateDto,
    actorId: string,
    now: Date,
    turnDurationMs = DEFAULT_TURN_DURATION_MS,
    maxConsecutiveTimeouts = DEFAULT_MAX_CONSECUTIVE_TIMEOUTS,
  ): GameEngineTransitionDto {
    const state = this.copyAndValidateState(source);
    this.assertInProgress(state);
    this.assertCurrentPlayer(state, actorId);
    this.assertTurnExpired(state, now);

    const actor = this.getPlayer(state, actorId);
    const opponent = this.getOpponent(state, actorId);
    actor.consecutiveTimeouts += 1;

    const move = this.createMove(actorId, MoveType.TIMEOUT, MoveResult.TIMEOUT, [], now);
    if (actor.consecutiveTimeouts >= maxConsecutiveTimeouts) {
      state.status = GameStatus.ABANDONED;
      state.currentPlayerId = null;
      state.turnDeadline = null;
      actor.result = PlayerResult.LOST;
      opponent.result = PlayerResult.WON;
      return this.transition(state, move, {
        winnerId: opponent.playerId,
        loserId: actor.playerId,
        reason: 'ABANDONED',
      });
    }

    state.currentPlayerId = opponent.playerId;
    state.turnDeadline = this.nextDeadline(now, turnDurationMs);
    return this.transition(state, move, null);
  }

  getPublicPattern(state: GameEngineStateDto, playerId: string): string {
    const player = this.getPlayer(state, playerId);
    const revealed = new Set(player.revealedPositions);
    return [...player.secretWord]
      .map((letter, index) => revealed.has(index) ? letter : '_')
      .join(' ');
  }

  private requestLetter(
    state: GameEngineStateDto,
    actor: GameEnginePlayerStateDto,
    opponent: GameEnginePlayerStateDto,
    inputLetter: string,
    now: Date,
    turnDurationMs: number,
  ): GameEngineTransitionDto {
    const letter = normalizeWord(inputLetter);
    if (!/^[A-Z]$/.test(letter)) {
      throw new GameRuleViolation('INVALID_LETTER');
    }
    if (actor.guessedLetters.includes(letter)) {
      throw new GameRuleViolation('LETTER_ALREADY_GUESSED');
    }

    const revealedPositions = [...opponent.secretWord]
      .map((secretLetter, index) => secretLetter === letter ? index : -1)
      .filter((index) => index >= 0);
    actor.guessedLetters.push(letter);
    actor.consecutiveTimeouts = 0;

    const hit = revealedPositions.length > 0;
    if (hit) {
      opponent.revealedPositions = [...new Set([
        ...opponent.revealedPositions,
        ...revealedPositions,
      ])].sort((a, b) => a - b);
      state.currentPlayerId = actor.playerId;
    } else {
      state.currentPlayerId = opponent.playerId;
    }
    state.turnDeadline = this.nextDeadline(now, turnDurationMs);

    const move = this.createMove(
      actor.playerId,
      MoveType.LETTER_REQUEST,
      hit ? MoveResult.HIT : MoveResult.MISS,
      revealedPositions,
      now,
      { letter },
    );
    if (opponent.revealedPositions.length === opponent.secretWord.length) {
      state.status = GameStatus.FINISHED;
      state.currentPlayerId = null;
      state.turnDeadline = null;
      actor.result = PlayerResult.WON;
      opponent.result = PlayerResult.LOST;
      return this.transition(state, move, {
        winnerId: actor.playerId,
        loserId: opponent.playerId,
        reason: GameEndReason.ALL_LETTERS_FOUND,
      });
    }
    return this.transition(state, move, null);
  }

  private guessWord(
    state: GameEngineStateDto,
    actor: GameEnginePlayerStateDto,
    opponent: GameEnginePlayerStateDto,
    inputWord: string,
    now: Date,
  ): GameEngineTransitionDto {
    const word = normalizeWord(inputWord);
    if (!/^[A-Z]{4,20}$/.test(word)) {
      throw new GameRuleViolation('INVALID_WORD');
    }

    const correct = word === opponent.secretWord;
    state.status = GameStatus.FINISHED;
    state.currentPlayerId = null;
    state.turnDeadline = null;
    actor.consecutiveTimeouts = 0;
    actor.result = correct ? PlayerResult.WON : PlayerResult.LOST;
    opponent.result = correct ? PlayerResult.LOST : PlayerResult.WON;

    const move = this.createMove(
      actor.playerId,
      MoveType.WORD_GUESS,
      correct ? MoveResult.CORRECT : MoveResult.WRONG,
      [],
      now,
      { word },
    );
    const finish: GameEngineFinishDto = {
      winnerId: correct ? actor.playerId : opponent.playerId,
      loserId: correct ? opponent.playerId : actor.playerId,
      reason: correct ? GameEndReason.WORD_GUESSED : GameEndReason.WRONG_GUESS,
    };
    return this.transition(state, move, finish);
  }

  private copyAndValidateState(source: GameEngineStateDto): GameEngineStateDto {
    if (source.players.length !== 2) {
      throw new GameRuleViolation('INVALID_STATE');
    }
    const players = source.players.map((player) => {
      const secretWord = normalizeWord(player.secretWord);
      if (!/^[A-Z]{4,20}$/.test(secretWord)) {
        throw new GameRuleViolation('INVALID_STATE');
      }
      return {
        ...player,
        secretWord,
        guessedLetters: [...player.guessedLetters],
        revealedPositions: [...player.revealedPositions],
      };
    });
    if (players[0].playerId === players[1].playerId) {
      throw new GameRuleViolation('INVALID_STATE');
    }
    return {
      ...source,
      players,
      currentPlayerId: source.currentPlayerId,
      turnDeadline: source.turnDeadline ? new Date(source.turnDeadline) : null,
    };
  }

  private assertInProgress(state: GameEngineStateDto): void {
    if (state.status !== GameStatus.IN_PROGRESS) {
      throw new GameRuleViolation('GAME_NOT_IN_PROGRESS');
    }
  }

  private assertCurrentPlayer(state: GameEngineStateDto, actorId: string): void {
    if (state.currentPlayerId !== actorId) {
      throw new GameRuleViolation('NOT_CURRENT_PLAYER');
    }
  }

  private assertTurnNotExpired(state: GameEngineStateDto, now: Date): void {
    if (!state.turnDeadline || now.getTime() > state.turnDeadline.getTime()) {
      throw new GameRuleViolation('TURN_EXPIRED');
    }
  }

  private assertTurnExpired(state: GameEngineStateDto, now: Date): void {
    if (!state.turnDeadline || now.getTime() < state.turnDeadline.getTime()) {
      throw new GameRuleViolation('TURN_NOT_EXPIRED');
    }
  }

  private getPlayer(state: GameEngineStateDto, playerId: string): GameEnginePlayerStateDto {
    const player = state.players.find((candidate) => candidate.playerId === playerId);
    if (!player) {
      throw new GameRuleViolation('PLAYER_NOT_IN_GAME');
    }
    return player;
  }

  private getOpponent(state: GameEngineStateDto, playerId: string): GameEnginePlayerStateDto {
    const opponent = state.players.find((candidate) => candidate.playerId !== playerId);
    if (!opponent) {
      throw new GameRuleViolation('INVALID_STATE');
    }
    return opponent;
  }

  private nextDeadline(now: Date, turnDurationMs: number): Date {
    return new Date(now.getTime() + turnDurationMs);
  }

  private createMove(
    playerId: string,
    type: MoveType,
    result: MoveResult,
    revealedPositions: number[],
    createdAt: Date,
    extra: { letter?: string; word?: string } = {},
  ): GameEngineMoveDto {
    return {
      playerId,
      type,
      result,
      revealedPositions,
      createdAt: new Date(createdAt),
      ...extra,
    };
  }

  private transition(
    state: GameEngineStateDto,
    move: GameEngineMoveDto,
    finish: GameEngineFinishDto | null,
  ): GameEngineTransitionDto {
    return { state, move, finish };
  }
}
