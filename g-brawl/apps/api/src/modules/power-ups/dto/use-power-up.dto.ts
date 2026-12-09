import { IsEnum, IsString, Length } from 'class-validator';
import { PowerUpType } from '../../../prisma/generated/enums.js';

export class UsePowerUpDto {
  @IsString()
  @Length(10, 64)
  gameId!: string;

  @IsEnum(PowerUpType)
  code!: PowerUpType;
}
