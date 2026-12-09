import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { PointsService } from '../services/points.service.js';

@Controller('me/points')
@UseGuards(JwtAuthGuard)
export class PointsController {
  constructor(private readonly points: PointsService) {}

  @Get()
  getMyPoints(@CurrentUser() user: AuthenticatedUser) {
    return this.points.getMyPoints(user.sub);
  }
}
