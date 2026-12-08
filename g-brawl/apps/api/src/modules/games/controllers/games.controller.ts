import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { GamesService } from '../services/games.service.js';

@Controller()
@UseGuards(JwtAuthGuard)
export class GamesController {
  constructor(private readonly games: GamesService) {}

  @Get('games/:id')
  getGame(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.games.getGameState(id, user.sub);
  }

  @Get('games/:id/moves')
  getMoves(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.games.getMoves(id, user.sub);
  }

  @Get('me/games')
  getMyGames(@CurrentUser() user: AuthenticatedUser, @Query('cursor') cursor?: string) {
    return this.games.getMyGames(user.sub, cursor);
  }
}
