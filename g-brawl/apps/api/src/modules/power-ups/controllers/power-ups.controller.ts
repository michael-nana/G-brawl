import { BadRequestException, Body, Controller, Get, Param, ParseEnumPipe, Patch, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import { PowerUpType } from '../../../prisma/generated/enums.js';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';
import { UpdatePowerUpDto } from '../dto/update-power-up.dto.js';
import { PowerUpsService } from '../services/power-ups.service.js';

@Controller('power-ups')
@UseGuards(JwtAuthGuard)
export class PowerUpsController {
  constructor(private readonly powerUps: PowerUpsService) {}

  @Get()
  getCatalog(@Query('mode') mode?: string) {
    return this.powerUps.getCatalog(mode);
  }

  @Get('admin/catalog')
  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  getAdminCatalog() {
    return this.powerUps.getAdminCatalog();
  }

  @Patch('admin/:code')
  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  updateCatalog(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('code', new ParseEnumPipe(PowerUpType)) code: PowerUpType,
    @Body() dto: UpdatePowerUpDto,
  ) {
    if (Object.keys(dto).length === 0) throw new BadRequestException('Provide at least one catalog field to update');
    return this.powerUps.updateCatalog(admin.sub, code, dto);
  }
}
