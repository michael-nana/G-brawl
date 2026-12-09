import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/prisma/generated/client.js';
import { Role } from '../src/prisma/generated/enums.js';

const envPath = resolve(import.meta.dirname, '../../../.env');
try { process.loadEnvFile(envPath); } catch { /* DATABASE_URL may already be provided by the shell. */ }

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error('Usage: npm run admin:promote -- user@example.com');
  process.exitCode = 1;
} else if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is missing.');
  process.exitCode = 1;
} else {
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  try {
    const user = await prisma.user.update({ where: { email }, data: { role: Role.ADMIN }, select: { email: true, nickname: true, role: true } });
    console.log(`Administrator enabled: ${user.nickname} <${user.email}> (${user.role}). Sign out and sign in again to refresh the session.`);
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025') {
      console.error('No account exists with that email. Register the account first, then run this command.');
    } else {
      console.error(`Administrator setup failed (${error instanceof Error ? error.name : 'unknown error'}). Check the database connection and try again.`);
    }
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
