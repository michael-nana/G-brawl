import { Module } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { AuthModule } from '../auth/auth.module.js';
import { AvatarsController } from './controllers/avatars.controller.js';
import { AvatarsService } from './services/avatars.service.js';

@Module({
  imports: [AuthModule],
  controllers: [AvatarsController],
  providers: [AvatarsService, JwtAuthGuard, RolesGuard],
})
export class AvatarsModule {}
