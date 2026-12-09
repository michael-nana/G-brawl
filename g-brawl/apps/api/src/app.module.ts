import { Module } from '@nestjs/common';
import { AuthModule } from './modules/auth/auth.module.js';
import { DictionaryModule } from './modules/dictionary/dictionary.module.js';
import { GameEngineModule } from './modules/game-engine/game-engine.module.js';
import { AvatarsModule } from './modules/avatars/avatars.module.js';
import { PrismaModule } from './modules/prisma/prisma.module.js';
import { ProfilesModule } from './modules/profiles/profiles.module.js';
import { GamesModule } from './modules/games/games.module.js';
import { PointsModule } from './modules/points/points.module.js';
import { PowerUpsModule } from './modules/power-ups/power-ups.module.js';
import { LeaderboardModule } from './modules/leaderboard/leaderboard.module.js';
import { AuditModule } from './modules/audit/audit.module.js';

@Module({
  imports: [PrismaModule, AuthModule, AvatarsModule, ProfilesModule, DictionaryModule, GameEngineModule, GamesModule, PointsModule, PowerUpsModule, LeaderboardModule, AuditModule],
})
export class AppModule {}
