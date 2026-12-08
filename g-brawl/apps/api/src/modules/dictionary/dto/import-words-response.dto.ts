export type RejectedDictionaryWordDto = {
  word: string;
  reason: string;
};

export class ImportWordsResponseDto {
  inputCount!: number;
  addedCount!: number;
  duplicateCount!: number;
  rejectedWords!: RejectedDictionaryWordDto[];
}
