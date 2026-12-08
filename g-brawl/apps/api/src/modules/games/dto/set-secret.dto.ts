import { IsString, Length } from 'class-validator';

export class SetSecretDto {
  @IsString()
  @Length(4, 40)
  word!: string;
}
