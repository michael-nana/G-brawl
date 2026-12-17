import { Injectable, UseFilters } from '@nestjs/common';
import {
  ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayInit,
  SubscribeMessage, WebSocketGateway, WebSocketServer, WsException,
} from '@nestjs/websockets';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { Role } from '../../prisma/generated/enums.js';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type.js';
import { CreateGameDto } from './dto/create-game.dto.js';
import { JoinGameDto } from './dto/join-game.dto.js';
import { SetSecretDto } from './dto/set-secret.dto.js';
import { RequestLetterDto } from './dto/request-letter.dto.js';
import { GuessWordDto } from './dto/guess-word.dto.js';
import { UsePowerUpDto } from '../power-ups/dto/use-power-up.dto.js';
import { GamesService } from './services/games.service.js';
import { PowerUpsService } from '../power-ups/services/power-ups.service.js';
import { GameWsExceptionFilter } from './filters/game-ws-exception.filter.js';

type AuthSocket = Socket & { data: { user?: AuthenticatedUser } };

@Injectable()
@WebSocketGateway({ namespace: '/game', cors: { origin: true, credentials: true } })
@UseFilters(GameWsExceptionFilter)
export class GamesGateway implements OnGatewayInit, OnGatewayConnection {
  @WebSocketServer() private server!: Server;

  constructor(private readonly jwt: JwtService, private readonly games: GamesService, private readonly powerUps: PowerUpsService) {}

  afterInit(server: Server): void {
    this.games.setRealtimePublisher((gameId, event, payload) => server.to(`game:${gameId}`).emit(event, payload));
    server.use((socket, next) => {
      void this.authenticate(socket as AuthSocket).then(() => next()).catch(() => {
        next(new Error('UNAUTHORIZED'));
      });
    });
  }

  async handleConnection(client: AuthSocket): Promise<void> {
    // Auto-join active game rooms on reconnect so the player receives the latest state.
    const activeIds = await this.games.getActiveGameIds(client.data.user!.sub);
    for (const id of activeIds) {
      await client.join(`game:${id}`);
      client.emit('game:state', await this.games.getGameState(id, client.data.user!.sub));
    }
  }

  @SubscribeMessage('game:create')
  async create(@ConnectedSocket() client: AuthSocket, @MessageBody() body: unknown) {
    const dto = await this.parse(CreateGameDto, body);
    const result = await this.games.createGame(client.data.user!.sub, dto);
    await client.join(`game:${result.id}`);
    const state = await this.games.getGameState(result.id, client.data.user!.sub);
    this.server.to(`game:${result.id}`).emit('game:state', state);
    return { ...result, state };
  }

  @SubscribeMessage('game:join')
  async join(@ConnectedSocket() client: AuthSocket, @MessageBody() body: unknown) {
    const dto = await this.parse(JoinGameDto, body);
    const result = await this.games.joinGame(client.data.user!.sub, dto);
    await client.join(`game:${result.id}`);
    const state = await this.games.getGameState(result.id, client.data.user!.sub);
    this.server.to(`game:${result.id}`).emit('game:state', state);
    return { ...result, state };
  }

  @SubscribeMessage('game:start')
  async start(@ConnectedSocket() client: AuthSocket, @MessageBody() body: unknown) {
    const gameId = this.gameId((body as { gameId?: unknown })?.gameId);
    const state = await this.games.startGame(client.data.user!.sub, gameId);
    this.server.to(`game:${gameId}`).emit('game:state', state);
    this.server.to(`game:${gameId}`).emit('game:turnChanged', { currentPlayerId: state.currentPlayerId, turnDeadline: state.turnDeadline });
    return state;
  }
  @SubscribeMessage('game:setSecret')
  async setSecret(@ConnectedSocket() client: AuthSocket, @MessageBody() body: unknown) {
    const input = body as { gameId?: unknown; word?: unknown };
    const gameId = this.gameId(input?.gameId);
    const dto = await this.parse(SetSecretDto, { word: input?.word });
    const result = await this.games.setSecret(client.data.user!.sub, gameId, dto);
    const state = await this.games.getGameState(gameId, client.data.user!.sub);
    this.server.to(`game:${gameId}`).emit('game:state', state);
    if (state.status === 'IN_PROGRESS') this.server.to(`game:${gameId}`).emit('game:turnChanged', { currentPlayerId: state.currentPlayerId, turnDeadline: state.turnDeadline });
    return result;
  }

  @SubscribeMessage('game:requestLetter')
  async requestLetter(@ConnectedSocket() client: AuthSocket, @MessageBody() body: unknown) {
    const input = body as { gameId?: unknown; letter?: unknown };
    const gameId = this.gameId(input?.gameId);
    const dto = await this.parse(RequestLetterDto, { letter: input?.letter });
    return this.apply(client, gameId, { type: 'LETTER_REQUEST', letter: dto.letter });
  }

  @SubscribeMessage('game:guessWord')
  async guessWord(@ConnectedSocket() client: AuthSocket, @MessageBody() body: unknown) {
    const input = body as { gameId?: unknown; word?: unknown };
    const gameId = this.gameId(input?.gameId);
    const dto = await this.parse(GuessWordDto, { word: input?.word });
    return this.apply(client, gameId, { type: 'WORD_GUESS', word: dto.word });
  }

  @SubscribeMessage('game:usePowerUp')
  async usePowerUp(@ConnectedSocket() client: AuthSocket, @MessageBody() body: unknown) {
    const dto = await this.parse(UsePowerUpDto, body);
    const userId = client.data.user!.sub;
    const result = await this.powerUps.purchase(userId, dto.gameId, dto.code);
    await client.join(`game:${dto.gameId}`);
    const state = await this.games.getGameState(dto.gameId, userId);
    const moves = await this.games.getMoves(dto.gameId, userId);
    this.server.to(`game:${dto.gameId}`).emit('game:move', moves.at(-1));
    this.server.to(`game:${dto.gameId}`).emit('game:state', state);
    if (result.finished) {
      const winner = state.players.find((player) => player.result === 'WON');
      this.server.to(`game:${dto.gameId}`).emit('game:finished', {
        winnerId: winner?.id ?? null,
        endReason: state.endReason ?? 'FINISHED',
        players: state.players.map(({ id, nickname, secretWord, result }) => ({ id, nickname, secretWord, result })),
        pointsAwarded: winner?.userId ? (state.mode === 'SOLO' ? 10 : 20) : 0,
      });
    }
    return { ...result, state };
  }

  private async apply(client: AuthSocket, gameId: string, action: { type: 'LETTER_REQUEST'; letter: string } | { type: 'WORD_GUESS'; word: string }) {
    await client.join(`game:${gameId}`);
    try {
      const before = await this.games.getGameState(gameId, client.data.user!.sub);
      const state = await this.games.play(client.data.user!.sub, gameId, action);
      const moves = await this.games.getMoves(gameId, client.data.user!.sub);
      const move = moves.at(-1);
      this.server.to(`game:${gameId}`).emit('game:move', move);
      this.server.to(`game:${gameId}`).emit('game:state', state);
      if (state.status === 'FINISHED' || state.status === 'ABANDONED') {
        const winner = state.players.find((player) => player.result === 'WON');
        this.server.to(`game:${gameId}`).emit('game:finished', {
          winnerId: winner?.id ?? null,
          endReason: state.endReason ?? state.status,
          players: state.players.map(({ id, nickname, secretWord, result }) => ({ id, nickname, secretWord, result })),
          pointsAwarded: winner?.userId ? (state.mode === 'SOLO' ? 10 : 20) : 0,
        });
      } else if (before.currentPlayerId !== state.currentPlayerId || before.turnDeadline !== state.turnDeadline) {
        this.server.to(`game:${gameId}`).emit('game:turnChanged', { currentPlayerId: state.currentPlayerId, turnDeadline: state.turnDeadline });
      }
      return state;
    } catch (error) {
      throw error;
    }
  }

  private async authenticate(client: AuthSocket): Promise<void> {
    const authorization = client.handshake.headers.authorization;
    const bearerToken = typeof authorization === 'string'
      ? authorization.replace(/^Bearer\s+/u, '')
      : undefined;
    const headerToken = client.handshake.headers.token;
    const raw = client.handshake.auth?.token ?? bearerToken ?? headerToken;
    if (typeof raw !== 'string' || !raw) throw new Error('UNAUTHORIZED');
    const payload = await this.jwt.verifyAsync<AuthenticatedUser>(raw);
    if (typeof payload.sub !== 'string' || !Object.values(Role).includes(payload.role)) throw new Error('UNAUTHORIZED');
    client.data.user = payload;
  }

  private async parse<T extends object>(type: new () => T, value: unknown): Promise<T> {
    const dto = plainToInstance(type, value);
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    if (errors.length) throw new WsException({ code: 'INVALID_PAYLOAD', message: 'Payload invalide.' });
    return dto;
  }

  private gameId(value: unknown): string {
    if (typeof value !== 'string' || value.length < 10 || value.length > 64) throw new WsException({ code: 'INVALID_GAME_ID', message: 'Identifiant de partie invalide.' });
    return value;
  }

}
