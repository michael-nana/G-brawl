import { Injectable } from '@nestjs/common';
import { BOT_WORDS_FR } from '../assets/bot-words.fr.js';
import { ImportWordsResponseDto } from '../dto/import-words-response.dto.js';
import { DictionaryService } from './dictionary.service.js';
import { PrismaService } from '../../prisma/services/prisma.service.js';
import { AuditService } from '../../audit/services/audit.service.js';

@Injectable()
export class DictionaryAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dictionaryService: DictionaryService,
    private readonly audit: AuditService,
  ) {}

  async importWords(text: string, adminId: string): Promise<ImportWordsResponseDto> {
    const tokens = text.split(/[\s,;]+/u).filter(Boolean);
    const knownWords = new Set([
      ...BOT_WORDS_FR,
      ...(await this.prisma.dictionaryWord.findMany({ select: { word: true } }))
        .map(({ word }) => word),
    ]);
    const uniqueWords = new Set<string>();
    const rejectedWords: ImportWordsResponseDto['rejectedWords'] = [];
    let duplicateCount = 0;

    for (const token of tokens) {
      const result = this.dictionaryService.validateSecretWord(token);
      if (!result.valid) {
        rejectedWords.push({ word: token, reason: result.reason ?? 'INVALID_WORD' });
        continue;
      }
      if (knownWords.has(result.normalized) || uniqueWords.has(result.normalized)) {
        duplicateCount += 1;
        continue;
      }
      uniqueWords.add(result.normalized);
    }

    const wordsToInsert = [...uniqueWords];
    const inserted = wordsToInsert.length === 0
      ? { count: 0 }
      : await this.prisma.dictionaryWord.createMany({
          data: wordsToInsert.map((word) => ({ word })),
          skipDuplicates: true,
        });

    const response = new ImportWordsResponseDto();
    response.inputCount = tokens.length;
    response.addedCount = inserted.count;
    response.duplicateCount = duplicateCount + wordsToInsert.length - inserted.count;
    response.rejectedWords = rejectedWords;
    await this.audit.record({
      userId: adminId,
      action: 'DICTIONARY_WORDS_IMPORTED',
      entity: 'DictionaryWord',
      metadata: { inputCount: response.inputCount, addedCount: response.addedCount, duplicateCount: response.duplicateCount, rejectedCount: response.rejectedWords.length },
    });
    return response;
  }
}
