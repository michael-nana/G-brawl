import type { Role } from '../../prisma/generated/enums.js';

export type AuthenticatedUser = {
  sub: string;
  role: Role;
  nickname?: string;
};

export type AuthenticatedRequest = {
  headers: { authorization?: string };
  user?: AuthenticatedUser;
};
