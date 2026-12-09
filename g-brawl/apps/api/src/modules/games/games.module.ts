import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DictionaryModule } from '../dictionary/dictionary.module.js';
import { BotModule } from '../bot/bot.module.js';
import { PointsModule } from '../points/points.module.js';
import { PowerUpsModule } from '../power-ups/power-ups.module.js';
import { GameEngineModule } from '../game-engine/game-engine.module.js';
import { GamesController } from './controllers/games.controller.js';
import { GamesGateway } from './games.gateway.js';
import { GamesService } from './services/games.service.js';

@Module({
  imports: [AuthModule, DictionaryModule, GameEngineModule, BotModule, PointsModule, PowerUpsModule],
  controllers: [GamesController],
  providers: [GamesService, GamesGateway],
  exports: [GamesService],
})
export class GamesModule {}
