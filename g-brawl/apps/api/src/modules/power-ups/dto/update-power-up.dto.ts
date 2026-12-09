import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

export class UpdatePowerUpDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  cost?: number;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsBoolean()
  availableInSolo?: boolean;

  @IsOptional()
  @IsBoolean()
  availableInMulti?: boolean;
}
