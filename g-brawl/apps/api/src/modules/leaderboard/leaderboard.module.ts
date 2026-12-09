import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { LeaderboardController } from './controllers/leaderboard.controller.js';
import { LeaderboardService } from './services/leaderboard.service.js';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [LeaderboardController],
  providers: [LeaderboardService, JwtAuthGuard, RolesGuard],
})
export class LeaderboardModule {}
