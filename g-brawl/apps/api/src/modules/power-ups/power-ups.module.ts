import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { AuditModule } from '../audit/audit.module.js';
import { PointsModule } from '../points/points.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PowerUpsController } from './controllers/power-ups.controller.js';
import { PowerUpsService } from './services/power-ups.service.js';

@Module({
  imports: [AuthModule, AuditModule, PointsModule, PrismaModule],
  controllers: [PowerUpsController],
  providers: [PowerUpsService, JwtAuthGuard, RolesGuard],
  exports: [PowerUpsService],
})
export class PowerUpsModule {}
