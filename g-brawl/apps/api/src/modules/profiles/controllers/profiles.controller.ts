import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import type { Role } from '../../../prisma/generated/enums.js';
import { ProfileResponseDto } from '../dto/profile-response.dto.js';
import { UpdateProfileDto } from '../dto/update-profile.dto.js';
import { ProfilesService } from '../services/profiles.service.js';

@Controller('me')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('PLAYER', 'ADMIN')
export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}

  @Get()
  getMyProfile(
    @CurrentUser('sub') userId: string,
  ): Promise<ProfileResponseDto> {
    return this.profilesService.getMyProfile(userId);
  }

  @Patch('profile')
  updateMyProfile(
    @CurrentUser('sub') userId: string,
    @Body() dto: UpdateProfileDto,
  ): Promise<ProfileResponseDto> {
    return this.profilesService.updateMyProfile(userId, dto);
  }
}
