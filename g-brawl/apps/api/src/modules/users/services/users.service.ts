import { Injectable } from '@nestjs/common';
import bcrypt from 'bcrypt';
import { User } from '../../../prisma/generated/client.js';
import { PrismaService } from '../../prisma/services/prisma.service.js';

export type RegisterUserInput = {
  email: string;
  password: string;
  nickname: string;
};

@Injectable()
export class UsersService {
  private readonly passwordRounds = 12;

  constructor(private readonly prisma: PrismaService) {}

  async create(input: RegisterUserInput): Promise<User> {
    const email = input.email.trim().toLowerCase();
    const nickname = input.nickname.normalize('NFKC').trim();
    const passwordHash = await bcrypt.hash(input.password, this.passwordRounds);

    return this.prisma.user.create({
      data: {
        email,
        passwordHash,
        nickname,
        nicknameLower: nickname.toLocaleLowerCase('fr-FR'),
      },
    });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
  }

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  verifyPassword(user: User, password: string): Promise<boolean> {
    return bcrypt.compare(password, user.passwordHash);
  }
}
