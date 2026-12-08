export type WordValidationReason =
  | 'NOT_A_STRING'
  | 'EMPTY'
  | 'INVALID_CHARACTERS'
  | 'INVALID_LENGTH'
  | 'NOT_IN_DICTIONARY';

export class WordValidationResultDto {
  valid!: boolean;
  normalized!: string;
  reason?: WordValidationReason;

  static success(normalized: string): WordValidationResultDto {
    const result = new WordValidationResultDto();
    result.valid = true;
    result.normalized = normalized;
    return result;
  }

  static failure(
    normalized: string,
    reason: WordValidationReason,
  ): WordValidationResultDto {
    const result = new WordValidationResultDto();
    result.valid = false;
    result.normalized = normalized;
    result.reason = reason;
    return result;
  }
}
