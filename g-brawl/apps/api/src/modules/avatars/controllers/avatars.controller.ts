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
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import { AvatarResponseDto } from '../dto/avatar-response.dto.js';
import { CreateAvatarDto } from '../dto/create-avatar.dto.js';
import { DeleteAvatarResponseDto } from '../dto/delete-avatar-response.dto.js';
import { ListAvatarsQueryDto } from '../dto/list-avatars-query.dto.js';
import { UpdateAvatarDto } from '../dto/update-avatar.dto.js';
import { AvatarsService } from '../services/avatars.service.js';

@Controller('avatars')
export class AvatarsController {
  constructor(private readonly avatarsService: AvatarsService) {}

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  async list(
    @Query() query: ListAvatarsQueryDto,
  ): Promise<AvatarResponseDto[]> {
    const avatars = await this.avatarsService.list(query.category);
    return avatars.map(AvatarResponseDto.from);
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
  async create(@Body() dto: CreateAvatarDto): Promise<AvatarResponseDto> {
    return AvatarResponseDto.from(await this.avatarsService.create(dto));
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAvatarDto,
  ): Promise<AvatarResponseDto> {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('Provide at least one avatar field to update');
    }
    return AvatarResponseDto.from(await this.avatarsService.update(id, dto));
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  async delete(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<DeleteAvatarResponseDto> {
    const deletedId = await this.avatarsService.delete(id);
    return DeleteAvatarResponseDto.from(deletedId);
  }
}
