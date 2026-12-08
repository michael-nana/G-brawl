import { IsIn } from 'class-validator';

export class CreateGameDto {
  @IsIn(['MULTI'])
  mode!: 'MULTI';
}
