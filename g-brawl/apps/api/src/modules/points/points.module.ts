import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { PointsController } from './controllers/points.controller.js';
import { PointsService } from './services/points.service.js';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [PointsController],
  providers: [PointsService, JwtAuthGuard],
  exports: [PointsService],
})
export class PointsModule {}
