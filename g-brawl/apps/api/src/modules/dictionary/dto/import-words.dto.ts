import { IsString, Length } from 'class-validator';

export class ImportWordsDto {
  @IsString()
  @Length(1, 80000)
  text!: string;
}
