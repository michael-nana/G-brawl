import { Module } from '@nestjs/common';
import { GameEngineService } from './services/game-engine.service.js';

@Module({
  providers: [GameEngineService],
  exports: [GameEngineService],
})
export class GameEngineModule {}
