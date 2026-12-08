import { IsString, Length } from 'class-validator';

export class RequestLetterDto {
  @IsString()
  @Length(1, 8)
  letter!: string;
}
