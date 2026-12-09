import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuditController } from './controllers/audit.controller.js';
import { AuditService } from './services/audit.service.js';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [AuditController],
  providers: [AuditService, JwtAuthGuard, RolesGuard],
  exports: [AuditService],
})
export class AuditModule {}
