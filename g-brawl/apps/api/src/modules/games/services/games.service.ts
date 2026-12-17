import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { randomInt } from 'node:crypto';
import {
  GameEndReason,
  GameMode,
  PointReason,
  GameStatus,
  MoveResult,
  MoveType,
} from '../../../prisma/generated/enums.js';
import { PrismaService } from '../../prisma/services/prisma.service.js';
import { DictionaryService } from '../../dictionary/services/dictionary.service.js';
import { GameEngineService } from '../../game-engine/services/game-engine.service.js';
import { GameRuleViolation } from '../../game-engine/services/game-rule-violation.js';
import type { GameEngineStateDto } from '../../game-engine/dto/game-engine-state.dto.js';
import type { GameActionDto } from '../../game-engine/dto/game-action.dto.js';
import { BotService } from '../../bot/services/bot.service.js';
import { PointsService } from '../../points/services/points.service.js';
import type { CreateGameDto } from '../dto/create-game.dto.js';
import type { JoinGameDto } from '../dto/join-game.dto.js';
import type { SetSecretDto } from '../dto/set-secret.dto.js';
import type { PublicGame, PublicGamePlayer, PublicMove } from '../dto/game-response.dto.js';

const TURN_MS = 30_000;
const ROOM_TTL_MS = 15 * 60_000;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PLAYER_SELECT = {
  id: true, userId: true, isBot: true, turnOrder: true, result: true,
  user: { select: { nickname: true, avatar: { select: { id: true, name: true, imageUrl: true } } } },
} as const;

@Injectable()
export class GamesService implements OnModuleInit, OnModuleDestroy {
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly botTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private publishRealtime: ((gameId: string, event: string, payload: unknown) => void) | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly dictionary: DictionaryService,
    private readonly engine: GameEngineService,
    private readonly bot: BotService,
    private readonly points: PointsService,
  ) {}

  async onModuleInit(): Promise<void> {
    const running = await this.prisma.game.findMany({
      where: { status: GameStatus.IN_PROGRESS, turnDeadline: { not: null } },
      select: { id: true, turnDeadline: true, currentPlayerId: true, players: { select: { id: true, isBot: true } } },
    });
    for (const game of running) {
      this.scheduleTurn(game.id, game.turnDeadline!);
      if (game.players.some((player) => player.id === game.currentPlayerId && player.isBot)) this.scheduleBotTurn(game.id);
    }
    const waiting = await this.prisma.game.findMany({
      where: { status: GameStatus.WAITING, roomExpiresAt: { not: null } },
      select: { id: true, roomExpiresAt: true },
    });
    for (const game of waiting) this.scheduleRoomExpiry(game.id, game.roomExpiresAt!);
  }

  onModuleDestroy(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    for (const timer of this.botTimers.values()) clearTimeout(timer);
    this.timers.clear();
    this.botTimers.clear();
  }

  setRealtimePublisher(publisher: (gameId: string, event: string, payload: unknown) => void): void {
    this.publishRealtime = publisher;
  }

  async createGame(userId: string, dto: CreateGameDto) {
    const secretWord = this.normalizeSecretWord(dto.word);
    if (dto.mode === 'SOLO') {
      const botWord = await this.dictionary.pickBotWord();
      const now = new Date();
      const deadline = new Date(now.getTime() + TURN_MS);
      const game = await this.prisma.$transaction(async (tx) => {
        const created = await tx.game.create({
          data: {
            mode: GameMode.SOLO,
            status: GameStatus.SETUP,
            createdById: userId,
            startedAt: now,
            players: { create: [
              { userId, turnOrder: 0, secretWord },
              { isBot: true, turnOrder: 1, secretWord: botWord },
            ] },
          },
          include: { players: { select: { id: true, turnOrder: true } } },
        });
        const human = created.players.find((player) => player.turnOrder === 0);
        if (!human) throw new ConflictException('SOLO_PLAYER_CREATION_FAILED');
        return tx.game.update({
          where: { id: created.id },
          data: { status: GameStatus.IN_PROGRESS, currentPlayerId: human.id, turnDeadline: deadline },
          select: { id: true, roomCode: true, status: true, roomExpiresAt: true },
        });
      });
      this.scheduleTurn(game.id, deadline);
      return game;
    }

    const roomCode = await this.generateRoomCode();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ROOM_TTL_MS);
    const game = await this.prisma.game.create({
      data: {
        mode: GameMode.MULTI,
        status: GameStatus.WAITING,
        roomCode,
        roomExpiresAt: expiresAt,
        createdById: userId,
        players: { create: { userId, turnOrder: 0, secretWord } },
      },
      select: { id: true, roomCode: true, status: true, roomExpiresAt: true },
    });
    this.scheduleRoomExpiry(game.id, expiresAt);
    return game;
  }

  async joinGame(userId: string, dto: JoinGameDto) {
    const secretWord = this.normalizeSecretWord(dto.word);
    const game = await this.prisma.game.findUnique({
      where: { roomCode: dto.roomCode.toUpperCase() },
      include: { players: { select: { id: true, userId: true, turnOrder: true, secretWord: true }, orderBy: { turnOrder: 'asc' } } },
    });
    if (!game) throw new NotFoundException('ROOM_NOT_FOUND');
    if (game.status !== GameStatus.WAITING || !game.roomExpiresAt || game.roomExpiresAt <= new Date()) {
      throw new ConflictException('ROOM_NOT_AVAILABLE');
    }
    if (game.players.some((player) => player.userId === userId)) throw new ConflictException('ALREADY_IN_ROOM');
    if (game.players.length !== 1) throw new ConflictException('ROOM_FULL');
    const opponent = await this.prisma.user.findUnique({ where: { id: game.createdById }, select: { nickname: true } });
    const player = await this.prisma.user.findUnique({ where: { id: userId }, select: { nickname: true } });
    if (opponent?.nickname === player?.nickname) throw new ConflictException('SAME_NICKNAME_NOT_ALLOWED');
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.gamePlayer.create({ data: { gameId: game.id, userId, turnOrder: 1, secretWord } });
      return tx.game.update({
        where: { id: game.id },
        data: { status: GameStatus.WAITING, roomExpiresAt: null },
        select: { id: true, status: true, roomCode: true },
      });
    });
    this.clearTimer(game.id);
    return updated;
  }

  async startGame(userId: string, gameId: string): Promise<PublicGame> {
    const game = await this.loadGameForUser(gameId, userId);
    if (game.createdById !== userId) throw new ForbiddenException('ONLY_HOST_CAN_START');
    if (game.status !== GameStatus.WAITING) throw new ConflictException('GAME_NOT_WAITING');
    if (game.players.length !== 2) throw new ConflictException('TWO_PLAYERS_REQUIRED');
    if (game.players.some((player) => !player.secretWord)) throw new ConflictException('PLAYERS_NOT_READY');

    const startedAt = new Date();
    const deadline = new Date(startedAt.getTime() + TURN_MS);
    const changed = await this.prisma.game.updateMany({
      where: { id: gameId, status: GameStatus.WAITING },
      data: { status: GameStatus.IN_PROGRESS, currentPlayerId: game.players[0].id, startedAt, turnDeadline: deadline },
    });
    if (changed.count !== 1) throw new ConflictException('GAME_STATE_CHANGED_RETRY');
    this.clearTimer(gameId);
    this.scheduleTurn(gameId, deadline);
    return this.getGameState(gameId, userId);
  }
  async setSecret(userId: string, gameId: string, dto: SetSecretDto) {
    const validation = this.dictionary.validateSecretWord(dto.word);
    if (!validation.valid) {
      // Multiplayer secrets only require valid A-Z characters and length; dictionary membership is optional.
      const basic = this.dictionary.validateSecretWord(dto.word);
      if (!basic.valid) throw new ConflictException({ code: 'INVALID_SECRET_WORD', reason: basic.reason });
    }
    const game = await this.loadGameForUser(gameId, userId);
    if (game.status !== GameStatus.SETUP) throw new ConflictException('GAME_NOT_IN_SETUP');
    const self = game.players.find((player) => player.userId === userId)!;
    if (self.secretWord) throw new ConflictException('SECRET_ALREADY_SET');
    const word = this.dictionary.normalizeWord(dto.word);
    const startNow = new Date();
    const started = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.gamePlayer.updateMany({ where: { id: self.id, secretWord: null }, data: { secretWord: word } });
      if (changed.count !== 1) throw new ConflictException('SECRET_ALREADY_SET');
      const secrets = await tx.gamePlayer.findMany({ where: { gameId }, select: { id: true, secretWord: true, turnOrder: true } });
      const bothReady = secrets.length === 2 && secrets.every((player) => player.secretWord !== null);
      const currentId = bothReady ? [...secrets].sort((a, b) => a.turnOrder - b.turnOrder)[0].id : null;
      if (bothReady) await tx.game.update({
        where: { id: gameId },
        data: { status: GameStatus.IN_PROGRESS, currentPlayerId: currentId, turnDeadline: new Date(startNow.getTime() + TURN_MS), startedAt: startNow },
      });
      return bothReady;
    });
    if (started) this.scheduleTurn(gameId, new Date(startNow.getTime() + TURN_MS));
    return { gameId, submitted: true, status: started ? GameStatus.IN_PROGRESS : GameStatus.SETUP };
  }

  async play(userId: string, gameId: string, action: GameActionDto) {
    const game = await this.loadGameForUser(gameId, userId);
    const actor = game.players.find((player) => player.userId === userId)!;
    if (!actor.secretWord || game.players.some((player) => !player.secretWord)) throw new ConflictException('SECRETS_NOT_READY');
    await this.applyGameAction(gameId, actor.id, action);
    return this.getGameState(gameId, userId);
  }

  private async applyGameAction(gameId: string, actorId: string, action: GameActionDto) {
    const game = await this.loadGame(gameId);
    if (!game.players.some((player) => player.id === actorId && player.secretWord) || game.players.some((player) => !player.secretWord)) {
      throw new ConflictException('SECRETS_NOT_READY');
    }
    const state: GameEngineStateDto = {
      status: game.status,
      currentPlayerId: game.currentPlayerId,
      turnDeadline: game.turnDeadline,
      players: game.players.map((player) => ({
        playerId: player.id,
        secretWord: player.secretWord!,
        guessedLetters: game.moves.filter((move) => move.playerId === player.id && move.type === MoveType.LETTER_REQUEST && move.letter).map((move) => move.letter!),
        revealedPositions: [...new Set(game.moves.filter((move) => move.playerId !== player.id && ((move.type === MoveType.LETTER_REQUEST && move.result === MoveResult.HIT) || (move.type === MoveType.POWER_UP && move.result === MoveResult.REVEALED))).flatMap((move) => move.revealedPositions))],
        consecutiveTimeouts: player.consecutiveTimeouts,
        result: player.result,
      })),
    };
    let transition;
    try {
      transition = this.engine.applyAction(state, actorId, action, new Date());
    } catch (error) {
      if (error instanceof GameRuleViolation) throw new ConflictException({ code: error.code });
      throw error;
    }
    const nextDeadline = transition.state.turnDeadline;
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.game.updateMany({
        where: { id: gameId, status: GameStatus.IN_PROGRESS, currentPlayerId: game.currentPlayerId, turnDeadline: game.turnDeadline },
        data: { status: transition.state.status, currentPlayerId: transition.state.currentPlayerId, turnDeadline: nextDeadline,
          endReason: transition.finish?.reason === 'ABANDONED' ? null : transition.finish?.reason,
          finishedAt: transition.finish ? new Date() : null },
      });
      if (claimed.count !== 1) throw new ConflictException('GAME_STATE_CHANGED_RETRY');
      await tx.move.create({ data: {
        gameId, playerId: actorId, type: transition.move.type, result: transition.move.result,
        letter: transition.move.letter, word: transition.move.word,
        revealedPositions: transition.move.revealedPositions, createdAt: transition.move.createdAt,
      } });
      for (const player of transition.state.players) {
        await tx.gamePlayer.update({ where: { id: player.playerId }, data: {
          consecutiveTimeouts: player.consecutiveTimeouts,
          result: player.result ?? null,
        } });
      }
      const scoringPlayer = game.players.find((player) => player.id === actorId);
      if (scoringPlayer?.userId && transition.move.type === MoveType.LETTER_REQUEST && transition.move.result === MoveResult.HIT) {
        const earned = transition.move.revealedPositions.length;
        if (earned > 0) {
          await this.points.award(tx, scoringPlayer.userId, gameId, earned, PointReason.LETTER_FOUND);
        }
      }
      if (transition.finish) {
        const winner = game.players.find((player) => player.id === transition.finish!.winnerId);
        if (winner?.userId) {
          const earned = game.mode === GameMode.SOLO ? 10 : 20;
          await this.points.award(tx, winner.userId, gameId, earned, game.mode === GameMode.SOLO ? PointReason.WIN_SOLO : PointReason.WIN_MULTI);
        }
      }
    });
    if (nextDeadline) {
      this.scheduleTurn(gameId, nextDeadline);
      if (game.players.some((player) => player.id === transition.state.currentPlayerId && player.isBot)) this.scheduleBotTurn(gameId);
    } else {
      this.clearTimer(gameId);
      this.clearBotTimer(gameId);
    }
  }

  async getActiveGameIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.game.findMany({
      where: { status: { in: [GameStatus.WAITING, GameStatus.SETUP, GameStatus.IN_PROGRESS] }, players: { some: { userId } } },
      select: { id: true },
    });
    return rows.map(({ id }) => id);
  }

  async getGameState(gameId: string, userId: string): Promise<PublicGame> {
    const game = await this.loadGameForUser(gameId, userId);
    const moves = game.moves;
    const finished = game.status === GameStatus.FINISHED || game.status === GameStatus.ABANDONED;
    const players: PublicGamePlayer[] = game.players.map((player) => {
      const guesses = moves.filter((move) => move.playerId === player.id && move.type === MoveType.LETTER_REQUEST).map((move) => move.letter!).filter(Boolean);
      const revealMoves = moves.filter((move) => move.playerId !== player.id && ((move.type === MoveType.LETTER_REQUEST && move.result === MoveResult.HIT) || (move.type === MoveType.POWER_UP && move.result === MoveResult.REVEALED)));
      const positions = new Set(revealMoves.flatMap((move) => move.revealedPositions));
      const pattern = player.secretWord
        ? [...player.secretWord].map((letter, index) => positions.has(index) || finished ? letter : '_').join(' ')
        : null;
      return {
        id: player.id, userId: player.userId, nickname: player.isBot ? 'G-Brawl Bot' : player.user?.nickname ?? 'Invité',
        avatar: player.user?.avatar ?? null, isBot: player.isBot, turnOrder: player.turnOrder,
        pattern, guessedLetters: guesses, result: player.result,
        ...(finished && player.secretWord ? { secretWord: player.secretWord } : {}),
      };
    });
    return {
      id: game.id, mode: game.mode, status: game.status, endReason: game.endReason,
      roomCode: game.roomCode, currentPlayerId: game.currentPlayerId,
      turnDeadline: game.turnDeadline, createdAt: game.createdAt, startedAt: game.startedAt,
      finishedAt: game.finishedAt, players,
    };
  }

  async getMoves(gameId: string, userId: string): Promise<PublicMove[]> {
    const game = await this.loadGameForUser(gameId, userId);
    const playerNames = new Map(game.players.map((player) => [player.id, player.isBot ? 'G-Brawl Bot' : player.user?.nickname ?? 'Invité']));
    const isFinished = game.status === GameStatus.FINISHED || game.status === GameStatus.ABANDONED;
    return game.moves.map((move) => ({
      id: move.id, playerId: move.playerId, nickname: playerNames.get(move.playerId) ?? 'Invité',
      type: move.type, letter: move.letter, word: isFinished ? move.word : null,
      result: move.result, revealedPositions: move.revealedPositions, createdAt: move.createdAt,
    }));
  }

  async getMyGames(userId: string, cursor?: string) {
    const rows = await this.prisma.game.findMany({
      where: { players: { some: { userId } } },
      orderBy: { createdAt: 'desc' }, take: 21,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true, mode: true, status: true, endReason: true, createdAt: true, finishedAt: true,
        players: { select: PLAYER_SELECT },
      },
    });
    const hasMore = rows.length > 20;
    const page = rows.slice(0, 20);
    return { items: page.map((game) => ({
      id: game.id, mode: game.mode, status: game.status, endReason: game.endReason,
      createdAt: game.createdAt, finishedAt: game.finishedAt,
      players: game.players.map((p) => ({ id: p.id, userId: p.userId, nickname: p.isBot ? 'G-Brawl Bot' : p.user?.nickname ?? 'Invité', avatar: p.user?.avatar ?? null, isBot: p.isBot, turnOrder: p.turnOrder, result: p.result })),
    })), nextCursor: hasMore ? page.at(-1)?.id ?? null : null };
  }

  private async loadGameForUser(gameId: string, userId: string) {
    const game = await this.loadGame(gameId);
    if (!game.players.some((player) => player.userId === userId)) throw new ForbiddenException('NOT_A_GAME_PARTICIPANT');
    return game;
  }

  private async loadGame(gameId: string) {
    const game = await this.prisma.game.findUnique({
      where: { id: gameId },
      include: {
        players: { include: { user: { select: { nickname: true, avatar: { select: { id: true, name: true, imageUrl: true } } } } }, orderBy: { turnOrder: 'asc' } },
        moves: { orderBy: { id: 'asc' } },
      },
    });
    if (!game) throw new NotFoundException('GAME_NOT_FOUND');
    return game;
  }

  private normalizeSecretWord(value: string): string {
    const validation = this.dictionary.validateSecretWord(value);
    if (!validation.valid) throw new ConflictException({ code: 'INVALID_SECRET_WORD', reason: validation.reason });
    return validation.normalized;
  }

  private async generateRoomCode(): Promise<string> {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
      if (!await this.prisma.game.findUnique({ where: { roomCode: code }, select: { id: true } })) return code;
    }
    throw new ConflictException('ROOM_CODE_GENERATION_FAILED');
  }

  private scheduleTurn(gameId: string, deadline: Date): void {
    this.clearTimer(gameId);
    const delay = Math.max(0, deadline.getTime() - Date.now());
    const timer = setTimeout(() => { void this.expireTurn(gameId); }, delay);
    timer.unref?.();
    this.timers.set(gameId, timer);
  }

  private scheduleBotTurn(gameId: string): void {
    this.clearBotTimer(gameId);
    const timer = setTimeout(() => {
      this.botTimers.delete(gameId);
      void this.playBotTurn(gameId);
    }, 900);
    timer.unref?.();
    this.botTimers.set(gameId, timer);
  }

  private clearBotTimer(gameId: string): void {
    const existing = this.botTimers.get(gameId);
    if (existing) clearTimeout(existing);
    this.botTimers.delete(gameId);
  }

  private async playBotTurn(gameId: string): Promise<void> {
    const game = await this.loadGame(gameId);
    if (game.mode !== GameMode.SOLO || game.status !== GameStatus.IN_PROGRESS || !game.currentPlayerId) return;
    const botPlayer = game.players.find((player) => player.id === game.currentPlayerId && player.isBot);
    const humanPlayer = game.players.find((player) => !player.isBot && player.userId);
    if (!botPlayer || !humanPlayer?.userId) return;

    if (game.skipBotNextTurn) {
      const deadline = new Date(Date.now() + TURN_MS);
      const skipped = await this.prisma.game.updateMany({
        where: { id: gameId, status: GameStatus.IN_PROGRESS, currentPlayerId: botPlayer.id, skipBotNextTurn: true, turnDeadline: game.turnDeadline },
        data: { skipBotNextTurn: false, currentPlayerId: humanPlayer.id, turnDeadline: deadline },
      });
      if (skipped.count === 1) {
        this.scheduleTurn(gameId, deadline);
        const state = await this.getGameState(gameId, humanPlayer.userId);
        this.publishRealtime?.(gameId, 'game:state', state);
        this.publishRealtime?.(gameId, 'game:turnChanged', { currentPlayerId: state.currentPlayerId, turnDeadline: state.turnDeadline });
      }
      return;
    }

    const publicState = await this.getGameState(gameId, humanPlayer.userId);
    const humanPublic = publicState.players.find((player) => player.id === humanPlayer.id);
    const botPublic = publicState.players.find((player) => player.id === botPlayer.id);
    if (!humanPublic?.pattern || !botPublic) return;
    const botMoves = game.moves.filter((move) => move.playerId === botPlayer.id && move.type === MoveType.LETTER_REQUEST);
    const missedLetters = botMoves.filter((move) => move.result === MoveResult.MISS && move.letter).map((move) => move.letter!);
    const action = await this.bot.chooseAction(humanPublic.pattern, botPublic.guessedLetters, missedLetters);
    await this.applyGameAction(gameId, botPlayer.id, action);

    const state = await this.getGameState(gameId, humanPlayer.userId);
    const moves = await this.getMoves(gameId, humanPlayer.userId);
    const latestMove = moves.at(-1);
    if (latestMove) this.publishRealtime?.(gameId, 'game:move', latestMove);
    this.publishRealtime?.(gameId, 'game:state', state);
    if (state.status === GameStatus.FINISHED || state.status === GameStatus.ABANDONED) {
      const winner = state.players.find((player) => player.result === 'WON');
      this.publishRealtime?.(gameId, 'game:finished', {
        winnerId: winner?.id ?? null,
        endReason: state.endReason ?? state.status,
        players: state.players.map(({ id, nickname, secretWord, result }) => ({ id, nickname, secretWord, result })),
        pointsAwarded: winner?.userId ? (state.mode === GameMode.SOLO ? 10 : 20) : 0,
      });
    } else {
      this.publishRealtime?.(gameId, 'game:turnChanged', { currentPlayerId: state.currentPlayerId, turnDeadline: state.turnDeadline });
    }
  }

  private scheduleRoomExpiry(gameId: string, deadline: Date): void {
    this.clearTimer(gameId);
    const timer = setTimeout(() => { void this.expireRoom(gameId); }, Math.max(0, deadline.getTime() - Date.now()));
    timer.unref?.();
    this.timers.set(gameId, timer);
  }

  private async expireRoom(gameId: string): Promise<void> {
    await this.prisma.game.updateMany({ where: { id: gameId, status: GameStatus.WAITING, roomExpiresAt: { lte: new Date() } }, data: { status: GameStatus.CANCELLED } });
    this.clearTimer(gameId);
  }

  private async expireTurn(gameId: string): Promise<void> {
    try {
      const game = await this.prisma.game.findUnique({ where: { id: gameId }, include: { players: { orderBy: { turnOrder: 'asc' } }, moves: { orderBy: { id: 'asc' } } } });
      if (!game || game.status !== GameStatus.IN_PROGRESS || !game.turnDeadline || game.turnDeadline > new Date() || !game.currentPlayerId) return;
      const state: GameEngineStateDto = {
        status: game.status, currentPlayerId: game.currentPlayerId, turnDeadline: game.turnDeadline,
        players: game.players.map((p) => ({ playerId: p.id, secretWord: p.secretWord!, consecutiveTimeouts: p.consecutiveTimeouts, result: p.result, guessedLetters: game.moves.filter((m) => m.playerId === p.id && m.type === MoveType.LETTER_REQUEST && m.letter).map((m) => m.letter!), revealedPositions: [...new Set(game.moves.filter((m) => m.playerId !== p.id && m.type === MoveType.LETTER_REQUEST && m.result === MoveResult.HIT).flatMap((m) => m.revealedPositions))] })),
      };
      const transition = this.engine.expireTurn(state, game.currentPlayerId, new Date());
      await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.game.updateMany({
          where: { id: gameId, status: GameStatus.IN_PROGRESS, currentPlayerId: game.currentPlayerId, turnDeadline: game.turnDeadline },
          data: { status: transition.state.status, currentPlayerId: transition.state.currentPlayerId, turnDeadline: transition.state.turnDeadline,
            finishedAt: transition.finish ? new Date() : null },
        });
        if (claimed.count !== 1) throw new ConflictException('GAME_STATE_CHANGED_RETRY');
        await tx.move.create({ data: { gameId, playerId: transition.move.playerId, type: MoveType.TIMEOUT, result: MoveResult.TIMEOUT, revealedPositions: [], createdAt: transition.move.createdAt } });
        for (const p of transition.state.players) await tx.gamePlayer.update({ where: { id: p.playerId }, data: { consecutiveTimeouts: p.consecutiveTimeouts, result: p.result ?? null } });
      });
      if (transition.state.turnDeadline) {
        this.scheduleTurn(gameId, transition.state.turnDeadline);
        if (game.players.some((player) => player.id === transition.state.currentPlayerId && player.isBot)) this.scheduleBotTurn(gameId);
      } else {
        this.clearTimer(gameId);
        this.clearBotTimer(gameId);
      }
      const participantId = game.players.find((player) => player.userId)?.userId;
      if (participantId) {
        const snapshot = await this.getGameState(gameId, participantId);
        const latestMove = await this.prisma.move.findFirst({ where: { gameId }, orderBy: { id: 'desc' }, select: { id: true, playerId: true, type: true, letter: true, word: true, result: true, revealedPositions: true, createdAt: true } });
        if (latestMove) this.publishRealtime?.(gameId, 'game:move', latestMove);
        this.publishRealtime?.(gameId, 'game:state', snapshot);
        if (transition.finish) this.publishRealtime?.(gameId, 'game:finished', {
          winnerId: transition.finish.winnerId, endReason: transition.finish.reason,
          players: snapshot.players.map(({ id, nickname, secretWord, result }) => ({ id, nickname, secretWord, result })),
          pointsAwarded: 0,
        });
        else this.publishRealtime?.(gameId, 'game:turnChanged', { currentPlayerId: snapshot.currentPlayerId, turnDeadline: snapshot.turnDeadline });
      }
    } catch (error) {
      // A concurrent action can invalidate a timer; a fresh timer is scheduled from persisted state.
      const game = await this.prisma.game.findUnique({ where: { id: gameId }, select: { status: true, turnDeadline: true } });
      if (game?.status === GameStatus.IN_PROGRESS && game.turnDeadline) this.scheduleTurn(gameId, game.turnDeadline);
      else this.clearTimer(gameId);
    }
  }

  private clearTimer(gameId: string): void {
    const existing = this.timers.get(gameId);
    if (existing) clearTimeout(existing);
    this.timers.delete(gameId);
  }
}
