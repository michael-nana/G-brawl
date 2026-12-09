import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { LeaderboardQueryDto } from '../dto/leaderboard-query.dto.js';
import { LeaderboardService } from '../services/leaderboard.service.js';

@Controller('leaderboard')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PLAYER', 'ADMIN')
export class LeaderboardController {
  constructor(private readonly leaderboard: LeaderboardService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: LeaderboardQueryDto) {
    return this.leaderboard.list(user.sub, query);
  }
}
