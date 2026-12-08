import { Catch } from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { BaseWsExceptionFilter } from '@nestjs/websockets';

@Catch()
export class GameWsExceptionFilter extends BaseWsExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const client = host.switchToWs().getClient<{ emit: (event: string, payload: unknown) => void }>();
    const candidate = exception as { response?: unknown; message?: string; status?: number };
    const response = candidate?.response;
    const code = typeof response === 'string' ? response :
      typeof response === 'object' && response !== null && 'code' in response ? String((response as { code: unknown }).code) :
      typeof candidate?.message === 'string' ? candidate.message : 'GAME_ERROR';
    client.emit('game:error', { code, message: code, status: candidate?.status ?? 400 });
  }
}
