import { Module } from '@nestjs/common';
import { DictionaryModule } from '../dictionary/dictionary.module.js';
import { BotService } from './services/bot.service.js';

@Module({
  imports: [DictionaryModule],
  providers: [BotService],
  exports: [BotService],
})
export class BotModule {}
