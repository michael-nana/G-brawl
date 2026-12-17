import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { User } from '../../../prisma/generated/client.js';
import { UsersService } from '../../users/services/users.service.js';
import { AuthResponseDto } from '../dto/auth-response.dto.js';
import { LoginDto } from '../dto/login.dto.js';
import { RegisterDto } from '../dto/register.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponseDto> {
    let user: User;
    try {
      user = await this.usersService.create(dto);
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email or nickname is already in use');
      }
      throw error;
    }
    return this.createAuthResponse(user);
  }

  async login(dto: LoginDto): Promise<AuthResponseDto> {
    const user = await this.usersService.findByEmail(dto.email);
    if (!user || !(await this.usersService.verifyPassword(user, dto.password))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.createAuthResponse(user);
  }

  async refresh(refreshToken: string): Promise<AuthResponseDto> {
    let payload: { sub: string; type?: string };
    try {
      try {
        payload = await this.jwtService.verifyAsync<{ sub: string; type?: string }>(refreshToken, { secret: this.refreshSecret });
        if (payload.type !== 'refresh') throw new Error('Invalid refresh token');
      } catch {
        // Accept an unexpired access token once so sessions created before refresh support can upgrade.
        payload = await this.jwtService.verifyAsync<{ sub: string; type?: string }>(refreshToken);
        if (payload.type === 'refresh' || (payload.type && payload.type !== 'access')) throw new Error('Invalid refresh token');
      }
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
    if (typeof payload.sub !== 'string') throw new UnauthorizedException('Invalid or expired refresh token');
    const user = await this.usersService.findById(payload.sub);
    if (!user) throw new UnauthorizedException('Invalid or expired refresh token');
    return this.createAuthResponse(user);
  }

  private async createAuthResponse(user: User): Promise<AuthResponseDto> {
    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      role: user.role,
      nickname: user.nickname,
      type: 'access',
    }, { expiresIn: (process.env.JWT_EXPIRES_IN ?? '15m') as never });
    const refreshToken = await this.jwtService.signAsync({ sub: user.id, type: 'refresh' }, {
      secret: this.refreshSecret,
      expiresIn: (process.env.JWT_REFRESH_EXPIRES_IN ?? '30d') as never,
    });
    return AuthResponseDto.from(user, accessToken, refreshToken);
  }

  private get refreshSecret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_SECRET is required');
    return process.env.JWT_REFRESH_SECRET ?? `${secret}:refresh`;
  }
}
