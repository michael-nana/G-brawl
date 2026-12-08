import { IsString, Length } from 'class-validator';

export class GuessWordDto {
  @IsString()
  @Length(1, 40)
  word!: string;
}
