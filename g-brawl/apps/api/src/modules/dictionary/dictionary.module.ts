import { Module } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { AuthModule } from '../auth/auth.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { DictionaryAdminController } from './controllers/dictionary-admin.controller.js';
import { DictionaryAdminService } from './services/dictionary-admin.service.js';
import { DictionaryService } from './services/dictionary.service.js';

@Module({
  imports: [AuthModule, PrismaModule, AuditModule],
  controllers: [DictionaryAdminController],
  providers: [DictionaryService, DictionaryAdminService, JwtAuthGuard, RolesGuard],
  exports: [DictionaryService],
})
export class DictionaryModule {}
