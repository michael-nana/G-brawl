import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import { ImportWordsDto } from '../dto/import-words.dto.js';
import { ImportWordsResponseDto } from '../dto/import-words-response.dto.js';
import { DictionaryAdminService } from '../services/dictionary-admin.service.js';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';

@Controller('dictionary/words')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class DictionaryAdminController {
  constructor(private readonly dictionaryAdminService: DictionaryAdminService) {}

  @Post()
  importWords(@CurrentUser() admin: AuthenticatedUser, @Body() dto: ImportWordsDto): Promise<ImportWordsResponseDto> {
    return this.dictionaryAdminService.importWords(dto.text, admin.sub);
  }
}
