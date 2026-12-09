import { Injectable } from '@nestjs/common';
import { DictionaryService } from '../../dictionary/services/dictionary.service.js';
import type { GameActionDto } from '../../game-engine/dto/game-action.dto.js';

@Injectable()
export class BotService {
  constructor(private readonly dictionary: DictionaryService) {}

  async chooseAction(pattern: string, guessedLetters: string[], missedLetters: string[]): Promise<GameActionDto> {
    const normalizedPattern = pattern.replace(/\s+/gu, '');
    if (!normalizedPattern.includes('_')) return { type: 'WORD_GUESS', word: normalizedPattern };

    const candidates = await this.dictionary.filterBotCandidates(normalizedPattern, missedLetters);
    if (candidates.length === 1) return { type: 'WORD_GUESS', word: candidates[0] };

    const alreadyGuessed = new Set(guessedLetters);
    const frequencyOrder = this.dictionary.getFrenchLetterFrequency();
    const tieBreak = new Map(frequencyOrder.map((letter, index) => [letter, index]));
    const scores = new Map<string, number>();
    for (const candidate of candidates) {
      for (const letter of new Set(candidate)) {
        if (!alreadyGuessed.has(letter)) scores.set(letter, (scores.get(letter) ?? 0) + 1);
      }
    }

    const ranked = [...scores.entries()].sort(([letterA, scoreA], [letterB, scoreB]) =>
      scoreB - scoreA || (tieBreak.get(letterA) ?? Number.MAX_SAFE_INTEGER) - (tieBreak.get(letterB) ?? Number.MAX_SAFE_INTEGER),
    );
    const letter = ranked[0]?.[0] ?? frequencyOrder.find((candidate) => !alreadyGuessed.has(candidate));
    if (!letter) return { type: 'WORD_GUESS', word: normalizedPattern.replace(/_/gu, '') };
    return { type: 'LETTER_REQUEST', letter };
  }
}
