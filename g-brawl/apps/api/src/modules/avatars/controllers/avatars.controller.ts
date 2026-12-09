import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AvatarCategory } from '../../../prisma/generated/enums.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import { AvatarResponseDto } from '../dto/avatar-response.dto.js';
import { CreateAvatarDto } from '../dto/create-avatar.dto.js';
import { DeleteAvatarResponseDto } from '../dto/delete-avatar-response.dto.js';
import { ListAvatarsQueryDto } from '../dto/list-avatars-query.dto.js';
import { UpdateAvatarDto } from '../dto/update-avatar.dto.js';
import { AvatarsService } from '../services/avatars.service.js';
import { AuditService } from '../../audit/services/audit.service.js';
import type { AuthenticatedUser } from '../../../common/types/authenticated-user.type.js';

@Controller('avatars')
export class AvatarsController {
  constructor(private readonly avatarsService: AvatarsService, private readonly audit: AuditService) {}

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListAvatarsQueryDto,
  ): Promise<AvatarResponseDto[]> {
    const avatars = await this.avatarsService.list(user.sub, query.category);
    return avatars.map((avatar) => AvatarResponseDto.from(avatar, avatar.owned));
  }

  @Post(':id/purchase')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('PLAYER', 'ADMIN')
  async purchase(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.avatarsService.purchase(user.sub, id);
  }
  @Get(':id')
    @UseGuards(JwtAuthGuard, RolesGuard)
  async getById(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<AvatarResponseDto> {
    return AvatarResponseDto.from(await this.avatarsService.getById(id));
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  async create(@CurrentUser() admin: AuthenticatedUser, @Body() dto: CreateAvatarDto): Promise<AvatarResponseDto> {
    const avatar = await this.avatarsService.create(dto);
    await this.audit.record({ userId: admin.sub, action: 'AVATAR_CREATED', entity: 'Avatar', entityId: avatar.id, metadata: { name: avatar.name, category: avatar.category } });
    return AvatarResponseDto.from(avatar);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  async update(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAvatarDto,
  ): Promise<AvatarResponseDto> {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('Provide at least one avatar field to update');
    }
    const avatar = await this.avatarsService.update(id, dto);
    await this.audit.record({ userId: admin.sub, action: 'AVATAR_UPDATED', entity: 'Avatar', entityId: avatar.id, metadata: { fields: Object.keys(dto) } });
    return AvatarResponseDto.from(avatar);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  async delete(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<DeleteAvatarResponseDto> {
    const deletedId = await this.avatarsService.delete(id);
    await this.audit.record({ userId: admin.sub, action: 'AVATAR_DEACTIVATED', entity: 'Avatar', entityId: deletedId });
    return DeleteAvatarResponseDto.from(deletedId);
  }
}

