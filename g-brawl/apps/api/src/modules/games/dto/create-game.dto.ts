import { IsIn, IsString, Length } from 'class-validator';

export class CreateGameDto {
  @IsIn(['SOLO', 'MULTI'])
  mode!: 'SOLO' | 'MULTI';

  @IsString()
  @Length(4, 40)
  word!: string;
}
