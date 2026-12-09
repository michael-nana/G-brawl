import { IsString, Length, Matches } from 'class-validator';

export class JoinGameDto {
  @IsString()
  @Length(6, 6)
  @Matches(/^[A-HJ-NP-Z2-9]{6}$/)
  roomCode!: string;

  @IsString()
  @Length(4, 40)
  word!: string;
}
