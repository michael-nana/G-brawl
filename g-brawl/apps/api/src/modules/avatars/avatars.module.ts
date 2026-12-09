import { Module } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { AuthModule } from '../auth/auth.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { PointsModule } from '../points/points.module.js';
import { AvatarsController } from './controllers/avatars.controller.js';
import { AvatarUploadsController } from './controllers/avatar-uploads.controller.js';
import { AvatarsService } from './services/avatars.service.js';

@Module({
  imports: [AuthModule, AuditModule, PointsModule],
  controllers: [AvatarsController, AvatarUploadsController],
  providers: [AvatarsService, JwtAuthGuard, RolesGuard],
})
export class AvatarsModule {}

