import { Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { normalizeWord as normalizeWordValue } from '../../../common/utils/word-normalizer.js';
import { PrismaService } from '../../prisma/services/prisma.service.js';
import { BOT_WORDS_FR } from '../assets/bot-words.fr.js';
import {
  FRENCH_LETTER_FREQUENCY,
  SECRET_WORD_MAX_LENGTH,
  SECRET_WORD_MIN_LENGTH,
} from '../constants/dictionary.constants.js';
import { WordValidationResultDto } from '../dto/word-validation-result.dto.js';

@Injectable()
export class DictionaryService {
  private readonly builtInWords = new Set<string>(BOT_WORDS_FR);

  constructor(private readonly prisma: PrismaService) {}

  normalizeWord(value: string): string {
    return normalizeWordValue(value);
  }

  validateSecretWord(value: unknown): WordValidationResultDto {
    if (typeof value !== 'string') {
      return WordValidationResultDto.failure('', 'NOT_A_STRING');
    }

    const normalized = this.normalizeWord(value);
    if (normalized.length === 0) {
      return WordValidationResultDto.failure(normalized, 'EMPTY');
    }
    if (!/^[A-Z]+$/.test(normalized)) {
      return WordValidationResultDto.failure(normalized, 'INVALID_CHARACTERS');
    }
    if (
      normalized.length < SECRET_WORD_MIN_LENGTH ||
      normalized.length > SECRET_WORD_MAX_LENGTH
    ) {
      return WordValidationResultDto.failure(normalized, 'INVALID_LENGTH');
    }
    return WordValidationResultDto.success(normalized);
  }

  async validateBotSecretWord(value: unknown): Promise<WordValidationResultDto> {
    const validation = this.validateSecretWord(value);
    if (!validation.valid || await this.isBotWord(validation.normalized)) {
      return validation;
    }
    return WordValidationResultDto.failure(validation.normalized, 'NOT_IN_DICTIONARY');
  }

  async isBotWord(value: string): Promise<boolean> {
    const validation = this.validateSecretWord(value);
    if (!validation.valid) {
      return false;
    }
    if (this.builtInWords.has(validation.normalized)) {
      return true;
    }
    const stored = await this.prisma.dictionaryWord.findUnique({
      where: { word: validation.normalized },
      select: { id: true },
    });
    return stored !== null;
  }

  async getBotWords(length?: number): Promise<string[]> {
    const stored = await this.prisma.dictionaryWord.findMany({
      select: { word: true },
    });
    const words = new Set<string>([
      ...BOT_WORDS_FR,
      ...stored.map(({ word }) => word),
    ]);
    return [...words].filter((word) => length === undefined || word.length === length);
  }

  async pickBotWord(length?: number): Promise<string> {
    const candidates = await this.getBotWords(length);
    if (candidates.length === 0) {
      throw new RangeError('No bot words available for length ' + (length ?? 'any'));
    }
    return candidates[randomInt(candidates.length)];
  }

  getFrenchLetterFrequency(): readonly string[] {
    return FRENCH_LETTER_FREQUENCY;
  }

  async filterBotCandidates(
    pattern: string,
    excludedLetters: string[] = [],
  ): Promise<string[]> {
    const normalizedPattern = pattern
      .trim()
      .toLocaleUpperCase('fr-FR')
      .replace(/\s+/g, '');
    if (!/^[A-Z_]+$/.test(normalizedPattern)) {
      throw new TypeError('Pattern must contain only A-Z letters and underscores');
    }

    const normalizedExcluded = excludedLetters.map((letter) => {
      const normalized = this.normalizeWord(letter);
      if (!/^[A-Z]$/.test(normalized)) {
        throw new TypeError('Excluded letters must be single letters A-Z');
      }
      return normalized;
    });

    const words = await this.getBotWords(normalizedPattern.length);
    return words.filter((word) => {
      for (let index = 0; index < normalizedPattern.length; index += 1) {
        const expected = normalizedPattern[index];
        if (expected !== '_' && word[index] !== expected) {
          return false;
        }
      }
      return !normalizedExcluded.some((letter) => word.includes(letter));
    });
  }

  getCandidateLetter(candidates: string[], alreadyGuessed: string[] = []): string | null {
    if (candidates.length === 0) {
      return null;
    }
    const guessed = new Set(alreadyGuessed.map((letter) => this.normalizeWord(letter)));
    const counts = new Map<string, number>();
    for (const word of candidates) {
      for (const letter of new Set(word)) {
        if (!guessed.has(letter)) {
          counts.set(letter, (counts.get(letter) ?? 0) + 1);
        }
      }
    }
    if (counts.size === 0) {
      return null;
    }

    const maxCount = Math.max(...counts.values());
    for (const letter of FRENCH_LETTER_FREQUENCY) {
      if (counts.get(letter) === maxCount) {
        return letter;
      }
    }
    return null;
  }
}
