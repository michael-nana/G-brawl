import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { GameEndReason, GameMode, GameStatus, MoveResult, MoveType, PlayerResult, PointReason, PowerUpType } from '../../../prisma/generated/enums.js';
import { PrismaService } from '../../prisma/services/prisma.service.js';
import { PointsService } from '../../points/services/points.service.js';
import { AuditService } from '../../audit/services/audit.service.js';
import type { UpdatePowerUpDto } from '../dto/update-power-up.dto.js';

const CATALOG = [
  { code: PowerUpType.RANDOM_LETTER, name: 'Lettre aléatoire', description: 'Révèle toutes les occurrences d’une lettre cachée.', cost: 10, availableInSolo: true, availableInMulti: true, active: true },
  { code: PowerUpType.REVEAL_POSITION, name: 'Révéler une position', description: 'Révèle une position cachée du mot adverse.', cost: 5, availableInSolo: true, availableInMulti: true, active: true },
  { code: PowerUpType.FIRST_LETTER, name: 'Première lettre', description: 'Révèle la première lettre du mot adverse.', cost: 12, availableInSolo: true, availableInMulti: true, active: true },
  { code: PowerUpType.SKIP_BOT_TURN, name: 'Passer le tour du bot', description: 'Annule le prochain tour du bot.', cost: 15, availableInSolo: true, availableInMulti: false, active: true },
] as const;

@Injectable()
export class PowerUpsService {
  constructor(private readonly prisma: PrismaService, private readonly points: PointsService, private readonly audit: AuditService) {}

  async getCatalog(mode?: string) {
    await this.ensureCatalog();
    return this.prisma.powerUpCatalog.findMany({
      where: { active: true, ...(mode === 'SOLO' ? { availableInSolo: true } : mode === 'MULTI' ? { availableInMulti: true } : {}) },
      orderBy: { cost: 'asc' },
      select: { code: true, name: true, description: true, cost: true, availableInSolo: true, availableInMulti: true },
    });
  }

  async getAdminCatalog() {
    await this.ensureCatalog();
    return this.prisma.powerUpCatalog.findMany({ orderBy: { cost: 'asc' } });
  }

  async updateCatalog(adminId: string, code: PowerUpType, dto: UpdatePowerUpDto) {
    await this.ensureCatalog();
    const updated = await this.prisma.powerUpCatalog.update({ where: { code }, data: dto });
    await this.audit.record({
      userId: adminId,
      action: 'POWER_UP_CATALOG_UPDATED',
      entity: 'PowerUpCatalog',
      entityId: updated.id,
      metadata: { code: updated.code, fields: Object.keys(dto), cost: updated.cost, active: updated.active },
    });
    return updated;
  }

  async purchase(userId: string, gameId: string, code: PowerUpType) {
    await this.ensureCatalog();
    const game = await this.prisma.game.findUnique({
      where: { id: gameId },
      include: {
        players: { orderBy: { turnOrder: 'asc' } },
        moves: { orderBy: { id: 'asc' } },
        powerUpUses: { include: { powerUp: { select: { code: true } } } },
      },
    });
    if (!game) throw new NotFoundException('GAME_NOT_FOUND');
    const player = game.players.find((candidate) => candidate.userId === userId);
    if (!player) throw new ConflictException('NOT_A_GAME_PARTICIPANT');
    if (game.status !== GameStatus.IN_PROGRESS) throw new ConflictException('GAME_NOT_IN_PROGRESS');
    if (game.currentPlayerId !== player.id) throw new ConflictException('NOT_CURRENT_PLAYER');
    if (!game.turnDeadline || game.turnDeadline <= new Date()) throw new ConflictException('TURN_EXPIRED');

    const catalog = await this.prisma.powerUpCatalog.findUnique({ where: { code } });
    if (!catalog?.active || (game.mode === GameMode.SOLO ? !catalog.availableInSolo : !catalog.availableInMulti)) {
      throw new ConflictException('POWER_UP_NOT_AVAILABLE');
    }
    if (!player.secretWord) throw new ConflictException('SECRETS_NOT_READY');
    const opponent = game.players.find((candidate) => candidate.id !== player.id);
    if (!opponent?.secretWord) throw new ConflictException('SECRETS_NOT_READY');

    if (code === PowerUpType.SKIP_BOT_TURN) {
      if (game.mode !== GameMode.SOLO || !opponent.isBot) throw new ConflictException('POWER_UP_SOLO_ONLY');
      if (game.skipBotNextTurn || game.powerUpUses.some((use) => use.playerId === player.id && use.powerUp.code === code)) {
        throw new ConflictException('POWER_UP_ALREADY_USED');
      }
    }

    const revealed = new Set(game.moves
      .filter((move) => move.playerId === player.id && (move.type === MoveType.LETTER_REQUEST || move.type === MoveType.POWER_UP))
      .flatMap((move) => move.revealedPositions));
    const secret = opponent.secretWord;
    let letter: string | null = null;
    let positions: number[] = [];
    if (code === PowerUpType.RANDOM_LETTER) {
      const available = [...new Set([...secret].filter((_, index) => !revealed.has(index)))];
      if (!available.length) throw new ConflictException('POWER_UP_NO_EFFECT');
      letter = available[randomInt(available.length)];
      positions = [...secret].map((value, index) => value === letter ? index : -1).filter((index) => index >= 0);
    } else if (code === PowerUpType.REVEAL_POSITION) {
      const available = [...secret].map((_, index) => index).filter((index) => !revealed.has(index));
      if (!available.length) throw new ConflictException('POWER_UP_NO_EFFECT');
      const position = available[randomInt(available.length)];
      positions = [position];
      letter = secret[position];
    } else if (code === PowerUpType.FIRST_LETTER) {
      if (revealed.has(0)) throw new ConflictException('POWER_UP_NO_EFFECT');
      positions = [0];
      letter = secret[0];
    }

    const completesWord = new Set([...revealed, ...positions]).size === secret.length;
    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const claimed = await tx.game.updateMany({
        where: { id: gameId, status: GameStatus.IN_PROGRESS, currentPlayerId: player.id, turnDeadline: game.turnDeadline, updatedAt: game.updatedAt },
        data: {
          updatedAt: now,
          ...(code === PowerUpType.SKIP_BOT_TURN ? { skipBotNextTurn: true } : {}),
          ...(completesWord ? { status: GameStatus.FINISHED, currentPlayerId: null, turnDeadline: null, endReason: GameEndReason.ALL_LETTERS_FOUND, finishedAt: now } : {}),
        },
      });
      if (claimed.count !== 1) throw new ConflictException('GAME_STATE_CHANGED_RETRY');
      const debit = await this.points.spend(tx, userId, gameId, catalog.cost);
      const move = await tx.move.create({
        data: { gameId, playerId: player.id, type: MoveType.POWER_UP, result: MoveResult.REVEALED, letter, revealedPositions: positions },
        select: { id: true, playerId: true, type: true, result: true, letter: true, revealedPositions: true, createdAt: true },
      });
      await tx.powerUpUse.create({ data: {
        gameId, playerId: player.id, powerUpId: catalog.id, costPaid: catalog.cost,
        transactionId: debit.transactionId, moveId: move.id,
      } });
      if (completesWord) {
        await tx.gamePlayer.update({ where: { id: player.id }, data: { result: PlayerResult.WON } });
        await tx.gamePlayer.update({ where: { id: opponent.id }, data: { result: PlayerResult.LOST } });
        await this.points.award(tx, userId, gameId, game.mode === GameMode.SOLO ? 10 : 20, game.mode === GameMode.SOLO ? PointReason.WIN_SOLO : PointReason.WIN_MULTI);
      }
      const balance = completesWord
        ? (await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { balance: true } })).balance
        : debit.balance;
      return { code, cost: catalog.cost, balance, move, finished: completesWord };
    });
  }

  private async ensureCatalog(): Promise<void> {
    await this.prisma.powerUpCatalog.createMany({ data: [...CATALOG], skipDuplicates: true });
  }
}
